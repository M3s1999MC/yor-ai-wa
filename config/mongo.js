// config/mongo.js
const { MongoClient } = require("mongodb");

async function connectMongo(uri) {
  if (!uri) throw new Error("Falta MONGODB_URI");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
  } catch (err) {
    console.error(
      "❌ No pude conectar a MongoDB Atlas. Revisa: (1) Network Access con 0.0.0.0/0, " +
        "(2) usuario y contraseña de MONGODB_URI (codifica símbolos como @ o #), " +
        "(3) NODE_VERSION=20 en Render."
    );
    throw err;
  }

  // Usa el nombre de BD de la URI; si no trae, usa MONGODB_DB o "yor_ai_wa"
  const db = client.db(process.env.MONGODB_DB || undefined);
  const name = db.databaseName === "test" ? "yor_ai_wa" : db.databaseName;
  const finalDb = name === db.databaseName ? db : client.db(name);

  await finalDb.command({ ping: 1 });
  console.log(`🍃 MongoDB conectado (${finalDb.databaseName})`);
  return finalDb;
}

module.exports = { connectMongo };
