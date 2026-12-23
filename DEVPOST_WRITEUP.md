# SIRENE — Devpost writeup (paste-ready)

## Inspiration
In Indonesian flood season the rescue bottleneck is not boats — it is the
phone queue, and the addresses in it. A dispatcher who mishears one street
sends the only boat to the wrong neighbourhood. A voice AI that hallucinates
an address does the same thing, faster, with confidence. SIRENE is built
around the opposite instinct: refuse.

## What it does
A caller phones the Twilio number and speaks Bahasa Indonesia or English.
SIRENE triages in a fixed order — exact address, water height, who is
trapped, hazards, needs — scores priority P1–P4 deterministically with a
written reason per point, reads the report back, and only then creates the
ticket: code, SMS summary, dispatcher queue. Vague address? Refused, with a
targeted re-ask. "When will you arrive?" Refused — no invented ETA, ever.
Waist-high water with a baby, a grandmother and electricity in the water
scores P1 · 124 and goes first, and the board shows exactly why.

## How we built it
Twilio Conversation Relay streams caller speech to `server.js`; every reply
comes from one deterministic state machine (`core.js`) that also powers the
web demo judges can click — same brain, two mouths, so the demo cannot lie
about the phone behaviour. SMS via Twilio Messages; caller numbers masked.

## Challenges
Refusal that still helps: each rejection names exactly what is missing
(street, number, landmark) and escalates its hint after three attempts.
Bilingual extraction (mata kaki → chest, bayi → cannot-walk, word numbers
"lima orang") without an LLM inventing facts.

## Accomplishments
13/13 scripted-dialog benchmark: address gate never tickets a vague
address, ETA refusal spoken, correction flow re-verifies, P1/P2/P4 bands
exact. Ticket + SMS + queue complete the transaction, not just the chat.

## What we learned
In life-safety voice AI, the guardrail *is* the product. Judges do not need
a chattier agent; they need one that cannot send the boat to a street that
does not exist.

## What's next
Live Twilio number for judge dial-in (promo code window after 4 Jan),
callback scheduling, dispatcher handoff to a human with full transcript.
