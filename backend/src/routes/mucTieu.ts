// API so lieu bao cao cho he thong Giam doc / app Muc tieu (2026-12-05) - chi doc, khoa rieng, chi so lieu theo khu vuc (lib/kpiNgay.ts).
//   GET  /api/muc-tieu/kpi?thang=YYYY-MM[&theo_ngay=0] - luy ke thang + tung ngay (theo_ngay=0: bo so tung ngay), theo khu vuc x nhom ca, kem ton chot 08:00 gan nhat va dinh nghia.
//                                            Bo thang = thang cua hom qua (gio VN). Header X-API-Key = secret MUC_TIEU_API_KEY.
//   GET  /api/muc-tieu/thang               - cac thang da chot.
//   POST /api/muc-tieu/chot-lai?thang=     - Admin (dang nhap) bam tinh lai 1 thang (vd lan dau / sau khi sua du lieu).
// Khoa tao bang "dat-khoa dvbh MUC_TIEU_API_KEY" (kho etx87-khoa) - KHONG ghi gia tri vao code / tai lieu.
import { Hono } from "hono";
import type { Env } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";
import { nowVN } from "../lib/vnTime";
import { chotKpiThang, docKpiThangApi } from "../lib/kpiNgay";

const mucTieu = new Hono<{ Bindings: Env }>();
const THANG_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const CACHE_GIAY = 300;

async function khoaDung(guiLen: string, dung: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(guiLen)), crypto.subtle.digest("SHA-256", enc.encode(dung))]);
  return crypto.subtle.timingSafeEqual(a, b);
}

const thangHomQua = () => new Date(Date.parse(`${nowVN().slice(0, 10)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 7);

mucTieu.post("/chot-lai", verifySessionMiddleware, loadUser, async (c) => {
  if (c.get("user")?.vai_tro !== "Admin") return c.json({ error: "FORBIDDEN_ROLE" }, 403);
  const thang = c.req.query("thang") ?? thangHomQua();
  if (!THANG_RE.test(thang)) return c.json({ error: "INVALID_THANG" }, 400);
  return c.json({ thang, ...(await chotKpiThang(c.env.DB, thang)) });
});

// Tu day tro xuong: khoa API (khong can dang nhap).
mucTieu.use("/kpi", async (c, next) => {
  if (!c.env.MUC_TIEU_API_KEY) return c.json({ error: "CHUA_CAU_HINH" }, 503);
  const khoa = c.req.header("X-API-Key") ?? "";
  if (!khoa || !(await khoaDung(khoa, c.env.MUC_TIEU_API_KEY))) return c.json({ error: "INVALID_API_KEY" }, 401);
  await next();
});
mucTieu.use("/thang", async (c, next) => {
  if (!c.env.MUC_TIEU_API_KEY) return c.json({ error: "CHUA_CAU_HINH" }, 503);
  const khoa = c.req.header("X-API-Key") ?? "";
  if (!khoa || !(await khoaDung(khoa, c.env.MUC_TIEU_API_KEY))) return c.json({ error: "INVALID_API_KEY" }, 401);
  await next();
});

mucTieu.get("/kpi", async (c) => {
  const thang = c.req.query("thang") || thangHomQua();
  if (!THANG_RE.test(thang)) return c.json({ error: "INVALID_THANG", message: "thang phai co dang YYYY-MM" }, 400);
  // Cache 5 phut theo thang (so chi doi 1 lan / dem) - tranh he ben ngoai goi lien doc lai D1.
  const coTheoNgay = c.req.query("theo_ngay") !== "0";
  const cacheKey = new Request(`https://internal-cache.dvbh/muc-tieu-kpi/${thang}/${coTheoNgay ? 1 : 0}`);
  const cache = caches.default;
  const daCo = await cache.match(cacheKey);
  if (daCo) return new Response(daCo.body, daCo);
  const data = await docKpiThangApi(c.env.DB, thang, coTheoNgay);
  const res = new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `max-age=${CACHE_GIAY}` } });
  c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
});

mucTieu.get("/thang", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT thang, chot_luc, den_ngay FROM kpi_chot_thang ORDER BY thang DESC").all();
  return c.json({ rows: results });
});

export default mucTieu;
