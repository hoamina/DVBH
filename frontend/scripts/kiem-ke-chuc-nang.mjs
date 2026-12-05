// Kiem ke chuc nang giao dien DVBH - dung cho dot chuyen giao dien Apple (2026-12-04).
//
// Muc dich: chup "anh goc" moi chuc nang dang co tren giao dien (goi API nao, nut nao, tab nao, popup nao,
// xuat Excel, tai file len, kiem quyen) theo tung module, de SAU khi chuyen giao dien chay lai che do so sanh
// va biet chac 100% chuc nang con du.
//
//   node frontend/scripts/kiem-ke-chuc-nang.mjs            -> ghi docs/chuyen-doi-giao-dien/kiem-ke-goc.json + PHU_LUC_KIEM_KE.md
//   node frontend/scripts/kiem-ke-chuc-nang.mjs --so-sanh  -> so ma hien tai voi kiem-ke-goc.json, liet ke thu bi MAT
//
// Chi doc ma nguon (regex), khong chay app, khong goi mang.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, "../src");
const OUT_DIR = path.resolve(__dirname, "../../docs/chuyen-doi-giao-dien");
const GOC = path.join(OUT_DIR, "kiem-ke-goc.json");

// ---------- doc file ----------
function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(tsx?|jsx?)$/.test(e.name) && !e.name.endsWith(".d.ts")) out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(SRC, p).replace(/\\/g, "/");
const files = walk(SRC);
const text = Object.fromEntries(files.map((f) => [rel(f), fs.readFileSync(f, "utf8")]));

// ---------- trich xuat ----------
const uniq = (a) => [...new Set(a)].sort((x, y) => x.localeCompare(y, "vi"));
const clean = (s) => s.replace(/\s+/g, " ").trim();

function normPath(p) {
  return p
    .replace(/\$\{[^}]*\}/g, ":p")
    .replace(/\?.*$/, "")
    .replace(/(:p)+/g, ":p")
    .replace(/\/+$/, "");
}

