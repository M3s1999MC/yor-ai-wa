// config/mongo.js
const { MongoClient } = require("mongodb");

async function connectMongo(uri) {
  if (!uri) throw new Error("Falta MONGODB_URI");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  // Usa el nombre de BD de la URI; si no trae, usa MONGODB_DB o "yor_ai_wa"
  const db = client.db(process.env.MONGODB_DB || undefined);
  const name = db.databaseName === "test" ? "yor_ai_wa" : db.databaseName;
  const finalDb = name === db.databaseName ? db : client.db(name);

  await finalDb.command({ ping: 1 });
  console.log(`🍃 MongoDB conectado (${finalDb.databaseName})`);
  return finalDb;
}

module.exports = { connectMongo };
