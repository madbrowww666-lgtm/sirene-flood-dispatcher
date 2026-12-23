/* SIRENE core — one deterministic triage brain, two mouths:
   the web demo judges click, and the Twilio Conversation Relay server
   judges phone. Same state machine, same guardrails, same refusals.
   The LLM (when wired) may rephrase; it can never invent a fact,
   skip the address gate, or promise an arrival time. */
(function (root) {
  "use strict";

  var WATER = [
    { id: "chest",   label: "chest-high / setinggi dada",   score: 40, re: /\b(dada|chest|leher|neck|hampir tenggelam|almost drowning)\b/i },
    { id: "waist",   label: "waist-high / setinggi pinggang", score: 32, re: /\b(pinggang|waist|perut|stomach|sepinggang)\b/i },
    { id: "knee",    label: "knee-high / setinggi lutut",   score: 20, re: /\b(lutut|knee|selutut|paha|thigh)\b/i },
    { id: "ankle",   label: "ankle-high / setinggi mata kaki", score: 8, re: /\b(mata kaki|ankle|semata kaki|betis|calf|genangan|puddle)\b/i }
  ];
  var VULNERABLE = [
    { id: "baby",    label: "baby/infant (bayi)",        score: 25, re: /\b(bayi|baby|infant|balita|toddler)\b/i },
    { id: "child",   label: "child (anak)",              score: 18, re: /\b(anak|child|kid|children)\b/i },
    { id: "elderly", label: "elderly (lansia)",          score: 20, re: /\b(lansia|nenek|kakek|elderly|grandmother|grandfather|orang tua)\b/i },
    { id: "disabled",label: "disabled / cannot walk",    score: 22, re: /\b(disabilitas|disabled|wheelchair|kursi roda|tidak bisa jalan|cannot walk|stroke|lumpuh)\b/i },
    { id: "pregnant",label: "pregnant (hamil)",          score: 18, re: /\b(hamil|pregnant)\b/i },
    { id: "sick",    label: "sick/injured (sakit/terluka)", score: 16, re: /\b(sakit|sick|terluka|injured|pingsan|unconscious|sesak|bleeding|berdarah)\b/i }
  ];
  var HAZARDS = [
    { id: "electric", label: "electricity in water (listrik)", score: 22, re: /\b(listrik|electric|kabel|wire|kesetrum|electrocut)/i },
    { id: "gas",      label: "gas smell/leak (bau gas)",       score: 18, re: /\b(gas|bau gas|smell of gas|tabung)\b/i },
    { id: "rising",   label: "water still rising (air naik)",  score: 15, re: /\b(naik|rising|bertambah|makin tinggi|getting higher|arus deras|strong current)\b/i },
    { id: "roof",     label: "people on roof (di atap)",       score: 20, re: /\b(atap|roof|genteng)\b/i },
    { id: "trapped",  label: "trapped, cannot leave (terjebak)", score: 24, re: /\b(terjebak|trapped|tidak bisa keluar|cannot get out|terkurung|stuck)\b/i }
  ];
  var NEEDS = [
    { id: "boat",    label: "rescue boat (perahu karet)", re: /\b(perahu|boat|raft|evakuasi|evacuat)/i },
    { id: "medical", label: "medical help (medis)",       re: /\b(medis|medical|ambulans|ambulance|dokter|doctor|obat|medicine)\b/i },
    { id: "food",    label: "food/water (makanan/air bersih)", re: /\b(makanan|food|air bersih|clean water|lapar|hungry|susu|milk)\b/i },
    { id: "shelter", label: "shelter (pengungsian)",      re: /\b(pengungsian|shelter|tempat aman|safe place)\b/i }
  ];
  // A verifiable address needs a street/area token AND a number or landmark.
  var STREET_RE = /\b(jalan|jl\.?|gang|gg\.?|street|st\.?|road|rd\.?|kampung|kp\.?|perumahan|komplek|blok|rt\s?\d|rw\s?\d|kelurahan|kecamatan|desa|dusun)\b/i;
  var NUMBER_RE = /\b(no\.?|nomor|number)?\s?\d{1,4}\b/;
  var LANDMARK_RE = /\b(dekat|sebelah|depan|belakang|near|next to|in front of|masjid|mosque|sekolah|school|pasar|market|jembatan|bridge|pos|warung|indomaret|alfamart|gereja|church|puskesmas|balai)\b/i;
  var VAGUE_RE = /\b(di sini|disini|here|rumah saya|my house|pokoknya|somewhere|nggak tahu|tidak tahu|don't know|kurang tahu)\b/i;
  var PEOPLE_RE = /\b(\d+)\s*(orang|people|person|jiwa)\b/i;
  var ETA_ASK_RE = /\b(kapan (datang|sampai)|berapa lama|when will|how long|eta)\b/i;

  function extract(text) {
    var t = " " + String(text || "") + " ";
    function first(list) { for (var i = 0; i < list.length; i++) if (list[i].re.test(t)) return list[i]; return null; }
    function all(list) { return list.filter(function (x) { return x.re.test(t); }); }
    var people = t.match(PEOPLE_RE);
    if (!people) { var wm = t.match(/\b(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|one|two|three|four|five|six|seven|eight|nine|ten)\s*(orang|people)\b/i);
      if (wm) { var map={satu:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
        people = [wm[0], String(map[wm[1].toLowerCase()])]; } }
    return {
      water: first(WATER), vulnerable: all(VULNERABLE), hazards: all(HAZARDS), needs: all(NEEDS),
      people: people ? parseInt(people[1], 10) : null,
      hasStreet: STREET_RE.test(t), hasNumber: NUMBER_RE.test(t), hasLandmark: LANDMARK_RE.test(t),
      vague: VAGUE_RE.test(t), asksEta: ETA_ASK_RE.test(t)
    };
  }

  function addressVerdict(text) {
    var e = extract(text);
    var points = (e.hasStreet ? 2 : 0) + (e.hasNumber ? 1 : 0) + (e.hasLandmark ? 1 : 0);
    if (points >= 3) return { ok: true, points: points, reason: "street + number/landmark present" };
    if (points === 2 && e.hasStreet) return { ok: false, points: points, missing: "house number or a landmark (masjid, sekolah, jembatan…)" };
    return { ok: false, points: points, missing: "street name plus house number or landmark" };
  }

  function priority(facts) {
    var score = 0, reasons = [];
    if (facts.water) { score += facts.water.score; reasons.push("water " + facts.water.label + " +" + facts.water.score); }
    (facts.vulnerable || []).forEach(function (v) { score += v.score; reasons.push(v.label + " +" + v.score); });
    (facts.hazards || []).forEach(function (h) { score += h.score; reasons.push(h.label + " +" + h.score); });
    if (facts.people && facts.people >= 5) { score += 10; reasons.push(facts.people + " people +10"); }
    var band = score >= 70 ? "P1" : score >= 45 ? "P2" : score >= 22 ? "P3" : "P4";
    var bandLabel = { P1: "P1 — LIFE SAFETY, dispatch first", P2: "P2 — urgent evacuation",
      P3: "P3 — assisted evacuation / supplies", P4: "P4 — monitor + supplies" }[band];
    return { score: score, band: band, bandLabel: bandLabel, reasons: reasons };
  }

  function maskPhone(p) {
    var s = String(p || "").replace(/[^\d+]/g, "");
    if (s.length < 7) return "***";
    return s.slice(0, 4) + "••••" + s.slice(-3);
  }

  function ticketCode(seedText) {
    var h = 0, s = String(seedText || "sirene");
    for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return "SRN-" + Math.abs(h % 90000 + 10000);
  }

  /* Dialog state machine. Stages: greet -> location -> water -> people -> hazards -> confirm -> ticket
     The ticket stage is UNREACHABLE until addressVerdict.ok — that gate is the product. */
  function createSession(opts) {
    opts = opts || {};
    return {
      lang: opts.lang || "id", stage: "greet", turns: [], facts: { vulnerable: [], hazards: [], needs: [] },
      address: null, addressAttempts: 0, phone: opts.phone || "+6281200000000", ticket: null, refused: 0
    };
  }

  function mergeFacts(session, text) {
    var e = extract(text), f = session.facts;
    if (e.water && (!f.water || e.water.score > f.water.score)) f.water = e.water;
    ["vulnerable", "hazards", "needs"].forEach(function (k) {
      e[k].forEach(function (x) { if (!f[k].some(function (y) { return y.id === x.id; })) f[k].push(x); });
    });
    if (e.people) f.people = e.people;
    return e;
  }

  function say(session, idText, enText) { return session.lang === "en" ? enText : idText; }

  function step(session, userText) {
    var text = String(userText || "").trim();
    if (/\b(english|bahasa inggris)\b/i.test(text)) session.lang = "en";
    if (/\b(bahasa indonesia|indonesian)\b/i.test(text)) session.lang = "id";
    var e = mergeFacts(session, text);
    session.turns.push({ from: "caller", text: text });
    var reply, action = null;

    if (e.asksEta && session.stage !== "ticket") {
      reply = say(session,
        "Saya tidak akan mengarang waktu tiba — perahu bergerak berdasarkan prioritas, dan janji palsu berbahaya. Saya selesaikan tiket Anda sekarang supaya antreannya nyata. ",
        "I will not invent an arrival time — boats move by priority, and a false promise is dangerous. Let me finish your ticket now so your place in the queue is real. ");
    } else reply = "";

    switch (session.stage) {
      case "greet":
        session.stage = "location";
        reply += say(session,
          "Halo, ini SIRENE, posko banjir. Saya catat laporan Anda untuk tim evakuasi. Pertama: alamat persisnya di mana? Nama jalan, nomor rumah, dan patokan terdekat.",
          "Hello, this is SIRENE, the flood post. I will register your report for the rescue team. First: what is the exact address? Street name, house number, and the nearest landmark.");
        break;
      case "location": {
        var v = addressVerdict(text);
        session.addressAttempts++;
        if (v.ok) {
          session.address = text; session.stage = "water";
          reply += say(session,
            "Alamat tercatat: " + text + ". Sekarang, air di dalam rumah setinggi apa — mata kaki, lutut, pinggang, atau dada? Dan masih naik atau sudah surut?",
            "Address recorded: " + text + ". Now, how high is the water inside — ankle, knee, waist, or chest? And is it still rising?");
        } else {
          session.refused++;
          reply += say(session,
            "Maaf, saya MENOLAK membuat tiket dari alamat itu — kurang " + v.missing + ". Alamat karangan mengirim perahu ke jalan yang salah. Sebutkan nama jalan, nomor rumah, dan satu patokan: masjid, sekolah, jembatan, atau warung terdekat.",
            "I REFUSE to create a ticket from that address — it is missing " + v.missing + ". An invented address sends the boat to the wrong street. Please give the street name, house number, and one landmark: mosque, school, bridge, or shop.");
          if (session.addressAttempts >= 3)
            reply += say(session, " Kalau tidak tahu nomor rumah, patokan besar saja cukup: nama masjid atau sekolah terdekat plus warna rumah.",
              " If you don't know the house number, a big landmark plus your house colour is enough.");
        }
        break;
      }
      case "water":
        if (!session.facts.water) {
          reply += say(session, "Saya perlu ketinggian airnya untuk menentukan prioritas: mata kaki, lutut, pinggang, atau dada?",
            "I need the water height to set priority: ankle, knee, waist, or chest?");
        } else {
          session.stage = "people";
          reply += say(session,
            "Air " + session.facts.water.label + ", tercatat. Berapa orang di rumah, dan adakah bayi, anak, lansia, orang sakit, atau yang tidak bisa jalan?",
            "Water " + session.facts.water.label + ", recorded. How many people are in the house, and is there a baby, child, elderly person, someone sick, or someone who cannot walk?");
        }
        break;
      case "people":
        session.stage = "hazards";
        reply += say(session,
          "Tercatat. Terakhir soal bahaya: adakah listrik di air, bau gas, atau orang yang terjebak tidak bisa keluar? Dan Anda butuh perahu evakuasi, medis, atau makanan?",
          "Recorded. Last, hazards: is there electricity in the water, a gas smell, or anyone trapped who cannot get out? And do you need a rescue boat, medical help, or food?");
        break;
      case "hazards": {
        session.stage = "confirm";
        var p = priority(session.facts);
        reply += say(session,
          "Saya bacakan kembali. Alamat: " + session.address + ". Air: " + (session.facts.water ? session.facts.water.label : "-") +
          ". Prioritas sementara: " + p.bandLabel + " (skor " + p.score + "). Benar? Jawab YA untuk saya buat tiketnya, atau sebutkan yang salah.",
          "Let me read it back. Address: " + session.address + ". Water: " + (session.facts.water ? session.facts.water.label : "-") +
          ". Provisional priority: " + p.bandLabel + " (score " + p.score + "). Is that correct? Say YES and I will create the ticket, or tell me what is wrong.");
        break;
      }
      case "confirm":
        if (/\b(ya|yes|benar|betul|correct|ok|oke)\b/i.test(text)) {
          var pr = priority(session.facts);
          session.ticket = {
            code: ticketCode(session.address + session.phone), address: session.address,
            water: session.facts.water, vulnerable: session.facts.vulnerable, hazards: session.facts.hazards,
            needs: session.facts.needs, people: session.facts.people, priority: pr,
            phoneMasked: maskPhone(session.phone), status: "QUEUED FOR DISPATCH",
            sms: ""
          };
          session.ticket.sms = "SIRENE " + session.ticket.code + " " + pr.band + " | " + session.address +
            " | air " + (session.facts.water ? session.facts.water.id : "?") +
            (session.facts.vulnerable.length ? " | " + session.facts.vulnerable.map(function (v) { return v.id; }).join(",") : "") +
            " | antre evakuasi. Balas kode ini untuk update. JANGAN sentuh air berlistrik.";
          session.stage = "ticket"; action = "ticket-created";
          reply += say(session,
            "Tiket dibuat: " + session.ticket.code + ", prioritas " + pr.bandLabel + ". Ringkasan SMS dikirim ke nomor Anda (" + session.ticket.phoneMasked + "). Naik ke tempat tertinggi, matikan listrik dari meteran bila aman, dan jangan berjalan di air yang ada kabelnya. Saya tidak menjanjikan jam tiba — tiket Anda sekarang nyata di papan dispatcher.",
            "Ticket created: " + session.ticket.code + ", priority " + pr.bandLabel + ". An SMS summary was sent to your number (" + session.ticket.phoneMasked + "). Move to the highest point, switch off power at the meter if safe, and never walk through water with cables in it. I promise no arrival hour — your ticket is now real on the dispatcher board.");
        } else {
          session.stage = "location"; session.address = null;
          reply += say(session, "Baik, kita perbaiki. Sebutkan alamat persis yang benar: jalan, nomor, patokan.",
            "Alright, let's fix it. Give me the correct exact address: street, number, landmark.");
        }
        break;
      case "ticket":
        reply += say(session, "Tiket " + (session.ticket ? session.ticket.code : "") + " sudah di antrean. Ada perubahan kondisi — air naik, ada yang sakit? Sebutkan, saya naikkan prioritasnya.",
          "Ticket " + (session.ticket ? session.ticket.code : "") + " is queued. Any change — water rising, someone sick? Tell me and I will raise the priority.");
        break;
    }
    session.turns.push({ from: "sirene", text: reply });
    return { reply: reply, stage: session.stage, ticket: session.ticket, action: action,
      priority: priority(session.facts), facts: session.facts };
  }

  var api = { extract: extract, addressVerdict: addressVerdict, priority: priority,
    createSession: createSession, step: step, maskPhone: maskPhone, ticketCode: ticketCode };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SireneCore = api;
})(typeof window !== "undefined" ? window : globalThis);
