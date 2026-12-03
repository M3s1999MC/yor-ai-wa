// services/aiService.js
const { env } = require("../config/env");
const { YOR_SYSTEM_PROMPT, buildUserContext } = require("./yorPrompt");

const TIMEOUT_MS = 30000;
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

async function callApi(body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${env.aiBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.aiApiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {string} messageText
 * @param {string[]} availableStickerTags
 * @param {{ senderName?: string, chatHistory?: string[] }} [ctx]
 */
async function generateYorReply(messageText, availableStickerTags = [], ctx = {}) {
  if (!env.aiApiKey) {
    throw new Error("Falta AI_API_KEY en las variables de entorno.");
  }

  const body = {
    model: env.aiModel,
    messages: [
      { role: "system", content: YOR_SYSTEM_PROMPT },
      { role: "user", content: buildUserContext(messageText, availableStickerTags, ctx) },
    ],
    temperature: 0.75,
    max_tokens: 400, // Yor responde corto; evita respuestas larguísimas
  };

  let response = await callApi(body);
  if (!response.ok && RETRYABLE.has(response.status)) {
    await new Promise((r) => setTimeout(r, 1500));
    response = await callApi(body); // un reintento
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Error en la API de IA (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

module.exports = { generateYorReply };