function apiCalls(src) {
  const out = [];
  const re = /\bapi\.(get|post|put|patch|delete|postForm|postBinary)\s*(?:<[^()]*?>)?\(\s*(`[^`]*`|"[^"]*"|'[^']*')/g;
  let m;
  while ((m = re.exec(src))) {
    const p = normPath(m[2].slice(1, -1));
    out.push(`${m[1].toUpperCase().replace("POSTFORM", "POST(form)").replace("POSTBINARY", "POST(file)")} ${p}`);
  }
  const re2 = /\bfetch\(\s*(`[^`]*`|"[^"]*"|'[^']*')/g;
  while ((m = re2.exec(src))) {
    const p = m[1].slice(1, -1);
    if (p.includes("/api")) out.push(`FETCH ${normPath(p)}`);
  }
  // duong dan API viet san trong bien / href (vd link tai file, mo tab moi)
  const re3 = /["'`](\/api\/[A-Za-z0-9_\-/:${}.]+)/g;
  while ((m = re3.exec(src))) out.push(`URL ${normPath(m[1])}`);
  return out;
}

// Chuoi hien thi trong 1 khoi JSX: uu tien tr("..."), sau do chu tran.
// Vi tri ket thuc the mo JSX (bo qua dau ">" nam trong {...} nhu "=>").
function endOfOpenTag(s, from = 0) {
  let depth = 0;
  let q = "";
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q && s[i - 1] !== "\\") q = ""; continue; }
    if (c === '"' || c === "'" || c === "`") { if (depth > 0 || c === '"') q = c; continue; }
    if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === ">" && depth === 0) return i;
  }
  return -1;
}
// Bo {...} long nhau.
function stripBraces(s) {
  let out = "";
  let depth = 0;
  for (const c of s) {
    if (c === "{") depth++;
    else if (c === "}") depth = Math.max(0, depth - 1);
    else if (depth === 0) out += c;
  }
  return out;
}
function labelOf(block) {
  const end = endOfOpenTag(block);
  const inner = end >= 0 ? block.slice(end + 1).replace(/<\/[^>]*>$/, "") : block;
  const t = inner.match(/\btr\(\s*"((?:[^"\\]|\\.)+)"/) || inner.match(/\btr\(\s*'((?:[^'\\]|\\.)+)'/);
  if (t) return clean(t[1]);
  // bo cac the con (tinh ca thuoc tinh co "=>")
  let rest = inner;
  let txt = "";
  while (rest.length) {
    const lt = rest.indexOf("<");
    if (lt < 0) { txt += rest; break; }
    txt += rest.slice(0, lt);
    const e = endOfOpenTag(rest, lt);
    rest = e < 0 ? "" : rest.slice(e + 1);
  }
  txt = clean(stripBraces(txt));
  return txt && txt.length <= 80 && !/[=`;]|className/.test(txt) ? txt : "";
}

function buttons(src) {
  const out = [];
  const re = /<(button|Btn|ChoiceBtn|a)\b[\s\S]*?<\/\1>/g;
  let m;
  while ((m = re.exec(src))) {
    const block = m[0];
    if (m[1] === "a" && !/onClick|download|href=\{/.test(block)) continue;
    if (!/onClick|type="submit"|download/.test(block)) continue;
    const open = block.slice(0, Math.max(0, endOfOpenTag(block)));
    const titleAttr =
      open.match(/\b(?:title|aria-label)=\{?\s*tr\(\s*"([^"]+)"/) || open.match(/\b(?:title|aria-label)="([^"]+)"/);
    const l = labelOf(block) || (titleAttr ? clean(titleAttr[1]) : "");
    if (l && /[\p{L}\p{N}]/u.test(l)) out.push(l);
  }
  // Đợt B (v1.719): <NutThem label={tr("...")} onClick=... /> (Settings) - nút "+ Thêm" vẫn còn, khung mới chỉ dời xuống thanh việc đáy.
  for (const n of src.matchAll(/<NutThem\s+label=\{tr\(\s*"([^"]+)"\s*\)\}\s+onClick=/g)) out.push(clean(n[1]));
  return out;
}

function tabs(src) {
  const out = [];
  // { key: "x", label: tr("...") } / { value: "x", label: ... } - dung cho tab, segmented, menu
  const re = /\{\s*(?:key|value|id):\s*["'][^"']+["'][^{}]*?label:\s*(?:tr\(\s*)?["'`]([^"'`]+)["'`]/g;
  let m;
  while ((m = re.exec(src))) out.push(clean(m[1]));
  return out;
}

function modals(src) {
  const out = [];
  const re = /<(Modal|Drawer|TamTruot)\b[^>]*?\btitle=\{?\s*(?:tr\(\s*)?["'`]([^"'`]+)["'`]/g;
  let m;
  while ((m = re.exec(src))) out.push(`${m[1]}: ${clean(m[2])}`);
  return out;
}

function flags(src) {
  const f = [];
  if (/exportXlsx|XLSX\.writeFile|writeFile\(|xlsx-js-style|ExportColumnPicker|xuatExcel|exportExcel/i.test(src)) f.push("Xuất Excel");
  if (/type="file"|ImportUploader|postForm|postBinary/.test(src)) f.push("Tải file lên / import");
  if (/navigator\.clipboard/.test(src)) f.push("Sao chép");
  if (/window\.open\(/.test(src)) f.push("Mở tab / link ngoài");
  if (/localStorage|sessionStorage/.test(src)) f.push("Nhớ cài đặt trên máy");
  if (/PaginatedTable/.test(src)) f.push("Bảng phân trang (PaginatedTable)");
  if (/LocCotPopover|MultiSelectFilter/.test(src)) f.push("Lọc cột / chọn nhiều");
  if (/ChartCanvas|chart\.js/.test(src)) f.push("Biểu đồ");
  if (/openCase\(/.test(src)) f.push("Mở chi tiết ca");
  if (/useMutation|api\.(post|put|patch|delete)/.test(src)) f.push("Ghi dữ liệu");
  if (/confirm\(/.test(src)) f.push("Hộp xác nhận");
  if (/print\(/.test(src)) f.push("In");
  return f;
}

function perms(src) {
  const out = [];
  const re = /\b(?:role|vaiTro|user\.vai_tro|me\.role|user\.role)\s*(?:===|!==)\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(src))) out.push(m[1]);
  const re2 = /\b(can[A-Z]\w*|hasModule|isAdmin|laAdmin|coQuyen\w*)\b/g;
  while ((m = re2.exec(src))) out.push(m[1]);
  return uniq(out);
}

// ---------- do thi import -> gan component cho module ----------
function importsOf(file) {
  const src = text[file];
  const out = [];
  const re = /(?:from\s+|import\(\s*)["'](\.{1,2}\/[^"']+)["']/g;
  let m;
  while ((m = re.exec(src))) {
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), m[1]));
    for (const ext of [".tsx", ".ts", "/index.tsx", "/index.ts", ""]) {
      if (text[base + ext] !== undefined) { out.push(base + ext); break; }
    }
  }
  return out;
}
function closure(entry, stopAt) {
  const seen = new Set();
  const st = [entry];
  while (st.length) {
    const f = st.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const g of importsOf(f)) {
      if (stopAt(g) && g !== entry) continue;
      st.push(g);
    }
  }
  return [...seen];
}

// Lay ten menu tu navConfig.ts
const nav = text["layout/navConfig.ts"];
const navLabel = {};
for (const m of nav.matchAll(/key:\s*"([^"]+)",\s*label:\s*(?:tr\()?"([^"]+)"/g)) navLabel[m[1]] = m[2];

// Lay module key -> component tu App.tsx
const app = text["App.tsx"];
const modEntries = [];
for (const m of app.matchAll(/active === "([^"]+)" && <(\w+)/g)) {
  const comp = m[2];
  const imp = app.match(new RegExp(`import \\{[^}]*\\b${comp}\\b[^}]*\\} from "\\./([^"]+)"`));
  if (!imp) continue;
  const f = ["tsx", "ts"].map((e) => `${imp[1]}.${e}`).find((x) => text[x] !== undefined);
  if (f) modEntries.push({ key: m[1], label: navLabel[m[1]] ?? m[1], file: f });
}
// Cac khoi dung chung ngoai menu
const extra = [
  { key: "_chi-tiet-ca", label: "Chi tiết ca (popup mở từ mọi màn)", file: "modules/CaseDetail.tsx" },
  { key: "_khung", label: "Khung app: thanh trên, menu, đăng nhập, thông báo, cửa sổ thông tin", file: "bootstrap.tsx" },
];

