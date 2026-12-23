/* SIRENE phone server — Twilio Conversation Relay.
   Judges dial the Twilio number -> Twilio POSTs /twiml -> we return
   <Connect><ConversationRelay url="wss://HOST/relay"/></Connect> ->
   Twilio streams caller speech as text over the websocket; every reply
   comes from the SAME core.js the web demo uses. No second brain.
   SMS summary via Twilio Messages when credentials exist; without them
   the ticket still queues and the log says SMS was not sent (honest).
   Run: npm i && TWILIO_ACCOUNT_SID=.. TWILIO_AUTH_TOKEN=.. TWILIO_FROM=+1.. node server.js */
"use strict";
const http = require("http");
const core = require("./core.js");

let WebSocketServer;
try { ({ WebSocketServer } = require("ws")); }
catch (e) { console.error("Missing dependency: run `npm install` (ws). Web demo works without it."); process.exit(1); }

const PORT = process.env.PORT || 8080;
const sessions = new Map();

async function sendSms(to, body) {
  const sid = process.env.TWILIO_ACCOUNT_SID, tok = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_FROM;
  if (!sid || !tok || !from) { console.log("[sms:not-sent:no-credentials]", to, body); return false; }
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(sid + ":" + tok).toString("base64"),
               "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: from, Body: body })
  });
  console.log("[sms]", r.status, to);
  return r.ok;
}

const server = http.createServer((req, res) => {
  if (req.url === "/twiml" && req.method === "POST") {
    const host = req.headers.host;
    res.writeHead(200, { "Content-Type": "text/xml" });
    return res.end(`<?xml version="1.0" encoding="UTF-8"?>
<Response><Connect><ConversationRelay url="wss://${host}/relay" welcomeGreeting="Halo, ini SIRENE, posko banjir. Sebutkan alamat persis Anda: nama jalan, nomor rumah, dan patokan terdekat." language="id-ID" /></Connect></Response>`);
  }
  if (req.url === "/health") { res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, sessions: sessions.size,
      sms: !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_FROM) })); }
  res.writeHead(404); res.end("SIRENE relay server. Web demo: index.html");
});

const wss = new WebSocketServer({ server, path: "/relay" });
wss.on("connection", (ws) => {
  const id = Math.random().toString(36).slice(2);
  const session = core.createSession({ phone: "+6281200000000" });
  sessions.set(id, session);
  ws.on("message", async (raw) => {
    let msg; try { msg = JSON.parse(raw); } catch (e) { return; }
    if (msg.type === "setup") {
      if (msg.from) session.phone = msg.from;
      return;
    }
    if (msg.type === "prompt" && msg.voicePrompt) {
      const out = core.step(session, msg.voicePrompt);
      ws.send(JSON.stringify({ type: "text", token: out.reply, last: true }));
      if (out.action === "ticket-created" && session.ticket)
        await sendSms(session.phone, session.ticket.sms);
    }
    if (msg.type === "interrupt") console.log("[interrupt]", id);
  });
  ws.on("close", () => sessions.delete(id));
});

server.listen(PORT, () => console.log("SIRENE relay on :" + PORT + "  POST /twiml  WS /relay"));
