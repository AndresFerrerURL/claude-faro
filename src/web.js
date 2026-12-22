import fs from "node:fs";
import path from "node:path";

const folder = path.join(import.meta.dirname, "..", "web");
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };

/** The files of the site, loaded at startup. Only what is here gets served: never a path that comes from outside. */
export const assets = new Map(fs.readdirSync(folder).filter(n => types[path.extname(n)]).map(n => [n, { type: types[path.extname(n)], body: fs.readFileSync(path.join(folder, n)) }]));

const headers = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin"
};
export function send(res, status, type = "text/plain; charset=utf-8", body = "", more = {}) {
  res.writeHead(status, { ...headers, "Content-Type": type, ...more });
  res.end(body);
}
export function stream(res) { res.writeHead(200, { ...headers, "Content-Type": "application/x-ndjson" }); }
