// Le build de production servi en https sur le réseau local (mesures sur iPad : WebGPU
// demande https ailleurs que sur localhost). Certificat auto-signé créé une fois dans
// tmp/ (openssl) ; Safari l'accepte après « Afficher les détails » → « visiter ce site ».
//
//   npx ng build && node tools/serve-https.mjs [dossier] [port]
//
// Par défaut : dist/retro-ng-kart, port 4443. Ctrl+C pour arrêter.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";

const root = path.resolve(process.argv[2] ?? "dist/retro-ng-kart");
const port = Number(process.argv[3] ?? 4443);
const certDir = path.resolve("tmp/https");
const cert = path.join(certDir, "cert.pem");
const key = path.join(certDir, "key.pem");

if (!fs.existsSync(path.join(root, "index.html"))) {
  console.error(`Pas de build dans ${root} : lancer d'abord « npx ng build ».`);
  process.exit(1);
}
if (!fs.existsSync(cert) || !fs.existsSync(key)) {
  fs.mkdirSync(certDir, { recursive: true });
  execFileSync("openssl", [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "365",
    "-subj",
    "/CN=retro-ng-kart",
    "-keyout",
    key,
    "-out",
    cert,
  ]);
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".glb": "model/gltf-binary",
  ".bin": "application/octet-stream",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

const server = https.createServer(
  { cert: fs.readFileSync(cert), key: fs.readFileSync(key) },
  (req, res) => {
    const url = new URL(req.url ?? "/", "https://localhost");
    let file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(root, "index.html");
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "cache-control": "no-cache",
    });
    fs.createReadStream(file).pipe(res);
  },
);

server.listen(port, "0.0.0.0", () => {
  const addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((a) => a && a.family === "IPv4" && !a.internal)
    .map((a) => `https://${a.address}:${port}/`);
  console.log(`Build servi depuis ${root}`);
  for (const address of addresses) {
    console.log(`  ${address}`);
  }
});
