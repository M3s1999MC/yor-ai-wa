const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const readline = require("readline");
const { env } = require("../config/env");

function askQuestion(text) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(text, (ans) => {
      rl.close();
      resolve(ans.trim());
    })
  );
}

async function startBaileysClient({ onMessage }) {
  const { state, saveCreds } = await useMultiFileAuthState(env.sessionDir || "./session");
  const { version } = await fetchLatestBaileysVersion();

  const usePairingCode = process.argv.includes("--code");

  const sock = makeWASocket({
    version,
    logger: pino({ level: "silent" }),
    printQRInTerminal: !usePairingCode,
    auth: state,
    browser: ["Ubuntu", "Chrome", "20.0.04"],
  });

  // Vinculación por código de 8 dígitos si se ejecuta con `node index.js --code`
  if (usePairingCode && !sock.authState.creds.registered) {
    const phoneNumber = await askQuestion("Ingresa el número de WhatsApp (ej. 573001234567): ");
    const code = await sock.requestPairingCode(phoneNumber.replace(/[^0-9]/g, ""));
    console.log(`\nCódigo de vinculación: ${code?.match(/.{1,4}/g)?.join("-")}\n`);
  }

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) {
        startBaileysClient({ onMessage });
      } else {
        console.log("Sesión cerrada. Borra la carpeta de sesión para volver a vincular.");
      }
    } else if (connection === "open") {
      console.log("✅ Yor Forger conectada a WhatsApp mediante Baileys.");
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
