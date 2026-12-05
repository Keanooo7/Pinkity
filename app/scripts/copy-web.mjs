// Build the iOS app's web bundle from Alistair's web/ app, unchanged, plus native.js (points /api at the server).
// Usage: API_BASE=http://10.0.0.187:8787 node scripts/copy-web.mjs   (then: npx cap sync ios)
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const base = process.env.API_BASE;
if (!base) throw new Error("set API_BASE, e.g. API_BASE=http://10.0.0.187:8787");
rmSync("www", { recursive: true, force: true });
cpSync("../web", "www", { recursive: true });
writeFileSync("www/native.js", readFileSync("native/native.js", "utf8").replace("__API_BASE__", base));
const html = readFileSync("www/index.html", "utf8");
if (!html.includes('<script src="app.js"></script>')) throw new Error("web/index.html no longer loads app.js the way this script expects");
writeFileSync("www/index.html", html.replace('<script src="app.js"></script>', '<script src="native.js"></script>\n  <script src="app.js"></script>'));
console.log(`www/ built from web/ with /api -> ${base}`);
