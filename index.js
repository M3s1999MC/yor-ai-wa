// index.js
require("dotenv").config();
const { connectMongo } = require("./config/mongo");
const { startServer, startWhatsAppClient } = require("./connection/whatsappClient");
const { handleIncomingMessage } = require("./handlers/messageHandler");
const { RemoteStickerManager } = require("./handlers/stickerHandler");

async function startBot() {
  // 1) Servidor web primero: Render exige un puerto abierto y /pair debe estar disponible ya
  startServer();

  // 2) Base de datos y stickers
  const db = await connectMongo(process.env.MONGODB_URI);
  const stickerManager = new RemoteStickerManager(db);
  await stickerManager.init();

  // 3) WhatsApp
  await startWhatsAppClient({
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

process.on("unhandledRejection", (err) => console.error("unhandledRejection:", err));

startBot().catch((err) => {
  console.error("Error fatal al iniciar:", err);
  process.exit(1);
});