const isModuleFile = (f) =>
  modEntries.some((e) => e.file === f) || f === "modules/CaseDetail.tsx" || f === "App.tsx" || f === "bootstrap.tsx";
const isLowLevel = (f) => /^(api|i18n|theme)\//.test(f);

function inventory(entry, ownStop) {
  const fs_ = closure(entry, (g) => ownStop(g) || isLowLevel(g));
  const agg = { files: fs_.sort(), api: [], buttons: [], tabs: [], modals: [], flags: [], perms: [] };
  for (const f of fs_) {
    const s = text[f];
    agg.api.push(...apiCalls(s));
    agg.buttons.push(...buttons(s));
    agg.tabs.push(...tabs(s));
    agg.modals.push(...modals(s));
    agg.flags.push(...flags(s));
    agg.perms.push(...perms(s));
  }
  for (const k of ["api", "buttons", "tabs", "modals", "flags", "perms"]) agg[k] = uniq(agg[k]);
  return agg;
}

const result = { taoLuc: new Date().toISOString(), modules: {} };
for (const e of modEntries) {
  if (result.modules[e.key]) continue;
  result.modules[e.key] = { label: e.label, entry: e.file, ...inventory(e.file, isModuleFile) };
}
// Khung app: chi chinh App.tsx + layout/ + auth/ + login/ (khong keo theo module)
result.modules["_khung"] = {
  label: extra[1].label,
  entry: "bootstrap.tsx",
  ...inventory("bootstrap.tsx", (g) => (g !== "App.tsx" && isModuleFile(g)) || g.startsWith("modules/")),
};
result.modules["_chi-tiet-ca"] = { label: extra[0].label, entry: extra[0].file, ...inventory(extra[0].file, (g) => isModuleFile(g)) };

