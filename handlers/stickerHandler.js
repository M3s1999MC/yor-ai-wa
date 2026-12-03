const { BufferJSON } = require("@whiskeysockets/baileys");

class RemoteStickerManager {
  constructor(db) {
    this.collection = db.collection("account_stickers");
    this.cache = [];
  }

  async init() {
    const docs = await this.collection
      .find({})
      .sort({ capturedAt: -1 })
      .limit(100)
      .toArray();
    this.cache = docs;
  }

  async registerStickerFromMessage(msg) {
    const stickerContent = msg?.message?.stickerMessage;
    if (!stickerContent) return null;

    const id = stickerContent.fileSha256
      ? Buffer.from(stickerContent.fileSha256).toString("base64").slice(0, 16)
      : `stk_${Date.now()}`;

    if (this.cache.some((s) => s.id === id)) return id;

    const serializedMsg = JSON.stringify(msg, BufferJSON.replacer);
    const entry = {
      id,
      capturedAt: new Date(),
      serializedMsg,
    };

    await this.collection.updateOne(
      { id },
      { $setOnInsert: entry },
      { upsert: true }
    );

    this.cache.unshift(entry);
    if (this.cache.length > 100) this.cache.pop();
    return id;
  }

  getAvailableIds() {
    return this.cache.map((s) => s.id);
  }

  pickSticker(requestedIdOrHint, fallbackText = "") {
    if (this.cache.length === 0) return null;

    if (requestedIdOrHint) {
      const exact = this.cache.find(
        (s) => s.id.toLowerCase() === requestedIdOrHint.toLowerCase()
      );
      if (exact) return exact;
    }

    if (requestedIdOrHint || fallbackText) {
      return this.cache[Math.floor(Math.random() * this.cache.length)];
    }

    return null;
  }

  async sendAccountSticker(sock, jid, stickerEntry) {
    if (!stickerEntry?.serializedMsg) return false;
    const rawMsg = JSON.parse(stickerEntry.serializedMsg, BufferJSON.reviver);
    await sock.sendMessage(jid, { forward: rawMsg });
    return true;
  }
}

module.exports = { RemoteStickerManager };
