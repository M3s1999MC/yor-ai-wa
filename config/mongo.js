const { MongoClient } = require("mongodb");

let dbInstance = null;

async function connectMongo(uri) {
  if (dbInstance) return dbInstance;
  if (!uri) throw new Error("Falta MONGODB_URI en las variables de entorno.");

  const client = new MongoClient(uri);
  await client.connect();
  dbInstance = client.db();
  return dbInstance;
}

module.exports = { connectMongo };
