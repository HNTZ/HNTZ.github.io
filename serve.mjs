// Petit serveur statique sans dépendance, pour prévisualiser le site en local.
// Usage : node serve.mjs [port]   (port par défaut : 4321)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.argv[2] || process.env.PORT || 4321);

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
};

// Seuls les fichiers du site sont servis
const allowed = new Set([".html", ".css", ".js", ".svg", ".ico", ".jpg"]);

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  const file = normalize(join(root, path.endsWith("/") ? path + "index.html" : path));
  const ext = extname(file);

  if (!file.startsWith(root) || file.includes(`${sep}.`) || !allowed.has(ext) || file.endsWith("serve.mjs")) {
    res.writeHead(404).end("Introuvable");
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": types[ext], "Cache-Control": "no-cache" }).end(body);
  } catch {
    res.writeHead(404).end("Introuvable");
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Portfolio : http://localhost:${port}`);
});
