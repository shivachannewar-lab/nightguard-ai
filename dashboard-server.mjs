import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("docs");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

http.createServer((req, res) => {
  const pathname = decodeURIComponent((req.url || "/").split("?")[0]);
  const file = path.resolve(root, "." + (pathname === "/" ? "/dashboard.html" : pathname));

  if (!file.startsWith(root + path.sep) && file !== root) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(err.code === "ENOENT" ? 404 : 500);
      return res.end("File unavailable");
    }
    res.writeHead(200, {
      "Content-Type": types[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(data);
  });
}).listen(8080, "127.0.0.1", () => {
  console.log("NIGHTGUARD AI dashboard running at http://127.0.0.1:8080/");
});
