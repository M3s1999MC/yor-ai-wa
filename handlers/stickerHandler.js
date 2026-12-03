const fs = require("fs");
const path = require("path");
const { env } = require("../config/env");

// Almacena referencias a stickers extraídos de mensajes del propio número vinculado
// (sin guardar archivos de sticker en disco como assets estáticos)
class AccountStickerManager {
  constructor(indexPath = env.stickerIndexPath) {
    this.indexPath = indexPath;
    this.stickers = this._loadIndex();
  }

  _loadIndex() {
    try {
      if (fs.existsSync(this.indexPath)) {
        const raw = fs.readFileSync(this.indexPath, "utf8");
        return JSON.parse(raw);
      }
    } catch (_) {
      // Si no existe o está vacío, inicia limpio
    }
    return [];
  }

  _saveIndex() {
    const dir = path.dirname(this.indexPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.indexPath, JSON.stringify(this.stickers.slice(-100), null, 2));
  }

  // Registra un sticker visto o enviado por el número vinculado
  registerStickerFromMessage(msg) {
    const stickerContent = msg?.message?.stickerMessage;
    if (!stickerContent) return null;

    const id = stickerContent.fileSha256
      ? Buffer.from(stickerContent.fileSha256).toString("base64").slice(0, 16)
      : `stk_${Date.now()}`;

    const exists = this.stickers.some((item) => item.id === id);
    if (exists) return id;

    const entry = {
      id,
      capturedAt: new Date().toISOString(),
      // Guardamos el objeto del mensaje o metadatos para reenviarlo desde el número
      message: msg,
    };

    this.stickers.push(entry);
    this._saveIndex();
    return id;
  }

  getAvailableIds() {
    return this.stickers.map((s) => s.id);
  }

  pickSticker(requestedIdOrHint, fallbackText = "") {
    if (this.stickers.length === 0) return null;

    if (requestedIdOrHint) {
      const exact = this.stickers.find(
        (s) => s.id.toLowerCase() === requestedIdOrHint.toLowerCase()
      );
      if (exact) return exact;
    }

    // Si se pidió un sticker o aplica por contexto, toma uno reciente del número
    if (requestedIdOrHint || fallbackText) {
      return this.stickers[this.stickers.length - 1];
    }

    return null;
  }

  // Reenvía el sticker extraído del número vinculado usando el socket de WhatsApp
  async sendAccountSticker(sock, jid, stickerEntry) {
    if (!stickerEntry?.message?.message?.stickerMessage) return false;

    // En Baileys se puede reenviar el mensaje de sticker directamente desde el historial del número
    await sock.sendMessage(jid, { forward: stickerEntry.message });
    return true;
  }
}

module.exports = { AccountStickerManager };
