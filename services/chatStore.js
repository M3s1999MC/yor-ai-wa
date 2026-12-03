// services/chatStore.js
// Guarda los mensajes recientes de cada chat para: resúmenes, contexto de la IA
// y el mapa nombre -> jid que se usa para las menciones reales.
const { env } = require("../config/env");

function extractText(msg) {
  const m = msg?.message;
  if (!m) return null;
  const inner =
    m.ephemeralMessage?.message ||
    m.viewOnceMessage?.message ||
    m.viewOnceMessageV2?.message ||
    m.documentWithCaptionMessage?.message ||
    m;
  return (
    inner.conversation ||
    inner.extendedTextMessage?.text ||
    inner.imageMessage?.caption ||
    inner.videoMessage?.caption ||
    null
  );
}

function createChatStore(db) {
  const col = db.collection("chat_messages");

  return {
    async init() {
      try {
        await col.createIndex({ chatId: 1, ts: -1 });
        // Borra solo los mensajes viejos (TTL)
        await col.createIndex({ ts: 1 }, { expireAfterSeconds: env.historyTtlDays * 86400 });
      } catch (err) {
        console.warn("chatStore: no pude crear índices:", err.message);
      }
    },

    async record({ chatId, msgId, senderJid, senderName, text, fromMe = false }) {
      if (!chatId || !text) return;
      await col.insertOne({
        chatId,
        msgId: msgId || null,
        senderJid,
        senderName: senderName || "Usuario",
        text: String(text).slice(0, 1000),
        fromMe,
        ts: new Date(),
      });
    },

    // Devuelve líneas "Nombre: mensaje", de la más antigua a la más reciente.
    // Pasa excludeMessageId con el id del mensaje actual para no duplicarlo.
    async getRecentLines(chatId, limit = env.historyLimit, { excludeMessageId } = {}) {
      const query = { chatId };
      if (excludeMessageId) query.msgId = { $ne: excludeMessageId };
      const docs = await col.find(query).sort({ ts: -1 }).limit(limit).toArray();
      return docs.reverse().map((d) => {
        const who = d.fromMe ? "Yor" : d.senderName;
        return `${who}: ${d.text.replace(/\s+/g, " ").slice(0, 300)}`;
      });
    },

    // { "Nombre": "jid" } con la gente que ha escrito últimamente en el chat
    async getParticipantsMap(chatId, scan = 200) {
      const docs = await col
        .find({ chatId, fromMe: false })
        .sort({ ts: -1 })
        .limit(scan)
        .toArray();
      const map = {};
      for (const d of docs) {
        if (d.senderName && d.senderJid && !(d.senderName in map)) map[d.senderName] = d.senderJid;
      }
      return map;
    },
  };
}

module.exports = { createChatStore, extractText };
