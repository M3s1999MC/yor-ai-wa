// connection/Auth.js
// Elige dónde se guarda la sesión de WhatsApp según AUTH_STORE:
//   mongo (por defecto) -> colección "wa_auth" en tu base de datos
//   file                -> carpeta SESSION_DIR (solo para desarrollo local)
const fs = require("fs");
const { env } = require("../config/env");
const { useMongoAuthState } = require("./mongoAuthState");

function pick(mod, name) {
  const found = [mod[name], mod.default?.[name], mod.default?.default?.[name]].find(
    (x) => x !== undefined
  );
  if (found === undefined) throw new Error(`Baileys no exporta "${name}"`);
  return found;
}

/**
 * @returns {Promise<{ state, saveCreds: () => Promise<void>, clear: () => Promise<void> }>}
 */
async function getAuthState(db, baileys) {
  if (env.authStore === "file") {
    fs.mkdirSync(env.sessionDir, { recursive: true });
    const useMultiFileAuthState = pick(baileys, "useMultiFileAuthState");
    const { state, saveCreds } = await useMultiFileAuthState(env.sessionDir);
    return {
      state,
      saveCreds,
      clear: async () => fs.rmSync(env.sessionDir, { recursive: true, force: true }),
    };
  }

  const collection = db.collection(env.authCollection);
  return useMongoAuthState(collection, {
    BufferJSON: pick(baileys, "BufferJSON"),
    initAuthCreds: pick(baileys, "initAuthCreds"),
    proto: pick(baileys, "proto"),
  });
}

module.exports = { getAuthState };
