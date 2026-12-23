# 🚨 SIRENE — the flood dispatcher that refuses to invent an address

**The phone rings at 2 a.m. in a flooded street. In 15 seconds SIRENE has
asked the exact location, the water height, and who is trapped — and it
refuses to create a rescue ticket until the address is verified**, because a
hallucinated address sends the boat to the wrong street.

## What it does
1. **Voice triage, Bahasa Indonesia + English** — exact address, water
   height (ankle/knee/waist/chest), who is trapped (baby, elderly,
   disabled, pregnant, sick), hazards (electricity in water, gas, rising
   water, roof, trapped), needs (boat/medical/food/shelter).
2. **Deterministic priority P1–P4** with a written reason for every point
   (waist-high +32, baby +25, electricity +22…). The dispatcher board shows
   exactly why a ticket outranks another. No black box decides who gets
   the boat first.
3. **Refuse-first guardrails** — vague address = refused, with a targeted
   re-ask (street + number + landmark), never a guessed ticket. Arrival
   time questions = refused ("I will not invent an arrival time"), never a
   false promise. Caller number is masked everywhere.
4. **Finished transaction** — ticket code (`SRN-5981`), SMS summary via
   Twilio Messages, dispatcher queue + schematic zone map.
5. **One brain, two mouths** — the web demo and the Twilio Conversation
   Relay phone server (`server.js`) run the *same* `core.js` state machine.
   What judges click is what callers hear.

## Honesty labels
- Until the Twilio number is live, the demo says
  `MODE: WEB SIMULATION` on screen. The relay server, TwiML endpoint and
  SMS path are in this repo and run with real credentials:
  `npm install && TWILIO_ACCOUNT_SID=.. TWILIO_AUTH_TOKEN=.. TWILIO_FROM=+1.. node server.js`
  then point the Twilio number's voice webhook at `POST /twiml`.
- The zone map is a labelled schematic grid, not a real map.

## Run it
- Demo: open `index.html`, tap a scenario (P1 baby+grandmother / vague
  address refused / ankle-deep supplies). Browser voice optional.
- Tests: `python3 evaluate.py` — 13/13 scripted dialogs (address gate,
  ETA refusal, priority bands, correction flow, word numbers, masking).

## Stack
Vanilla JS core (browser + Node) · Twilio Conversation Relay + Messages ·
Node `ws` · MIT
