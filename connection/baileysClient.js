// connection/baileysClient.js
const {
  default: makeWASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const { useMongoAuthState } = require("./mongoAuthState");

async function startBaileysClient({ db, onMessage }) {
  const { state, saveCreds } = await useMongoAuthState(db);
  const { version } = await fetchLatestBaileysVersion();

  const pairingNumber = (process.env.PAIRING_NUMBER || "").replace(/[^0-9]/g, "");
  const usePairingCode = Boolean(pairingNumber);

  const sock = makeWASocket({
    version,
    logger: pino({ level: "silent" }),
    printQRInTerminal: !usePairingCode,
    auth: state,
    browser: ["Ubuntu", "Chrome", "20.0.04"],
  });

  if (usePairingCode && !sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(pairingNumber);
        console.log(`\n🔑 CÓDIGO DE VINCULACIÓN (${pairingNumber}): ${code?.match(/.{1,4}/g)?.join("-")}\n`);
      } catch (err) {
        console.error("Error generando código de vinculación:", err);
      }
    }, 3000);
  }

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      if (statusCode !== DisconnectReason.loggedOut) {
        startBaileysClient({ db, onMessage });
      } else {
        console.log("Sesión cerrada. Limpia la colección baileys_auth para volver a vincular.");
      }
    } else if (connection === "open") {
      console.log("✅ Yor Forger conectada a WhatsApp (sesión en MongoDB).");
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      await onMessage(sock, msg);
    }
  });

  return sock;
}

module.exports = { startBaileysClient };
