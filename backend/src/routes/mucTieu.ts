// Cong tra so cho App Muc tieu (2026-12-06, mau "LUOT 3" cua tro ly Giam doc) - chi doc, khoa rieng "App Muc tieu", chi so dem (lib/mucTieu.ts).
//   GET  /api/partner/muc-tieu/bao-hanh?tu=YYYY-MM-DD&den=YYYY-MM-DD[&dinh_dang=day_du] - kpi / hen_120 / ktv_chu_dong / hai_long / ton / plp / svip_nskx (v1.803, tung dong theo ngay), cong so cac ngay trong [tu, den].
//        Mac dinh mau App Muc tieu (v1.733: ma nganh loc_tong..., vung B2B-MB/KHAC, h24_*, chu_dong, tinh_luc ISO).
//        Bo trong: tu = ngay 1 thang cua hom qua, den = hom qua. Header X-API-Key = secret MUC_TIEU_API_KEY.
//   POST /api/partner/muc-tieu/chot-lai?thang=YYYY-MM                 - Admin (dang nhap) tinh lai 1 thang (lan dau / sau khi sua du lieu).
// Mount o index.ts TRUOC router /api/partner (middleware khoa doi tac cua router do khong chay cho duong nay).
// Khoa: "dat-khoa dvbh MUC_TIEU_API_KEY" (kho etx87-khoa, ban goc dvbh__MUC_TIEU_API_KEY) - KHONG ghi gia tri vao code / tai lieu.
// Thay cong /api/muc-tieu/kpi cua v1.731 (chua ai dung - chu he thong chon go).
import { Hono } from "hono";
import type { Env } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";
import { nowVN } from "../lib/vnTime";
import { chotMucTieuThang, chotThangThieu, dinhDangMucTieuBaoHanh, docMucTieuBaoHanh, NGAY_HOP_LE } from "../lib/mucTieu";

const mucTieu = new Hono<{ Bindings: Env }>();
const CACHE_GIAY = 300;
const TOI_DA_NGAY = 366;

async function khoaDung(guiLen: string, dung: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(guiLen)), crypto.subtle.digest("SHA-256", enc.encode(dung))]);
  return crypto.subtle.timingSafeEqual(a, b);
}
const homQua = () => new Date(Date.parse(`${nowVN().slice(0, 10)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

mucTieu.post("/chot-lai", verifySessionMiddleware, loadUser, async (c) => {
  if (c.get("user")?.vai_tro !== "Admin") return c.json({ error: "FORBIDDEN_ROLE" }, 403);
  const thang = c.req.query("thang") ?? homQua().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(thang)) return c.json({ error: "INVALID_THANG" }, 400);
  return c.json({ thang, ...(await chotMucTieuThang(c.env.DB, thang)) });
});

mucTieu.get("/bao-hanh", async (c) => {
  if (!c.env.MUC_TIEU_API_KEY) return c.json({ error: "CHUA_CAU_HINH" }, 503);
  // Bo khoang trang / CR o 2 dau ca khoa gui len lan secret (2026-12-06: secret dat tu Windows dinh CR cuoi -> khoa dung van bi 401).
  const khoa = (c.req.header("X-API-Key") ?? "").trim();
  if (!khoa || !(await khoaDung(khoa, c.env.MUC_TIEU_API_KEY.trim()))) return c.json({ error: "INVALID_API_KEY" }, 401);
  const den = c.req.query("den") || homQua();
  const tu = c.req.query("tu") || `${den.slice(0, 7)}-01`;
  if (!NGAY_HOP_LE(tu) || !NGAY_HOP_LE(den)) return c.json({ error: "INVALID_NGAY", message: "tu / den dang YYYY-MM-DD" }, 400);
  if (tu > den) return c.json({ error: "TU_SAU_DEN" }, 400);
  if ((Date.parse(`${den}T00:00:00Z`) - Date.parse(`${tu}T00:00:00Z`)) / 86_400_000 >= TOI_DA_NGAY) return c.json({ error: "KHOANG_QUA_DAI", max_ngay: TOI_DA_NGAY }, 400);
  // v1.733: MAC DINH tra dung mau JSON App Muc tieu (trang yeu-cau-cong-so-cho-muc-tieu: "xong cong la so tu chay, khong can sua them");
  // dinh_dang=day_du -> mau chi tiet v1.732 (ten nganh / vung tieng Viet, d24_*, ktv_chu_dong). dinh_dang=muc_tieu = mac dinh (giu tuong thich).
  const dinhDang = c.req.query("dinh_dang") ?? "muc_tieu";
  if (dinhDang !== "muc_tieu" && dinhDang !== "day_du") return c.json({ error: "INVALID_DINH_DANG", message: "dinh_dang = muc_tieu (mac dinh) | day_du" }, 400);
  const mauMucTieu = dinhDang === "muc_tieu";
  // Dem 5 phut theo (tu, den) - so chi doi 1 lan / dem; giam doc D1 khi ben ngoai goi lap.
  // v9 (v1.803): them khoi "svip_nskx". v6 (v1.781): them khoi "ton". v5 (2026-12-11): "plp" tu null -> so thuc (PH) + sua lai cach gom "hai_long" - doi version de khong tra nham cache cu.
  const cacheKey = new Request(`https://internal-cache.dvbh/muc-tieu-bao-hanh/v9/${dinhDang}/${tu}/${den}`);
  const daCo = await caches.default.match(cacheKey);
  if (daCo) return new Response(daCo.body, daCo);
  await chotThangThieu(c.env.DB, tu, den);
  const so = await docMucTieuBaoHanh(c.env.DB, tu, den, mauMucTieu);
  const res = new Response(JSON.stringify(mauMucTieu ? dinhDangMucTieuBaoHanh(so) : so), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `max-age=${CACHE_GIAY}` },
  });
  c.executionCtx.waitUntil(caches.default.put(cacheKey, res.clone()));
  return res;
});

export default mucTieu;
