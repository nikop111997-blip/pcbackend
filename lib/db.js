
import { MongoClient } from "mongodb";

const options = {};

let clientPromise;

const globalForMongo = globalThis;

async function getMongoClient() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is not defined");
  }

  if (!clientPromise) {
    if (process.env.NODE_ENV === "development") {
      if (!globalForMongo._mongoClientPromise) {
        const client = new MongoClient(uri, options);

        globalForMongo._mongoClientPromise = client.connect();
      }

      clientPromise = globalForMongo._mongoClientPromise;
    } else {
      const client = new MongoClient(uri, options);

      clientPromise = client.connect();
    }
  }

  return clientPromise;
}

export async function getDB() {
  const client = await getMongoClient();

  return client.db(
    process.env.MONGODB_DB || "purple"
  );
}
