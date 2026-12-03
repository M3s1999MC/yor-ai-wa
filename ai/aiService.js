const { env } = require("../config/env");
const { YOR_SYSTEM_PROMPT, buildUserContext } = require("./yorPrompt");

// Conecta aquí el SDK o fetch de tu proveedor de IA configurado en .env
async function generateYorReply(messageText, availableStickerTags = []) {
  if (!env.aiApiKey) {
    throw new Error("Falta AI_API_KEY en las variables de entorno.");
  }

  const promptPayload = buildUserContext(messageText, availableStickerTags);

  // Ejemplo genérico: reemplaza este bloque por la llamada real a tu API de IA
  // manteniendo YOR_SYSTEM_PROMPT como instrucción del sistema.
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.aiApiKey}`,
    },
    body: JSON.stringify({
      model: env.aiModel,
      messages: [
        { role: "system", content: YOR_SYSTEM_PROMPT },
        { role: "user", content: promptPayload },
      ],
      temperature: 0.75,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Error en la API de IA (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

module.exports = { generateYorReply };
