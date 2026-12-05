// connection/baileysClient.js
const pino = require("pino");
const { env } = require("../config/env");
const { createChatStore, extractText } = require("../services/chatStore");
const { getAuthState } = require("./Auth");
const status = require("./status");
// En connection/baileysClient.js, dentro de startBaileysClient:
const mod = await loadBaileys();
const makeWASocket = pickSocketFactory(mod);
const fetchLatestBaileysVersion = pick(mod, "fetchLatestBaileysVersion");
const DisconnectReason = pick(mod, "DisconnectReason");
const makeCacheableSignalKeyStore = pick(mod, "makeCacheableSignalKeyStore");


// Baileys 6 es CommonJS y Baileys 7 es ESM; import() dinámico funciona con ambos.
let baileysPromise;
const loadBaileys = () => (baileysPromise ||= import("@whiskeysockets/baileys"));

function pick(mod, name) {
  const found = [mod[name], mod.default?.[name], mod.default?.default?.[name]].find(
    (x) => x !== undefined
  );
  if (found === undefined) throw new Error(`Baileys no exporta "${name}"`);
  return found;
}

function pickSocketFactory(mod) {
  const candidates = [mod.makeWASocket, mod.default, mod.default?.default, mod.default?.makeWASocket];
  const fn = candidates.find((c) => typeof c === "function");
  if (!fn) throw new Error("No encontré makeWASocket en Baileys");
  return fn;
}

async function startBaileysClient({ db, onMessage }) {
// connection/baileysClient.js
const pino = require("pino");
const { env } = require("../config/env");
const { createChatStore, extractText } = require("../services/chatStore");
const { getAuthState } = require("./Auth");
const status = require("./status");

// Baileys 6 es CommonJS y Baileys 7 es ESM; import() dinámico funciona con ambos.
let baileysPromise;
const loadBaileys = () => (baileysPromise ||= import("@whiskeysockets/baileys"));

function pick(mod, name) {
  const found = [mod[name], mod.default?.[name], mod.default?.default?.[name]].find(
    (x) => x !== undefined
  );
  if (found === undefined) throw new Error(`Baileys no exporta "${name}"`);
  return found;
}

function pickSocketFactory(mod) {
  const candidates = [mod.makeWASocket, mod.default, mod.default?.default, mod.default?.makeWASocket];
  const fn = candidates.find((c) => typeof c === "function");
  if (!fn) throw new Error("No encontré makeWASocket en Baileys");
  return fn;
}

async function startBaileysClient({ db, onMessage }) {
  const mod = await loadBaileys();
  const makeWASocket = pickSocketFactory(mod);
  const fetchLatestBaileysVersion = pick(mod, "fetchLatestBaileysVersion");
  const DisconnectReason = pick(mod, "DisconnectReason");
  const makeCacheableSignalKeyStore = pick(mod, "makeCacheableSignalKeyStore");

  const chatStore = createChatStore(db);
  await chatStore.init();

  const seen = new Set(); // ids ya procesados (Baileys a veces reentrega)
  let retries = 0;
  let reconnectTimer = null;

  async function connect() {
    const { state, saveCreds, clear } = await getAuthState(db, mod);
    const { version } = await fetchLatestBaileysVersion();
    const silentLogger = pino({ level: "silent" });

    const sock = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, silentLogger),
      },
      logger: silentLogger,
      browser: ["Ubuntu", "Chrome", "22.04.4"], // necesario para el código de vinculación
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      getMessage: async () => ({ conversation: "" }),
    });

    // Todo texto que el bot envíe queda guardado en el historial como "Yor"
    const rawSend = sock.sendMessage.bind(sock);
    sock.sendMessage = async (jid, content, options) => {
      const res = await rawSend(jid, content, options);
      if (content && typeof content.text === "string") {
        chatStore
          .record({ chatId: jid, senderJid: "bot", senderName: "Yor", text: content.text, fromMe: true })
          .catch(() => {});
      }
      return res;
    };
    sock.chatStore = chatStore;

    status.setConnection("connecting");
    status.hooks.requestNewCode = () => {
      retries = 0;
      try {
        sock.end(new Error("Código nuevo solicitado"));
      } catch {}
    };

    sock.ev.on("creds.update", saveCreds);

    let pairingRequested = false;
    sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
      if (qr && !sock.authState.creds.registered && !pairingRequested) {
        pairingRequested = true;
        try {
          const code = await sock.requestPairingCode(env.pairingNumber);
          status.setPairingCode(code);
          const pretty = code.match(/.{1,4}/g)?.join("-") ?? code;
          console.log(`\n🔗 Código de vinculación: ${pretty}`);
          console.log("   WhatsApp > Dispositivos vinculados > Vincular con el número de teléfono\n");
        } catch (err) {
          pairingRequested = false;
          console.error("No pude generar el código de vinculación:", err.message);
        }
      }

      if (connection === "open") {
        retries = 0;
        status.setConnection("open");
        console.log("✅ Conectado a WhatsApp");
      }

      if (connection === "close") {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        status.setConnection("closed");
        if (statusCode === DisconnectReason.loggedOut) {
          console.error("🚪 Sesión cerrada desde el teléfono. Borro la sesión guardada; al reiniciar pedirá un código nuevo.");
          await clear().catch(() => {});
          process.exit(1);
        }
        const delay = Math.min(30000, 2000 * 2 ** retries++);
        console.log(`⚠️  Conexión cerrada (código ${statusCode ?? "?"}). Reconectando en ${delay / 1000}s...`);
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => connect().catch(console.error), delay);
      }
    });

    sock.ev.on("messages.upsert", ({ messages, type }) => {
      if (type !== "notify") return;

      for (const msg of messages) {
        const id = msg.key?.id;
        if (!id || !msg.message || seen.has(id)) continue;
        seen.add(id);
        if (seen.size > 1000) seen.delete(seen.values().next().value);

        const jid = msg.key.remoteJid;
        if (!jid || jid === "status@broadcast" || msg.key.fromMe) continue;

        const text = extractText(msg);
        if (env.debugMessages) {
          console.log(`📩 ${jid} (${msg.pushName || "?"}): ${text ? String(text).slice(0, 60) : "[sin texto]"}`);
        }
        if (text) {
          chatStore
            .record({
              chatId: jid,
              msgId: id,
              senderJid: msg.key.participant || jid,
              senderName: msg.pushName,
              text,
            })
            .catch(() => {});
        }

        Promise.resolve(onMessage(sock, msg)).catch((err) =>
          console.error("Error en onMessage:", err)
        );
      }
    });

    return sock;
  }

  return connect();
}

