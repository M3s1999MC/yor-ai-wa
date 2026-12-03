function extractStickerTag(aiResponse) {
  const regex = /\[STICKER:\s*([^\]]+)\]/i;
  const match = aiResponse.match(regex);

  if (!match) {
    return { cleanText: aiResponse.trim(), requestedSticker: null };
  }

  const requestedSticker = match[1].trim();
  const cleanText = aiResponse.replace(regex, "").trim();
  return { cleanText, requestedSticker };
}

module.exports = { extractStickerTag };
