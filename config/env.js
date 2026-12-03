require("dotenv").config();

const env = {
  aiApiKey: process.env.AI_API_KEY || "",
  aiModel: process.env.AI_MODEL || "gemini-3.5-flash",
  botName: "Yor Forger",
  sessionDir: process.env.SESSION_DIR || "./session_yuki",
  stickerIndexPath: process.env.STICKER_INDEX_PATH || "./config/stickerIndex.json",
};

module.exports = { env };