module.exports = { startBaileysClient };


    // Todo texto que el bot envíe queda guardado en el historial como "Yor"
    const rawSend = sock.sendMessage.bind(sock);
    sock.sendMessage = async (jid, content, options) => {
      const res = await rawSend(jid, content, options);
      if (content && typeof content.text === "string") {
        chatStore
          .record({ chatId: jid, senderJid: "bot", senderName: "Yor", text: content.text, fromMe: true })
          .catch(() => {});
      }
      return res;
    };
    sock.chatStore = chatStore; // disponible para el handler: sock.chatStore.getRecentLines(...)

    status.setConnection("connecting");
    // La página /pair llama a esto para forzar un código nuevo (cierra y reconecta)
    status.hooks.requestNewCode = () => {
      retries = 0;
      try {
        sock.end(new Error("Código nuevo solicitado"));
      } catch {}
    };

    sock.ev.on("creds.update", saveCreds);

    let pairingRequested = false;
    sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
      // Si no hay sesión, Baileys emite "qr": es la señal para pedir el código de 8 caracteres
      if (qr && !sock.authState.creds.registered && !pairingRequested) {
        pairingRequested = true;
        try {
          const code = await sock.requestPairingCode(env.pairingNumber);
          status.setPairingCode(code);
          const pretty = code.match(/.{1,4}/g)?.join("-") ?? code;
          console.log(`\n🔗 Código de vinculación: ${pretty}`);
          console.log("   WhatsApp > Dispositivos vinculados > Vincular con el número de teléfono\n");
        } catch (err) {
          pairingRequested = false;
          console.error("No pude generar el código de vinculación:", err.message);
        }
      }

      if (connection === "open") {
        retries = 0;
        status.setConnection("open");
        console.log("✅ Conectado a WhatsApp");
      }

      if (connection === "close") {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        status.setConnection("closed");
        if (statusCode === DisconnectReason.loggedOut) {
          console.error("🚪 Sesión cerrada desde el teléfono. Borro la sesión guardada; al reiniciar pedirá un código nuevo.");
          await clear().catch(() => {});
          process.exit(1); // el hosting reinicia el proceso y se genera un código de vinculación nuevo
        }
        const delay = Math.min(30000, 2000 * 2 ** retries++);
        console.log(`⚠️  Conexión cerrada (código ${statusCode ?? "?"}). Reconectando en ${delay / 1000}s...`);
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => connect().catch(console.error), delay);
      }
    });

    sock.ev.on("messages.upsert", ({ messages, type }) => {
      if (type !== "notify") return;

      for (const msg of messages) {
        const id = msg.key?.id;
        if (!id || !msg.message || seen.has(id)) continue;
        seen.add(id);
        if (seen.size > 1000) seen.delete(seen.values().next().value);

        const jid = msg.key.remoteJid;
        if (!jid || jid === "status@broadcast" || msg.key.fromMe) continue;

        const text = extractText(msg);
        if (env.debugMessages) {
          console.log(`📩 ${jid} (${msg.pushName || "?"}): ${text ? String(text).slice(0, 60) : "[sin texto]"}`);
        }
        if (text) {
          chatStore
            .record({
              chatId: jid,
              msgId: id,
              senderJid: msg.key.participant || jid,
              senderName: msg.pushName,
              text,
            })
            .catch(() => {});
        }

        Promise.resolve(onMessage(sock, msg)).catch((err) =>
          console.error("Error en onMessage:", err)
        );
      }
    });

    return sock;
  }

  return connect();
}

module.exports = { startBaileysClient };
