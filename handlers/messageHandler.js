// handlers/messageHandler.js
const { generateYorReply } = require("../services/aiService");
const { extractStickerTag } = require("../utils/textFilter");

const COOLDOWN_MS = 2500;
const MAX_INPUT_CHARS = 4000;
const MAX_HISTORY_PER_CHAT = 10;

const lastMessageAt = new Map();
const busy = new Set();
const chatHistory = new Map(); // jid -> string[]

function pushHistory(jid, line) {
  const arr = chatHistory.get(jid) || [];
  arr.push(line);
  if (arr.length > MAX_HISTORY_PER_CHAT) {
    arr.splice(0, arr.length - MAX_HISTORY_PER_CHAT);
  }
  chatHistory.set(jid, arr);
}

function extractText(msg) {
  const m = msg.message;
  if (!m) return null;
  const inner = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m;
  return (
    inner.conversation ||
    inner.extendedTextMessage?.text ||
    inner.imageMessage?.caption ||
    inner.videoMessage?.caption ||
    null
  );
}

function isBotMentioned(sock, inner, text) {
  const botJid = sock.user?.id;
  const botLid = sock.user?.lid;
  const mentions = inner.extendedTextMessage?.contextInfo?.mentionedJid || [];

  const matchedJid = mentions.some((jid) => {
    const clean = jid.split(":")[0];
    const cleanBot = botJid?.split(":")[0];
    const cleanLid = botLid?.split(":")[0];
    return (cleanBot && clean === cleanBot) || (cleanLid && clean === cleanLid);
  });

  const lower = text.toLowerCase();
  const nameMention =
    lower.includes("yor") ||
    lower.includes("forger") ||
    lower.includes("briar");

  return matchedJid || nameMention;
}

function resolveMentions(text, senderJid, quotedParticipant) {
  const mentions = [];
  let finalText = text;

  if (senderJid && finalText.includes("@usuario")) {
    const senderNumber = senderJid.split("@")[0].split(":")[0];
    finalText = finalText.replace(/@usuario/g, `@${senderNumber}`);
    mentions.push(senderJid);
  }

  if (quotedParticipant && !mentions.includes(quotedParticipant)) {
    const quotedNumber = quotedParticipant.split("@")[0].split(":")[0];
    if (finalText.includes(`@${quotedNumber}`)) {
      mentions.push(quotedParticipant);
    }
  }

  return { finalText, mentions };
}

async function handleIncomingMessage(sock, msg, stickerManager) {
  if (!msg?.message || msg.key.fromMe) return;

  const jid = msg.key.remoteJid;
  if (!jid || jid === "status@broadcast") return;

  const isGroup = jid.endsWith("@g.us");
  const senderJid = isGroup ? msg.key.participant : jid;
  const senderName = msg.pushName || "Usuario";
  const inner =
    msg.message.ephemeralMessage?.message ||
    msg.message.viewOnceMessage?.message ||
    msg.message;

  // Guarda stickers recibidos en la BD remota sin cortar el flujo
  if (inner.stickerMessage && stickerManager?.registerStickerFromMessage) {
    await stickerManager.registerStickerFromMessage(msg);
    return;
  }

  const text = (extractText(msg) || "").trim();
  if (!text) return;

  const quotedSender = inner.extendedTextMessage?.contextInfo?.participant;
  const isReplyToBot =
    quotedSender &&
    (quotedSender.split(":")[0] === sock.user?.id?.split(":")[0] ||
      quotedSender.split(":")[0] === sock.user?.lid?.split(":")[0]);

  const shouldReply = !isGroup || isBotMentioned(sock, inner, text) || isReplyToBot;
  if (!shouldReply) return;

  const now = Date.now();
  if (now - (lastMessageAt.get(jid) || 0) < COOLDOWN_MS) return;
  if (busy.has(jid)) return;
  lastMessageAt.set(jid, now);

  if (text.length > MAX_INPUT_CHARS) return;

  busy.add(jid);
  try {
    await sock.readMessages([msg.key]);
    await sock.sendPresenceUpdate("composing", jid);

    const availableTags = stickerManager?.getAvailableIds
      ? stickerManager.getAvailableIds()
      : [];

    const historySnapshot = [...(chatHistory.get(jid) || [])];

    const rawAnswer = await generateYorReply(text, availableTags, {
      senderName,
      chatHistory: historySnapshot,
    });

    const { cleanText, requestedSticker } = extractStickerTag(rawAnswer || "");

    await sock.sendPresenceUpdate("paused", jid);

    if (cleanText) {
      const { finalText, mentions } = resolveMentions(
        cleanText,
        senderJid,
        quotedSender
      );

      await sock.sendMessage(
        jid,
        { text: finalText, mentions },
        { quoted: msg }
      );

      pushHistory(jid, `${senderName}: ${text}`);
      pushHistory(jid, `Yor: ${cleanText}`);
    }

    if (requestedSticker && stickerManager?.pickSticker) {
      const chosen = stickerManager.pickSticker(requestedSticker, text);
      if (chosen) {
        await stickerManager.sendAccountSticker(sock, jid, chosen);
      }
    }
  } catch (err) {
    console.error("Error en generateYorReply:", err);
  } finally {
    busy.delete(jid);
  }
}

module.exports = { handleIncomingMessage };
