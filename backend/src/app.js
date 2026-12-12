import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import { requestLog } from "./middleware/requestLog.js";
import authRoutes from "./routes/authRoutes.js";
import shopRoutes from "./routes/shopRoutes.js";

const app = express();

// Render sits behind a proxy; trust it so rate limiting sees real client IPs.
app.set("trust proxy", 1);

// Security headers (nosniff, HSTS, frame denial, no X-Powered-By...). The API
// is called from the Vercel frontend on another site, so allow cross-origin reads.
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(requestLog);
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN,
    credentials: true,
    exposedHeaders: ["X-Request-Id", "X-Total-Count"],
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// Health check for uptime monitoring. It pings the database, so a paused
// Atlas cluster shows up here as a 503 instead of a healthy-looking 200
// (the Nov 2026 outage: the API process was fine, the database was not).
app.get("/api/health", async (_req, res) => {
  const started = Date.now();
  try {
    if (mongoose.connection.readyState !== 1) throw new Error("not connected");
    await mongoose.connection.db.command({ ping: 1 });
    res.json({ ok: true, db: "up", dbPingMs: Date.now() - started, uptimeSeconds: Math.round(process.uptime()) });
  } catch {
    res.status(503).json({ ok: false, db: "down" });
  }
});
app.use("/api/auth", authRoutes);
app.use("/api", shopRoutes);

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

// Express 5 forwards errors thrown in async handlers here. Client errors
// (our HttpErrors, malformed JSON, oversized bodies) keep their status and
// message; anything else is logged with its request id and hidden behind a
// generic 500 that quotes the id, so a user's report can be matched to the log.
app.use((err, req, res, _next) => {
  const status = err.status ?? err.statusCode;
  if (status >= 400 && status < 500) {
    return res.status(status).json({ error: err.message });
  }
  console.error(`[${req.id}]`, err);
  res.status(500).json({ error: "Something went wrong", requestId: req.id });
});

export default app;
