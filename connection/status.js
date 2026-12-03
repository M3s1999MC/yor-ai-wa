// connection/status.js
// Estado compartido entre el cliente de Baileys y la página /pair.
const CODE_TTL_SECONDS = 60; // vida aproximada de un código de vinculación

const state = {
  connection: "starting", // starting | connecting | pairing | open | closed
  pairingCode: null,
  pairingAt: 0,
};

// baileysClient asigna aquí la función que fuerza un código nuevo
const hooks = { requestNewCode: null };

function setConnection(connection) {
  state.connection = connection;
  if (connection === "open") {
    state.pairingCode = null;
    state.pairingAt = 0;
  }
}

function setPairingCode(code) {
  state.pairingCode = code;
  state.pairingAt = Date.now();
  state.connection = "pairing";
}

function snapshot() {
  const age = state.pairingCode ? Math.floor((Date.now() - state.pairingAt) / 1000) : null;
  const fresh = age !== null && age <= CODE_TTL_SECONDS + 15;
  return {
    connection: state.connection,
    pairingCode: fresh ? state.pairingCode : null,
    ageSeconds: age,
    ttlSeconds: CODE_TTL_SECONDS,
  };
}

module.exports = { state, hooks, setConnection, setPairingCode, snapshot, CODE_TTL_SECONDS };
