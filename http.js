import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export function check(value, message = "Check your input.", status = 400) {
  if (!value) throw Object.assign(new Error(message), { status });
}
export function field(value, max = 100) {
  check(
    typeof value === "string" && value.trim().length > 0 && value.length <= max,
  );
  return value.trim();
}
export function database(file) {
  const db = new DatabaseSync(file);
  db.exec(
    "PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;",
  );
  return db;
}
export function transaction(db, run) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
const assets = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
  "/display.ttf": ["display.ttf", "font/ttf"],
};
export function web(route) {
  return createServer(async (req, res) => {
    const send = (status, result) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    try {
      const path = req.url.split("?")[0];
      if (req.method === "GET" && Object.hasOwn(assets, path)) {
        const [file, type] = assets[path];
        const data = readFileSync(new URL(file, import.meta.url));
        res.setHeader("Content-Type", type);
        return res.end(data);
      }
      check(path.startsWith("/api/"), "Not found", 404);
      let body = {};
      if (req.method !== "GET") {
        check(
          req.headers["content-type"] === "application/json",
          "JSON required",
          415,
        );
        if (req.headers.origin)
          check(
            new URL(req.headers.origin).host === req.headers.host,
            "Invalid origin",
            403,
          );
        let size = 0,
          chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          check(size <= 32000, "Payload too large", 413);
          chunks.push(chunk);
        }
        body = JSON.parse(Buffer.concat(chunks).toString());
        check(body && typeof body === "object" && !Array.isArray(body));
      }
      const result = await route(
        req.method + " " + path.slice(5),
        body,
        req,
        res,
      );
      check(result !== undefined, "Not found", 404);
      send(200, result);
    } catch (err) {
      const status = err.status || (err instanceof SyntaxError ? 400 : 500);
      if (status === 500) console.error(err.message);
      send(status, {
        error: err.status
          ? err.message
          : status === 400
            ? "Invalid JSON"
            : "Server error",
      });
    }
  });
}
