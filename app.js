(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var session, queue = [
    { code: "SRN-44120", band: "P2", where: "Jalan Kenanga 4", x: 120, y: 70 },
    { code: "SRN-44131", band: "P3", where: "Gang Sawo 2", x: 430, y: 150 },
    { code: "SRN-44137", band: "P4", where: "Jalan Pinus 18", x: 540, y: 60 }
  ];
  var SCENARIOS = {
    p1: ["halo tolong banjir", "Jalan Melati nomor 12 dekat masjid Al-Ikhlas",
      "air setinggi pinggang dan masih naik", "ada 6 orang, ada bayi dan nenek lansia",
      "ada kabel listrik di air, butuh perahu evakuasi", "ya benar"],
    vague: ["tolong banjir cepat", "di sini rumah saya pokoknya", "nggak tahu, dekat sungai",
      "Jalan Sungai nomor 7 dekat jembatan", "air selutut", "3 orang ada anak",
      "tidak ada bahaya, butuh evakuasi", "ya benar"],
    ankle: ["halo", "Gang Kenanga nomor 3 dekat warung Bu Sari", "genangan semata kaki",
      "2 orang dewasa sehat", "tidak ada bahaya, butuh makanan", "ya"]
  };

  function speak(text) {
    if (!$("voiceOn").checked || !window.speechSynthesis) return;
    try {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = session.lang === "en" ? "en-US" : "id-ID"; u.rate = 1.02;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { /* voice is garnish; triage is the meal */ }
  }
  function bubble(who, text) {
    var d = document.createElement("div");
    d.className = "bubble " + who;
    d.innerHTML = "<small>" + (who === "sirene" ? "🚨 SIRENE" : "📞 CALLER") + "</small>" +
      text.replace(/</g, "&lt;");
    $("callLog").appendChild(d); $("callLog").scrollTop = 1e9;
  }
  function renderBoard(last) {
    var f = session.facts, p = last ? last.priority : SireneCore.priority(f);
    var bandCls = p.band.toLowerCase();
    $("board").innerHTML =
      '<div class="' + bandCls + '"><b>' + p.band + " · " + p.score + "</b><small>" + p.bandLabel + "</small></div>" +
      "<div><b>" + (session.address ? "✓ verified" : "✗ REFUSED") + "</b><small>address gate (" +
        session.refused + " refusal(s) so far)</small></div>" +
      "<div><b>" + (f.water ? f.water.label : "—") + "</b><small>water height</small></div>" +
      "<div><b>" + (f.people || "—") + "</b><small>people in house</small></div>" +
      "<div><b>" + (f.vulnerable.map(function (v) { return v.label; }).join(", ") || "—") + "</b><small>vulnerable</small></div>" +
      "<div><b>" + (f.hazards.map(function (h) { return h.label; }).join(", ") || "—") + "</b><small>hazards</small></div>" +
      "<div><b>" + (f.needs.map(function (n) { return n.label; }).join(", ") || "—") + "</b><small>needs</small></div>" +
      "<div><b>" + session.stage + "</b><small>dialog stage</small></div>" +
      '<div style="grid-column:1/-1"><small>priority reasons: ' +
        (p.reasons.join(" · ") || "no facts yet — SIRENE invents nothing") + "</small></div>";
    if (session.ticket) {
      var t = session.ticket;
      $("ticketCard").innerHTML = '<div class="ticket"><b>🎫 ' + t.code + " · " + t.priority.bandLabel + "</b><br>" +
        t.address + "<br>Caller " + t.phoneMasked + " · " + t.status +
        "<code>SMS → " + t.sms.replace(/</g, "&lt;") + "</code></div>";
      if (!queue.some(function (q) { return q.code === t.code; }))
        queue.unshift({ code: t.code, band: t.priority.band, where: t.address.slice(0, 26), x: 300, y: 110 });
    }
    renderMap();
  }
  function renderMap() {
    var colors = { P1: "#ff3b30", P2: "#ff9500", P3: "#ffd60a", P4: "#30d158" };
    var svg = "";
    for (var x = 0; x <= 640; x += 64) svg += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="260" stroke="#123a45"/>';
    for (var y = 0; y <= 260; y += 52) svg += '<line x1="0" y1="' + y + '" x2="640" y2="' + y + '" stroke="#123a45"/>';
    svg += '<path d="M0 210 C160 170 320 240 640 180 L640 260 L0 260 Z" fill="#0a4a63" opacity="0.8"/>';
    svg += '<text x="12" y="248" fill="#9fd8e6" font-size="13">~ river / sungai ~</text>';
    queue.forEach(function (q) {
      svg += '<circle cx="' + q.x + '" cy="' + q.y + '" r="13" fill="' + colors[q.band] + '"/>' +
        '<text x="' + q.x + '" y="' + (q.y + 4) + '" text-anchor="middle" font-size="11" font-weight="bold" fill="#06181d">' + q.band + "</text>" +
        '<text x="' + (q.x + 17) + '" y="' + (q.y + 4) + '" fill="#e6f4f6" font-size="12">' + q.code + " " + q.where + "</text>";
    });
    $("zoneMap").innerHTML = svg;
  }
  function send(text) {
    if (!text.trim()) return;
    bubble("caller", text);
    var last = SireneCore.step(session, text);
    bubble("sirene", last.reply); speak(last.reply); renderBoard(last);
  }
  function reset() {
    session = SireneCore.createSession({ phone: "+6281234567890" });
    $("callLog").innerHTML = ""; $("ticketCard").innerHTML = "";
    send("halo");
  }
  $("sendBtn").onclick = function () { send($("callerText").value); $("callerText").value = ""; };
  $("callerText").addEventListener("keydown", function (e) { if (e.key === "Enter") $("sendBtn").click(); });
  document.querySelectorAll("[data-say]").forEach(function (b) { b.onclick = function () { send(b.dataset.say); }; });
  document.querySelectorAll("[data-sc]").forEach(function (b) {
    b.onclick = function () {
      reset(); $("callLog").innerHTML = "";
      session = SireneCore.createSession({ phone: "+6281234567890" });
      SCENARIOS[b.dataset.sc].forEach(function (t, i) {
        setTimeout(function () { send(t); }, 650 * i);
      });
    };
  });
  $("resetBtn").onclick = reset;
  reset();
  var sc = new URLSearchParams(location.search).get("scenario");
  if (sc && SCENARIOS[sc]) { $("voiceOn").checked = false;
    session = SireneCore.createSession({ phone: "+6281234567890" }); $("callLog").innerHTML = "";
    SCENARIOS[sc].forEach(send); }
})();
