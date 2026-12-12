// Runs the real API against a throwaway in-memory MongoDB, seeded with the
// full catalog and sample orders, for the Playwright end-to-end tests.
// Never touches the real database. Started by frontend/playwright.config.js.
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET ??= "e2e-secret";
process.env.ADMIN_EMAILS ??= "owner@tidewater.test";
process.env.CLIENT_ORIGIN ??= "http://localhost:5173";

const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri("tidewater-e2e");

const { connectDB } = await import("../src/config/db.js");
const { seedCatalogIfEmpty } = await import("../src/lib/catalog.js");
const { default: app } = await import("../src/app.js");

await connectDB();
await seedCatalogIfEmpty();
const port = process.env.PORT || 5000;
const server = app.listen(port, () => console.log(`E2E API on port ${port}`));

const stop = async () => {
  server.close();
  await mongo.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
