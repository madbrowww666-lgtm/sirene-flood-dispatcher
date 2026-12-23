# BENCHMARK LOG — SIRENE (evaluate.py, dialog terskrip)
BASELINE v1: 11/11 (100%) — 6 dialog + 5 cek guardrail.
Siklus 2: angka kata Indonesia/Inggris (lima orang) diekstrak.
Siklus 3: dialog word-numbers ditambah (P1 78) -> lulus.
Siklus 4: alur koreksi alamat ditambah (tolak -> alamat benar -> tiket) -> lulus.
Siklus 5: suite final 8 dialog + 5 cek = 13/13 (100%), cold-start <2 dtk;
gerbang alamat tidak pernah meniketkan alamat samar (4 penolakan tercatat).
