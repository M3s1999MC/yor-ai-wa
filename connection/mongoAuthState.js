// connection/mongoAuthState.js
// Igual que useMultiFileAuthState de Baileys, pero guarda todo en una colección de Mongo.
// Así la sesión sobrevive a reinicios y redeploys (Render, Railway, etc.).

async function useMongoAuthState(collection, { BufferJSON, initAuthCreds, proto }) {
  const write = (id, data) =>
    collection.replaceOne(
      { _id: id },
      { _id: id, value: JSON.stringify(data, BufferJSON.replacer), updatedAt: new Date() },
      { upsert: true }
    );

  const read = async (id) => {
    const doc = await collection.findOne({ _id: id });
    return doc ? JSON.parse(doc.value, BufferJSON.reviver) : null;
  };

  const creds = (await read("creds")) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          await Promise.all(
            ids.map(async (id) => {
              let value = await read(`${type}-${id}`);
              if (type === "app-state-sync-key" && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              data[id] = value;
            })
          );
          return data;
        },
        set: async (data) => {
          const ops = [];
          for (const category of Object.keys(data)) {
            for (const id of Object.keys(data[category])) {
              const value = data[category][id];
              const _id = `${category}-${id}`;
              if (value) {
                ops.push({
                  replaceOne: {
                    filter: { _id },
                    replacement: {
                      _id,
                      value: JSON.stringify(value, BufferJSON.replacer),
                      updatedAt: new Date(),
                    },
                    upsert: true,
                  },
                });
              } else {
                ops.push({ deleteOne: { filter: { _id } } });
              }
            }
          }
          if (ops.length) await collection.bulkWrite(ops, { ordered: false });
        },
      },
    },
    saveCreds: () => write("creds", creds),
    clear: () => collection.deleteMany({}),
  };
}

module.exports = { useMongoAuthState };
