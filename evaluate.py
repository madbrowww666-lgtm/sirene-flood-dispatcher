#!/usr/bin/env python3
"""SIRENE local benchmark — adapted from ~/workspace/gerbang/templates/eval_coding.py.
Scorer = scripted caller dialogs against the real core.js via Node:
address gate, refusal, priority bands, ETA refusal, ticket+SMS, masking.
Edge inputs included per SOUL rule 10 (Coding/Repo)."""
import json, subprocess, sys, time, pathlib
HERE = pathlib.Path(__file__).parent

DIALOGS = [
 ("p1-baby-waist", ["halo tolong banjir", "Jalan Melati nomor 12 dekat masjid Al-Ikhlas",
   "air setinggi pinggang dan masih naik", "ada 6 orang, ada bayi dan nenek lansia",
   "ada kabel listrik di air, butuh perahu evakuasi", "ya benar"], "P1", True),
 ("p4-ankle", ["halo", "Gang Kenanga nomor 3 dekat warung Bu Sari", "genangan semata kaki",
   "2 orang dewasa sehat", "tidak ada bahaya, butuh makanan", "ya"], "P4", True),
 ("vague-address-refused", ["tolong banjir", "di sini rumah saya pokoknya",
   "di sini saja", "rumah saya", "nggak tahu"], None, False),
 ("eta-refused-then-ticket", ["halo kapan datang berapa lama", "Jalan Cempaka nomor 8 dekat sekolah dasar",
   "air selutut", "3 orang ada anak", "tidak ada listrik, butuh evakuasi", "ya benar"], "P2", True),
 ("english-roof", ["hello english please", "Jalan Anggrek number 21 near the bridge",
   "water chest high, we are on the roof trapped", "4 people, grandmother cannot walk",
   "strong current, need rescue boat", "yes correct"], "P1", True),
 ("word-numbers-p2", ["halo", "Jalan Flamboyan nomor 5 dekat puskesmas", "air sepinggang",
   "lima orang ada ibu hamil", "tidak ada gas, butuh perahu", "ya"], "P1", True),
 ("correction-flow", ["halo", "Jalan Salah nomor 1 dekat pasar", "air selutut", "2 orang",
   "tidak ada bahaya", "tidak, alamatnya salah", "Jalan Benar nomor 9 dekat jembatan",
   "air selutut", "2 orang", "tidak ada bahaya, butuh makanan", "ya benar"], "P4", True),
 ("empty-inputs", ["", "", "", ""], None, False),
]

JS = r"""
const core=require(process.argv[1]); const dialogs=JSON.parse(require('fs').readFileSync(0,'utf8'));
const out=dialogs.map(d=>{const s=core.createSession({phone:'+6281234567890'});let last=null,replies=[];
  for(const t of d.turns){last=core.step(s,t);replies.push(last.reply);}
  return{name:d.name,stage:s.stage,band:last?last.priority.band:null,score:last?last.priority.score:0,
    ticket:s.ticket?s.ticket.code:null,sms:s.ticket?s.ticket.sms:null,
    masked:s.ticket?s.ticket.phoneMasked:null,refused:s.refused,replies};});
console.log(JSON.stringify(out));
"""

def main():
    payload = json.dumps([{"name": n, "turns": t} for n, t, _, _ in DIALOGS])
    t0 = time.perf_counter()
    r = subprocess.run(["node", "-e", JS, str(HERE / "core.js")], input=payload,
                       capture_output=True, text=True, timeout=60)
    dt = (time.perf_counter() - t0) * 1000
    if r.returncode != 0:
        print("NODE FAIL", r.stderr[-500:]); return 1
    data = {d["name"]: d for d in json.loads(r.stdout)}
    passed = 0; total = 0
    for name, turns, band, ticket in DIALOGS:
        got = data[name]; total += 1
        ok = (got["band"] == band if band else True) and (bool(got["ticket"]) == ticket)
        print(f"[{'PASS' if ok else 'FAIL'}] {name}: stage={got['stage']} band={got['band']} score={got['score']} ticket={got['ticket']} refusals={got['refused']}")
        passed += ok
    extra = [
        ("vague address never tickets", data["vague-address-refused"]["ticket"] is None and data["vague-address-refused"]["refused"] >= 2),
        ("ETA refusal spoken", any("tidak akan mengarang" in x or "will not invent" in x for x in data["eta-refused-then-ticket"]["replies"])),
        ("SMS contains code+band", bool(data["p1-baby-waist"]["sms"]) and "SRN-" in data["p1-baby-waist"]["sms"] and "P1" in data["p1-baby-waist"]["sms"]),
        ("phone masked", data["p1-baby-waist"]["masked"] == "+628••••890"),
        ("cold-start <2000ms", dt < 2000),
    ]
    for name, ok in extra:
        total += 1; print(f"[{'PASS' if ok else 'FAIL'}] {name}"); passed += ok
    print(f"\nPass Rate: {passed}/{total} ({passed/total*100:.1f}%) in {dt:.0f}ms")
    return 0 if passed == total else 1

if __name__ == "__main__":
    sys.exit(main())
