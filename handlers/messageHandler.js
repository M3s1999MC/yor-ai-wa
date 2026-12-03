// handlers/messageHandler.js
const { askAI, resetHistory } = require("../services/aiService");

const GROUP_PREFIXES = ["/ia ", "!ia "]; // en grupos solo responde con estos prefijos
const COOLDOWN_MS = 3000; // anti-spam por usuario
const MAX_INPUT_CHARS = 4000;

const lastMessageAt = new Map(); // jid -> timestamp
const busy = new Set(); // chats con una respuesta en curso

const HELP_TEXT =
  "Hola 👋 Soy un asistente con IA.\n\n" +
  "Escríbeme lo que quieras y te respondo.\n" +
  "/reset - borra la memoria de nuestra conversación\n" +
  "/ayuda - muestra este mensaje\n" +
  "En grupos, empieza tu mensaje con /ia";

function extractText(msg) {
  const m = msg.message;
  if (!m) return null;
  // Mensajes efímeros / de visualización única vienen envueltos
  const inner = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m;
  return (
    inner.conversation ||
    inner.extendedTextMessage?.text ||
    inner.imageMessage?.caption ||
    inner.videoMessage?.caption ||
    null
  );
}

async function reply(sock, jid, msg, text) {
  await sock.sendMessage(jid, { text }, { quoted: msg });
}

async function handleIncomingMessage(sock, msg, stickerManager) {
  if (!msg?.message || msg.key.fromMe) return;

  const jid = msg.key.remoteJid;
  if (!jid || jid === "status@broadcast") return;
  const isGroup = jid.endsWith("@g.us");

  // 1) Gancho opcional para tu sticker manager.
  //    Si implementa handle(sock, msg) y devuelve true, el mensaje ya fue atendido.
  if (stickerManager && typeof stickerManager.handle === "function") {
    const handled = await stickerManager.handle(sock, msg);
    if (handled) return;
  }

  let text = extractText(msg);
  if (!text) return;
  text = text.trim();

  // 2) En grupos solo respondemos si usan el prefijo
  if (isGroup) {
    const prefix = GROUP_PREFIXES.find((p) => text.toLowerCase().startsWith(p));
    if (!prefix) return;
    text = text.slice(prefix.length).trim();
    if (!text) return;
  }

  // 3) Comandos
  const lower = text.toLowerCase();
  if (lower === "/ayuda" || lower === "/help") {
    return reply(sock, jid, msg, HELP_TEXT);
  }
  if (lower === "/reset") {
    await resetHistory(jid);
    return reply(sock, jid, msg, "Listo, borré la memoria de esta conversación 🧹");
  }

  // 4) Protecciones: cooldown, un mensaje a la vez por chat y límite de tamaño
  const now = Date.now();
  if (now - (lastMessageAt.get(jid) || 0) < COOLDOWN_MS) return;
  if (busy.has(jid)) return;
  lastMessageAt.set(jid, now);

  if (text.length > MAX_INPUT_CHARS) {
    return reply(sock, jid, msg, "Tu mensaje es muy largo, ¿puedes resumirlo un poco?");
  }

  // 5) Respuesta de IA
  busy.add(jid);
  try {
    await sock.readMessages([msg.key]);
    await sock.sendPresenceUpdate("composing", jid);

    const answer = await askAI(jid, text);

    await sock.sendPresenceUpdate("paused", jid);
    await reply(sock, jid, msg, answer);
  } catch (err) {
    console.error("Error con la IA:", err);
    await reply(sock, jid, msg, "Tuve un problema procesando tu mensaje, intenta otra vez en un momento.");
  } finally {
    busy.delete(jid);
  }
}

module.exports = { handleIncomingMessage };
