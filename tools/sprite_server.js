// Serves the project on http://127.0.0.1:5202 and lets tools/render_sprites.html save its output.
// Run: node tools/sprite_server.js   then open http://127.0.0.1:5202/tools/render_sprites.html
// POST /save?path=assets/sprites/... with a data: URL (PNG) or plain text (JSON/JS) as the body.
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), OUT = path.join(ROOT, "assets", "sprites");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png",
  ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".fbx": "application/octet-stream" };

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "POST" && url.pathname === "/save") {
    const target = path.resolve(ROOT, url.searchParams.get("path") || "");
    if (!target.startsWith(OUT + path.sep)) { res.writeHead(403).end("only assets/sprites/ is writable"); return; }
    let body = ""; req.setEncoding("utf8");
    req.on("data", c => body += c);
    req.on("end", () => {
      const m = body.match(/^data:[^;]+;base64,(.*)$/s);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, m ? Buffer.from(m[1], "base64") : body);
      console.log("saved", path.relative(ROOT, target));
      res.end("ok");
    });
    return;
  }
  const file = path.resolve(ROOT, "." + decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(5202, "127.0.0.1", () => console.log("sprite server on http://127.0.0.1:5202/tools/render_sprites.html"));
