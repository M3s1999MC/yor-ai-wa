// scripts/addSticker.js
// Uso: node scripts/addSticker.js <tag> <url-webp>
// Ej.: node scripts/addSticker.js feliz https://midominio.com/stickers/feliz1.webp
require("dotenv").config();
const { connectMongo } = require("../config/mongo");
const { RemoteStickerManager } = require("../handlers/stickerHandler");

async function main() {
  const [tag, url] = process.argv.slice(2);
  if (!tag || !url) {
    console.log("Uso: node scripts/addSticker.js <tag> <url-webp>");
    process.exit(1);
  }

  const db = await connectMongo(process.env.MONGODB_URI);
  const manager = new RemoteStickerManager(db);
  const saved = await manager.add(tag, url);
  console.log(`✅ Sticker guardado con tag "${saved}"`);
  await db.client.close();
}

main().catch((err) => {
  console.error("❌", err.message);
  process.exit(1);
});
