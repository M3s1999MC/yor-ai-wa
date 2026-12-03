// index.js
require("dotenv").config();
const { connectMongo } = require("./config/mongo");
const { startBaileysClient } = require("./connection/baileysClient");
const { handleIncomingMessage } = require("./handlers/messageHandler");
const { RemoteStickerManager } = require("./handlers/stickerHandler");

async function startBot() {
  const db = await connectMongo(process.env.MONGODB_URI);
  const stickerManager = new RemoteStickerManager(db);
  await stickerManager.init();

  await startBaileysClient({
    db,
    onMessage: async (sock, msg) => {
      try {
        await handleIncomingMessage(sock, msg, stickerManager);
      } catch (err) {
        console.error("Error procesando mensaje:", err);
      }
    },
  });
}

startBot();