// File chua duoc module nao tham chieu (co the la chuc nang mo tu cho khac)
const covered = new Set(Object.values(result.modules).flatMap((m) => m.files));
result.fileChuaGan = Object.keys(text).filter((f) => !covered.has(f) && !isLowLevel(f) && !/^(lib|hooks|main|constants|types|version|vite-env)/.test(f)).sort();

// Tong
const all = (k) => uniq(Object.values(result.modules).flatMap((m) => m[k]));
result.tong = { api: all("api").length, buttons: all("buttons").length, tabs: all("tabs").length, modals: all("modals").length };

// ---------- che do so sanh ----------
if (process.argv.includes("--so-sanh")) {
  if (!fs.existsSync(GOC)) { console.error("Chua co kiem-ke-goc.json - chay khong tham so truoc."); process.exit(2); }
  const goc = JSON.parse(fs.readFileSync(GOC, "utf8"));
  const nowAll = (k) => new Set(Object.values(result.modules).flatMap((m) => m[k]));
  let mat = 0;
  const lines = [];
  for (const k of ["api", "buttons", "tabs", "modals", "flags"]) {
    const cur = nowAll(k);
    for (const [mk, m] of Object.entries(goc.modules)) {
      const curMod = new Set(result.modules[mk]?.[k] ?? []);
      for (const v of m[k]) {
        // API / nut con o module khac van tinh la con (giao dien moi co the doi cho)
        if (!curMod.has(v) && !(k !== "flags" && cur.has(v))) { lines.push(`[${mk}] thiếu ${k}: ${v}`); mat++; }
      }
    }
  }
  console.log(lines.join("\n") || "Đủ 100%: không mất API / nút / tab / popup / cờ chức năng nào so với bản gốc.");
  console.log(`\nTổng mục mất: ${mat}`);
  process.exit(mat ? 1 : 0);
}

// ---------- ghi file ----------
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(GOC, JSON.stringify(result, null, 2));

const md = [];
md.push("# Phụ lục — kiểm kê máy (tự sinh, không sửa tay)");
md.push("");
md.push(`Sinh bởi \`node frontend/scripts/kiem-ke-chuc-nang.mjs\` lúc ${result.taoLuc}. Tổng: ${result.tong.api} lệnh gọi API · ${result.tong.buttons} nút · ${result.tong.tabs} tab/lựa chọn · ${result.tong.modals} popup có tiêu đề.`);
md.push("");
md.push("Sau khi chuyển giao diện chạy `node frontend/scripts/kiem-ke-chuc-nang.mjs --so-sanh` → phải ra \"Đủ 100%\".");
md.push("");
for (const [k, m] of Object.entries(result.modules)) {
  md.push(`## ${m.label} \`${k}\``);
  md.push("");
  md.push(`- **File (${m.files.length})**: ${m.files.map((f) => "`" + f + "`").join(", ")}`);
  md.push(`- **Cờ chức năng**: ${m.flags.join(" · ") || "—"}`);
  if (m.perms.length) md.push(`- **Kiểm quyền trong mã**: ${m.perms.join(", ")}`);
  md.push(`- **Tab / lựa chọn (${m.tabs.length})**: ${m.tabs.join(" · ") || "—"}`);
  md.push(`- **Popup (${m.modals.length})**: ${m.modals.join(" · ") || "—"}`);
  md.push(`- **Nút (${m.buttons.length})**: ${m.buttons.join(" · ") || "—"}`);
  md.push(`- **API (${m.api.length})**:`);
  for (const a of m.api) md.push(`  - \`${a}\``);
  md.push("");
}
if (result.fileChuaGan.length) {
  md.push("## File giao diện chưa gắn vào module nào (kiểm tay: còn dùng hay mã chết)");
  md.push("");
  for (const f of result.fileChuaGan) md.push(`- \`${f}\``);
}
fs.writeFileSync(path.join(OUT_DIR, "PHU_LUC_KIEM_KE.md"), md.join("\n") + "\n");
console.log(JSON.stringify({ ...result.tong, modules: Object.keys(result.modules).length, fileChuaGan: result.fileChuaGan.length }));
