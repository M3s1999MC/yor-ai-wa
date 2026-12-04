// config/env.js
const path = require("path");
require("dotenv").config();

const digits = (v = "") => String(v).replace(/\D/g, "");
const int = (v, def) => (Number.isFinite(Number(v)) && v !== undefined && v !== "" ? Number(v) : def);

const env = {
  // IA (API compatible con el formato de OpenAI /chat/completions)
  aiApiKey: process.env.AI_API_KEY || "",
  aiModel: process.env.AI_MODEL || "gpt-4o-mini",
  aiBaseUrl: (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, ""),

  // Base de datos
  mongoUri: process.env.MONGODB_URI || "",

  // WhatsApp
  pairingNumber: digits(process.env.PAIRING_NUMBER), // solo dígitos, con código de país
  sessionDir: path.resolve(process.env.SESSION_DIR || "./session"), // solo si AUTH_STORE=file
  authStore: (process.env.AUTH_STORE || "mongo").toLowerCase(), // "mongo" | "file"
  authCollection: process.env.AUTH_COLLECTION || "wa_auth",
  debugMessages: process.env.DEBUG_MESSAGES === "1", // 1 = registra en consola cada mensaje recibido
  pairKey: process.env.PAIR_KEY || "", // opcional: si la defines, /pair exige ?key=CLAVE; vacía = página abierta

  // Historial del chat que se le pasa a la IA
  historyLimit: int(process.env.HISTORY_LIMIT, 30),
  historyTtlDays: int(process.env.HISTORY_TTL_DAYS, 7),
};

const missing = [];
if (!env.mongoUri) missing.push("MONGODB_URI");
if (!env.pairingNumber) missing.push("PAIRING_NUMBER");
if (missing.length) {
  throw new Error(`Faltan variables en .env: ${missing.join(", ")}`);
}
if (!env.aiApiKey) {
  console.warn("⚠️  AI_API_KEY está vacío: el bot se conectará pero no podrá responder con IA.");
}

module.exports = { env };
