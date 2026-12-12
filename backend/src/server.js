import "dotenv/config";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { seedCatalogIfEmpty } from "./lib/catalog.js";

const PORT = process.env.PORT || 5000;

connectDB()
  .then(seedCatalogIfEmpty)
  .then(() => app.listen(PORT, () => console.log(`API running on port ${PORT}`)))
  .catch((err) => {
    console.error("Failed to start", err);
    process.exit(1);
  });
