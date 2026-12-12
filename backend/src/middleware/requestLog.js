import crypto from "node:crypto";

// Gives every request an id (returned as X-Request-Id) and logs one JSON line
// when it finishes: method, path, status and duration. Render shows these in
// its log viewer, and the id ties a user's error to the matching log line.
// Query strings are left out of the log so search terms aren't recorded.
export function requestLog(req, res, next) {
  req.id = crypto.randomUUID();
  res.set("X-Request-Id", req.id);
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    if (process.env.NODE_ENV === "test") return;
    console.log(
      JSON.stringify({
        time: new Date().toISOString(),
        id: req.id,
        method: req.method,
        path: req.originalUrl.split("?")[0],
        status: res.statusCode,
        ms: Math.round(Number(process.hrtime.bigint() - start) / 1e6),
      })
    );
  });
  next();
}
