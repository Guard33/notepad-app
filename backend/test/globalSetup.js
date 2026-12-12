import { MongoMemoryServer } from "mongodb-memory-server";

// Starts a throwaway MongoDB once per test run and hands its address to the
// test files. Nothing touches the real Atlas database.
export default async function setup({ provide }) {
  const mongo = await MongoMemoryServer.create();
  provide("mongoUri", mongo.getUri("tidewater-test"));
  return () => mongo.stop();
}
