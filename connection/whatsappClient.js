// connection/whatsappClient.js
// Levanta el servidor HTTP (necesario en Render) con:
//   GET  /health                 -> estado básico (público)
//   GET  /pair                   -> página para ver el código de vinculación
//   GET  /pair/status            -> JSON que usa la página
//   POST /pair/new               -> pide un código nuevo
// Por defecto /pair es abierta. Si defines PAIR_KEY, hay que añadir ?key=CLAVE.
// y después arranca el cliente de Baileys.
const http = require("http");
const crypto = require("crypto");
const { env } = require("../config/env");
const { startBaileysClient } = require("./baileysClient");
const status = require("./status");

const startedAt = Date.now();
let lastNewCodeAt = 0;

const PAGE = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Vincular WhatsApp</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#111418; color:#e8eaed;
         font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { width:min(92vw,420px); text-align:center; padding:28px 22px; background:#1b2027; border-radius:16px;
         box-shadow:0 8px 30px rgba(0,0,0,.35); }
  h1 { font-size:1.15rem; margin:0 0 6px; }
  p { color:#9aa4b2; margin:6px 0 0; font-size:.92rem; line-height:1.4; }
  .badge { display:inline-block; margin:14px 0; padding:4px 12px; border-radius:999px; font-size:.82rem; background:#2a313b; }
  .code { font-family: ui-monospace, "SF Mono", Consolas, monospace; font-size:2.4rem; letter-spacing:.12em;
          margin:18px 0 6px; padding:14px 8px; background:#0f1317; border-radius:12px; user-select:all; }
  .bar { height:6px; border-radius:3px; background:#2a313b; overflow:hidden; margin:10px 0 4px; }
  .bar > div { height:100%; width:100%; background:#25d366; transition:width 1s linear; }
  button { margin-top:16px; padding:10px 18px; border:0; border-radius:10px; font-size:.95rem; cursor:pointer;
           background:#25d366; color:#06210f; font-weight:600; }
  button:disabled { opacity:.5; cursor:default; }
  .hidden { display:none; }
</style>
</head>
<body>
<main>
  <h1>Vincular WhatsApp</h1>
  <div id="badge" class="badge">Cargando…</div>

  <section id="pairing" class="hidden">
    <p>En el teléfono del bot: <b>WhatsApp › Dispositivos vinculados › Vincular dispositivo › Vincular con el número de teléfono</b> y escribe:</p>
    <div id="code" class="code">----</div>
    <div class="bar"><div id="fill"></div></div>
    <p id="left"></p>
  </section>

  <section id="open" class="hidden">
    <p>El bot ya está vinculado y funcionando. Puedes cerrar esta página.</p>
  </section>

  <section id="wait" class="hidden">
    <p id="waitText">Esperando el código…</p>
  </section>

  <button id="again" class="hidden">Pedir código nuevo</button>
</main>
<script>
  const key = new URLSearchParams(location.search).get("key") || "";
  const $ = (id) => document.getElementById(id);
  const show = (id, on) => $(id).classList.toggle("hidden", !on);

  async function tick() {
    try {
      const r = await fetch("/pair/status?key=" + encodeURIComponent(key), { cache: "no-store" });
      if (!r.ok) { $("badge").textContent = "Clave incorrecta"; return; }
      const s = await r.json();

      show("open", s.connection === "open");
      show("pairing", !!s.pairingCode);
      show("wait", s.connection !== "open" && !s.pairingCode);
      show("again", s.connection !== "open");

      if (s.connection === "open") {
        $("badge").textContent = "✅ Conectado";
      } else if (s.pairingCode) {
        const left = Math.max(0, s.ttlSeconds - s.ageSeconds);
        $("badge").textContent = "Esperando que lo escribas";
        $("code").textContent = s.pairingCode.replace(/(.{4})(?=.)/, "$1-");
        $("fill").style.width = (left / s.ttlSeconds * 100) + "%";
        $("left").textContent = left > 0 ? "Caduca en ~" + left + " s" : "Probablemente ya caducó: pide uno nuevo";
      } else {
        $("badge").textContent = "Generando código…";
        $("waitText").textContent = "Esperando que WhatsApp entregue un código. Esto tarda unos segundos.";
      }
    } catch {
      $("badge").textContent = "Sin conexión con el servidor";
    }
  }

  $("again").addEventListener("click", async () => {
    $("again").disabled = true;
    try { await fetch("/pair/new?key=" + encodeURIComponent(key), { method: "POST" }); } catch {}
    setTimeout(() => { $("again").disabled = false; }, 15000);
    tick();
  });

  tick();
  setInterval(tick, 2000);
</script>
</body>
</html>`;

function authorized(url) {
  if (!env.pairKey) return true; // sin PAIR_KEY la página es abierta
  const given = Buffer.from(url.searchParams.get("key") || "");
  const expected = Buffer.from(env.pairKey);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

function send(res, code, body, type = "application/json") {
  res.writeHead(code, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
  });
  res.end(body);
}

let serverInstance = null;

function startServer() {
  if (serverInstance) return serverInstance; // ya está levantado
  const port = process.env.PORT;
  if (!port) return null; // en local sin PORT no se levanta

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;

    if (path === "/" || path === "/health") {
      const { connection } = status.snapshot();
      return send(res, 200, JSON.stringify({ status: "ok", whatsapp: connection, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) }));
    }

    if (path.startsWith("/pair")) {
      if (!authorized(url)) {
        return send(res, 401, "No autorizado", "text/plain; charset=utf-8");
      }

      if (path === "/pair" && req.method === "GET") {
        return send(res, 200, PAGE, "text/html; charset=utf-8");
      }
      if (path === "/pair/status" && req.method === "GET") {
        return send(res, 200, JSON.stringify(status.snapshot()));
      }
      if (path === "/pair/new" && req.method === "POST") {
        if (Date.now() - lastNewCodeAt < 15000) return send(res, 429, JSON.stringify({ ok: false, error: "Espera unos segundos" }));
        if (status.state.connection === "open" || !status.hooks.requestNewCode) {
          return send(res, 409, JSON.stringify({ ok: false }));
        }
        lastNewCodeAt = Date.now();
        status.hooks.requestNewCode();
        return send(res, 200, JSON.stringify({ ok: true }));
      }
    }

    send(res, 404, "No encontrado", "text/plain; charset=utf-8");
  });

  server.listen(port, () => {
    console.log(`🌐 Servidor en el puerto ${port} (/health, /pair${env.pairKey ? " con clave" : ""})`);
  });
  serverInstance = server;
  return server;
}

async function startWhatsAppClient(options) {
  startServer();
  return startBaileysClient(options);
}

module.exports = { startWhatsAppClient, startServer, startBaileysClient };
