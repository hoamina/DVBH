// Them cau dich moi vao CUOI src/i18n/tu-dien.json, GIU NGUYEN dinh dang tung dong cua file (khong JSON.stringify lai ca file -
// lam vay se doi dinh dang hang nghin dong, diff khong doc duoc).
//   node frontend/scripts/i18n-them.mjs <file.json>     file.json = { "câu tiếng Việt": ["English", "Indonesia"], ... }
// Cau da co trong tu dien thi bo qua.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TU_DIEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/i18n/tu-dien.json");
const nguon = process.argv[2];
if (!nguon) {
  console.error("Cach dung: node frontend/scripts/i18n-them.mjs <file.json>");
  process.exit(2);
}
const moi = JSON.parse(fs.readFileSync(nguon, "utf8"));
let s = fs.readFileSync(TU_DIEN, "utf8");
const d = JSON.parse(s);
const them = Object.entries(moi)
  .filter(([k, v]) => !(k in d) && Array.isArray(v) && v.length === 2)
  .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
if (!them.length) {
  console.log("Khong co cau moi.");
  process.exit(0);
}
const xuong = s.includes("\r\n") ? "\r\n" : "\n";
const i = s.lastIndexOf("}");
s = s.slice(0, i).replace(/\s+$/, "") + "," + xuong + them.join("," + xuong) + xuong + "}" + xuong;
JSON.parse(s);
fs.writeFileSync(TU_DIEN, s);
console.log("Da them", them.length, "cau");
