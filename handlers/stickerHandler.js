// handlers/stickerHandler.js
// Stickers guardados en Mongo (colección "stickers") como { tag, url, enabled }.
// La url debe apuntar a un archivo .webp público. Puede haber varias urls por tag.

function normalizeTag(tag = "") {
  return String(tag).trim().toLowerCase().replace(/\s+/g, "_");
}

class RemoteStickerManager {
  constructor(db) {
    this.col = db.collection("stickers");
    this.cache = new Map(); // tag -> [urls]
  }

  async init() {
    await this.col.createIndex({ tag: 1 });
    await this.refresh();
    console.log(`🎴 Stickers cargados: ${this.cache.size} tags`);
  }

  async refresh() {
    const docs = await this.col.find({ enabled: { $ne: false } }).toArray();
    const next = new Map();
    for (const d of docs) {
      const tag = normalizeTag(d.tag);
      if (!tag || !d.url) continue;
      if (!next.has(tag)) next.set(tag, []);
      next.get(tag).push(d.url);
    }
    this.cache = next;
  }

  // Lista de tags para pasarle a la IA
  getTags() {
    return [...this.cache.keys()];
  }

  async add(tag, url) {
    const t = normalizeTag(tag);
    if (!/^[a-z0-9_\-áéíóúñ]{1,32}$/.test(t)) {
      throw new Error("Tag inválido: usa letras, números, guion o guion bajo (máx. 32).");
    }
    if (!/^https?:\/\//i.test(url)) throw new Error("La URL debe empezar con http:// o https://");

    await this.col.updateOne(
      { tag: t, url },
      { $set: { tag: t, url, enabled: true, updatedAt: new Date() } },
      { upsert: true }
    );
    await this.refresh();
    return t;
  }

  async remove(tag, url) {
    const filter = { tag: normalizeTag(tag) };
    if (url) filter.url = url;
    const res = await this.col.deleteMany(filter);
    await this.refresh();
    return res.deletedCount;
  }

  // Envía un sticker aleatorio del tag. Devuelve true si lo envió.
  async sendByTag(sock, jid, tag, { quoted } = {}) {
    const urls = this.cache.get(normalizeTag(tag));
    if (!urls?.length) return false;
    const url = urls[Math.floor(Math.random() * urls.length)];
    try {
      await sock.sendMessage(jid, { sticker: { url } }, quoted ? { quoted } : undefined);
      return true;
    } catch (err) {
      console.error(`No pude enviar el sticker "${tag}":`, err.message);
      return false;
    }
  }
}

module.exports = { RemoteStickerManager };
