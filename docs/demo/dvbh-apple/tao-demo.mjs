// Ghép demo khung giao diện Apple cho DVBH từ demo gốc EO Mua hàng (bản chủ hệ thống đã duyệt, skill giao-dien-apple).
// Giữ nguyên CSS + bộ máy (bảng Excel, dải mốc, thanh đáy, tấm trượt, điện thoại); đổi tông vàng → xanh Apple sáng
// (chốt 04/12/2026) và thay dữ liệu + màn bằng noi-dung-dvbh.js (dữ liệu giả).
//
//   node docs/demo/dvbh-apple/tao-demo.mjs   → docs/demo/dvbh-apple/dvbh-khung-apple.html
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(DIR, "../../..");
const GOC = process.env.DEMO_GOC || path.join(os.homedir(), ".claude/skills/giao-dien-apple/references/mau-full-eo-mua-hang.html");
const L = fs.readFileSync(GOC, "utf8").split(/\r?\n/);
const lines = (a, b) => L.slice(a - 1, b).join("\n"); // 1-indexed, inclusive

function rep(s, from, to, all = false) {
  if (!s.includes(from)) throw new Error("Không tìm thấy để thay: " + from.slice(0, 90));
  return all ? s.split(from).join(to) : s.replace(from, to);
}
function expectLine(n, re) {
  if (!re.test(L[n - 1])) throw new Error(`Dòng ${n} của demo gốc đã đổi (mong ${re}), sửa lại số dòng trong tao-demo.mjs`);
}
// mốc dòng của demo gốc (kiểm để biết khi demo gốc đổi)
expectLine(444, /^<script>$/);
expectLine(448, /^let SEED=7;/);
expectLine(457, /^const addD=/);
expectLine(543, /^const IC=\{/);
expectLine(557, /^const svg=/);
expectLine(580, /^const S=\{/);
expectLine(593, /^const isMob=/);
expectLine(599, /^function T\(/);
expectLine(664, /^function strip\(/);
expectLine(672, /^const kpi=/);
expectLine(917, /^const fld=/);
expectLine(925, /^\s+if\(ok\)\$\('#rsok'\)/);
expectLine(979, /^function tool\(/);
expectLine(993, /^function colChart\(/);
expectLine(996, /^function showRs\(/);
expectLine(1043, /^function scrDef\(/);
expectLine(1076, /^function updDock\(/);
expectLine(1083, /^\s+DOCK=spec;/);
expectLine(1094, /\$\('#alist'\)\.querySelectorAll/);
expectLine(1096, /sự kiện/);
expectLine(1134, /^function toast\(/);
expectLine(1135, /^parse\(\);/);

// ---------- 1. head + CSS + khung HTML ----------
let head = lines(1, 443);
const logo = "data:image/png;base64," + fs.readFileSync(path.join(REPO, "frontend/public/icon-192.png")).toString("base64");
head = head.replace(/<title>[^<]*<\/title>/, "<title>Demo khung giao diện Apple · DVBH (dữ liệu giả)</title>");
head = head.replace(/(<img class="logo" src=")data:image\/png;base64,[^"]+(" alt=")[^"]*"/, `$1${logo}$2DVBH 3T"`);
head = rep(head, '<b id="mtitle">EO Mua hàng</b>', '<b id="mtitle">DVBH</b>');
head = rep(head, '<span class="av">NL</span>', '<span class="av">TH</span>');
// màu thương hiệu: vàng → xanh Apple sáng (cột 1 #4aa0f6 → #2275d6; nút chính #0071e3 chữ trắng)
const CSS = [
  ["--brand:#F5B400;--brand-h:#E5A500;--brand-dk:#8A5A00;--brand-soft:#FFF3C4;--brand-ink:#1F2430;--brand-ring:rgba(245,180,0,.45);",
   "--brand:#0071e3;--brand-h:#0077ed;--brand-dk:#0062c4;--brand-soft:#e8f1fc;--brand-ink:#fff;--brand-ring:rgba(0,113,227,.3);"],
  ["background:linear-gradient(180deg,#FFD43B 0%,#FBC72A 55%,#F5B400 100%);border-right:1px solid rgba(120,100,20,.18)",
   "background:linear-gradient(180deg,#4aa0f6 0%,#3a8eea 55%,#2275d6 100%);border-right:1px solid rgba(10,60,140,.25)"],
  ["box-shadow:0 3px 10px rgba(120,90,0,.28)", "box-shadow:0 3px 10px rgba(10,50,120,.3)"],
  ["border-radius:12px;color:#1F2430;text-decoration:none", "border-radius:12px;color:#fff;text-decoration:none"],
  [".nav a svg{width:20px;height:20px;stroke:#1F2430;", ".nav a svg{width:20px;height:20px;stroke:#fff;"],
  [".nav a:hover{background:rgba(255,255,255,.35)}", ".nav a:hover{background:rgba(255,255,255,.18)}"],
  [".nav a.on{background:#fff;color:#1F2430;font-weight:700;box-shadow:0 1px 4px rgba(60,50,0,.16)}",
   ".nav a.on{background:#fff;color:#1a6fd0;font-weight:700;box-shadow:0 1px 4px rgba(0,30,80,.22)}.nav a.on svg{stroke:#1a6fd0}"],
  ["box-shadow:0 0 0 2px #FBC72A", "box-shadow:0 0 0 2px #3a8eea", true],
  ["background:linear-gradient(160deg,#ffd75e,#f5b800);color:#6b4b00", "background:linear-gradient(160deg,#ffffff,#dbe9fb);color:#0062c4"],
  ["stroke:#86732A", "stroke:#0071e3"],
  [".side button.it.on{background:var(--brand-soft);color:#1F2430;", ".side button.it.on{background:var(--brand-soft);color:var(--ocean-700);"],
  [".side button.it.on svg{stroke:#1F2430}", ".side button.it.on svg{stroke:var(--ocean-700)}"],
  ["background:#fff;color:#1F2430;border-radius:99px;padding:0 8px", "background:#fff;color:var(--ocean-700);border-radius:99px;padding:0 8px"],
  [".tabs button.on{color:var(--brand-ink);", ".tabs button.on{color:var(--brand);"],
  ["0 3px 10px rgba(214,150,0,.38)", "0 3px 10px rgba(0,113,227,.28)"],
  [".tbl tbody tr.sel td{background:#FFF8DC}", ".tbl tbody tr.sel td{background:#eef5fd}"],
  [".stepp.blue{background:var(--ink);color:#FFD43B}", ".stepp.blue{background:var(--ink);color:#7cc0ff}"],
  ["background:linear-gradient(160deg,#FFF3B8,#FFE27A)", "background:linear-gradient(160deg,#eef5fd,#d6e8fc)"],
  ["background:linear-gradient(160deg,#FFD43B,#F5B400);box-shadow:0 3px 8px rgba(200,160,0,.35)",
   "background:linear-gradient(160deg,#4aa0f6,#2275d6);box-shadow:0 3px 8px rgba(0,90,200,.3)"],
  [".mgrid svg{width:25px;height:25px;stroke:#1F2430;", ".mgrid a.on svg{stroke:#fff}.mgrid svg{width:25px;height:25px;stroke:#0062c4;"],
  ["background:linear-gradient(90deg,#FFD43B,#F5B400);color:#1F2430}", "background:linear-gradient(90deg,#4aa0f6,#2275d6);color:#fff}"],
  ["box-shadow:0 1px 4px rgba(120,90,0,.25)", "box-shadow:0 1px 4px rgba(10,50,120,.3)"],
  ["background:rgba(255,255,255,.55);display:grid;place-items:center;color:#1F2430", "background:rgba(255,255,255,.22);display:grid;place-items:center;color:#fff"],
  [".side button.it.on{background:var(--brand);color:#1F2430}", ".side button.it.on{background:var(--brand);color:#fff}"],
  ["background:rgba(255,255,255,.7);color:#1F2430;box-shadow:none", "background:rgba(255,255,255,.25);color:#fff;box-shadow:none"],
];
for (const [a, b, all] of CSS) head = rep(head, a, b, all);
// Luật chốt sau demo EO (03–04/12/2026): thẻ số gọn; công cụ bảng chính lên thanh trên (máy tính); chip lọc ở lại trên bảng.
const EXTRA_CSS = `
/* === DVBH: luật 03–04/12/2026 === */
.kpi{padding:9px 14px}.kpi b{font-size:21px;margin-top:1px}.g4:has(>.kpi){gap:10px}
.top .tbar.tren{margin:0 0 10px;flex-wrap:nowrap;gap:8px;min-width:0;flex:0 1 auto}
.top .tbar.tren .sec{font-size:12.5px;white-space:nowrap;color:var(--ink5)}
.top .tbar.tren .cnt{white-space:nowrap}
.top .tbar.tren .sp{display:none}.top .tbar.tren{flex:0 0 auto}
.top:has(>.tbar.tren){gap:10px}.top:has(>.tbar.tren) .srch input{width:170px}
.top:has(>.tbar.tren) [data-tool="giaithich"]{font-size:0;padding-left:10px;padding-right:10px}.top:has(>.tbar.tren) [data-tool="giaithich"]::before{content:"?";font-size:13px}
.top .tbar.tren .sec{max-width:170px;overflow:hidden;text-overflow:ellipsis}
.chiprow{display:flex;gap:6px;flex-wrap:wrap;margin:12px 2px 8px}.chiprow:empty{display:none}
.tb2{display:flex;align-items:center;padding:7px 22px;background:rgba(251,251,253,.8);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-bottom:1px solid rgba(0,0,0,.07);position:relative;z-index:4}
.tb2 .tbar.tren{margin:0;flex:1}.tb2 .tbar.tren .sp{display:block}
.top .ttl{min-width:145px}
@media (min-width:980px){.dock .dinfo{min-width:0;flex:0 1 auto;overflow:hidden}.dock .drow{flex-wrap:nowrap;min-width:0}.dock .drow>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dock .msg{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dock>.btn.pri{flex:none}.dock .drow>.stepp{flex:none;overflow:visible}.dock .dinfo{min-width:200px}}
@media (min-width:980px) and (max-width:1279px){.dact [data-more="1"],.dact [data-more="2"]{display:none}}
`;
head = rep(head, "</style>", EXTRA_CSS + "</style>");
const conVang = head.match(/#(FFD43B|FBC72A|F5B400|E5A500|8A5A00|FFF3C4|1F2430|86732A)\b/gi);
if (conVang) console.warn("Còn màu vàng / mực trong CSS:", [...new Set(conVang)].join(" "));

// ---------- 2. bộ máy JS từ demo gốc ----------
const helpers = lines(448, 457);
const icons = lines(543, 557);
let state = lines(580, 593);
state = rep(state, "S.scr==='po-detail'&&innerWidth<1600", "S.scr==='ca'&&innerWidth<1600");
state = rep(state, "else go('po-ton')}", "else go('ton')}");
const table = lines(599, 667) + "\n" + lines(672, 672);
const forms = lines(917, 925);
// boluu + cot trong TOOL gốc
const iBoluu = L.findIndex((l) => l.startsWith(" boluu:"));
const iDuyet = L.findIndex((l) => l.startsWith(" duyet:"));
if (iBoluu < 0 || iDuyet < iBoluu) throw new Error("Không tìm thấy TOOL boluu / cot trong demo gốc");
let toolGoc = L.slice(iBoluu, iDuyet).join("\n").replace(/,\s*$/, "");
toolGoc = rep(toolGoc, "['Dòng của tôi quá ngày DK','Chờ hàng Kho HN','NCC Hoàng Gia']", "['Ca tồn HN 1 chưa GT','VIP/SVIP của tôi','Karofi > 5 ngày']");
const tools = `const TOOL={...TOOL_DVBH,\n${toolGoc}};\n` + lines(979, 979) + "\n" + lines(993, 996);
let render = lines(1043, 1075);
render = rep(render, "function scrDef(){return SCR[S.scr.split(':')[0]]||SCR.tq}", "function scrDef(){return scrDefDvbh()}");
render = rep(render, 'alt="EO Mua hàng 3T" title="EO Mua hàng 3T"', 'alt="DVBH 3T" title="DVBH 3T"');
render = rep(render, '<span class="av">NL</span>', '<span class="av">${MEI}</span>');
render = rep(render, "S.scr==='po-detail'?'':S.scr", "S.scr==='ca'?'':S.scr");
render = rep(render, "(root==='po'?`<button class=\"btn pri sm new\" data-go=\"eo-new\">+ Tạo EO</button>`:'')", "''");
render = rep(render, "if(S.scr==='po-detail'){const p=PO[S.id-1];title=p.po||p.eo;sub=p.td}", "if(S.scr==='ca'){const c=caOf();title='Ca '+c.ma+' · '+c.kh;sub=c.hang+' '+c.model+' · '+c.lyc}");
render = rep(render, "if(S.scr.startsWith('viec:'))title='Việc của tôi · '+labelOf(S.scr);", "if(S.scr.includes(':')&&labelOf(S.scr))sub=labelOf(S.scr);");
render = rep(render, "const pi=S.scr==='po-detail'?PO.indexOf(PO[S.id-1]):-1;", "const pi=S.scr==='ca'?S.id-1:-1;");
render = rep(render, '<button class="icb" data-po="${pi}" title="PO trước">‹</button><button class="icb" data-po="${pi+2}" title="PO sau">›</button>', '<button class="icb" data-ca="${pi}" title="Ca trước">‹</button><button class="icb" data-ca="${pi+2}" title="Ca sau">›</button>');
render = rep(render, "S.scr==='po-detail'&&!S.jr", "S.scr==='ca'&&!S.jr");
render = rep(render, 'placeholder="Mã PO / mã LK / NCC…"', 'placeholder="ID ca / serial / SĐT / KTV…"');
render = rep(render, "Object.keys(TD).forEach(drawT);", "document.querySelectorAll('.tb2').forEach(x=>x.remove());Object.keys(TD).forEach(drawT);lenTren();");
const dock = "function updDock(){const sc=scrDef();let spec=sc.dock?sc.dock():null;\n  const bt=Object.keys(TD).find(id=>TD[id].o.bulk&&TS[id].sel.size);if(bt)spec=BULK(bt);\n" + lines(1083, 1094);
let events = lines(1096, 1134);
events = rep(events, "if(x=q('[data-po]')){const i=+x.dataset.po;if(i>=1&&i<=PO.length)go('po-detail',i,S.tab);return}", "if(x=q('[data-ca]')){const i=+x.dataset.ca;if(i>=1&&i<=CA.length)go('ca',i,S.tab);return}");
const init = lines(1135, 1135);

const noiDung = fs.readFileSync(path.join(DIR, "noi-dung-dvbh.js"), "utf8");
const html = [
  head,
  "<script>",
  "/* Demo khung Apple DVBH — sinh tự động bởi docs/demo/dvbh-apple/tao-demo.mjs, KHÔNG sửa tay. Dữ liệu giả. */",
  helpers, icons, state, noiDung, table, forms, tools, render, dock, events, init,
  "</script>", "</body>", "</html>", "",
].join("\n");
const out = path.join(DIR, "dvbh-khung-apple.html");
fs.writeFileSync(out, html);
console.log("Đã ghi", path.relative(REPO, out), Math.round(html.length / 1024) + " KB");
