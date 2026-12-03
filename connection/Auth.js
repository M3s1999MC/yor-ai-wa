// connection/yukiAuth.js
// Adapta aquí el gestor de sesión/vinculación que ya usa tu base de Yuki
const { env } = require("../config/env");

async function getYukiAuthState() {
  // Conecta tu helper real de autenticación de Yuki (ej. useMultiFileAuthState(env.sessionDir))
  return { sessionDir: env.sessionDir };
}

module.exports = { getYukiAuthState };
