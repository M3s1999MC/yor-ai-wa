// connection/whatsappClient.js
// Fachada: levanta un servidor HTTP mínimo (los "Web Service" de Render/Railway lo exigen
// para considerar el servicio vivo) y luego arranca el cliente de Baileys.
const http = require("http");
const { startBaileysClient } = require("./baileysClient");

const startedAt = Date.now();

function startHealthServer() {
  const port = process.env.PORT;
  if (!port) return null; // en local no hace falta

  const server = http.createServer((req, res) => {
    if (req.url === "/health" || req.url === "/") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) }));
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  server.listen(port, () => console.log(`🌐 Health check en el puerto ${port} (/health)`));
  return server;
}

async function startWhatsAppClient(options) {
  startHealthServer();
  return startBaileysClient(options);
}

module.exports = { startWhatsAppClient, startHealthServer, startBaileysClient };
