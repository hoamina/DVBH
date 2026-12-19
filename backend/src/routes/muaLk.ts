// Cong chi doc cho app "Mua doanh thu DVBH" (muadoanhthudvbh, 2026-12-14, PARTNER_API_GUIDE.md muc 17) - app do tinh tien linh kien
// KTV / CTV / Tram phai mua theo doanh thu DVBH (55,5% x DT linh kien ca hoan thanh 26->25, tru B2B / vung khong can mua / co hoa don).
//   GET /api/partner/mua-lk/ca?tu=YYYY-MM-DD&den=YYYY-MM-DD&page=1&pageSize=5000   header X-API-Key = secret MUA_LK_API_KEY
//   -> { total, page, pageSize, tu, den, rows: [{ id, ktv, ktv_hien_thi, khu_vuc, tinh, quan_huyen, thoi_gian_tiep_nhan, thoi_gian_hoan_thanh,
//        dt_san_pham, dt_linh_kien, dt_dich_vu, mo_ta_loi, nhom_yeu_cau, loai_yeu_cau, nhom_ca, xuat_hoa_don }] }
// - mo_ta_loi / nhom_yeu_cau / loai_yeu_cau (them 2026-12-14 theo chu he thong): cot goc case_dvbh nhu /api/partner/cases, chuoi rong -> null.
// - Ca co thoi_gian_hoan_thanh (gio VN, nhu luu trong case_dvbh) trong [tu 00:00, den 23:59:59]; bo ca huy (huy_bo_at) va ca luu tru
//   (archived_at - ca hoan thanh qua 3 thang, cron ngay 1) giong Bao cao doanh thu (revenueCompute.ts). Khoang toi da 31 ngay, sap theo id.
// - CHI ca Viet Nam (quoc_gia = 'VN', chu he thong 2026-12-14: "bo qua nguon PHI") - ca PH doanh thu tinh bang peso, KTV PH khong mua LK theo
//   luat nay. Vi vay nhom_ca khong bao gio ra "Nước khác".
// - dt_* = case_dvbh.dt_* (da gom so sua cua module "Sua DT · HĐ · BH" - routes/suaDoanhThu.ts ghi thang vao dt_*).
// - nhom_ca = nhomCaExpr (lib/phanLoaiCa.ts, noi dinh nghia duy nhat): B2B | ĐMX | KRF | Nước khác.
// - xuat_hoa_don = danh gia tay cua GS (case_hd_bh.xuat_hoa_don) neu co, khong thi 1 khi ca co don_hoa_don_lk chua huy (HĐ xuat cho
//   Tram da bi loai tu luc ghi - lib/hoaDonLk.ts), con lai 0.
// - thoi_gian_tiep_nhan = cot thoi_gian_cskh_tiep_nhan (CSKH tiep nhan ca).
// - ktv = cot goc ky_thuat_vien "(ma) Ten" (cot "Kỹ thuật viên" CRM, khop file Excel BC mua LK); ktv_hien_thi = "KTV hien thi" (KTV cap 2
//   [ma tram], lib/ktvHienThi.ts) chi de tham khao.
// Mount o index.ts TRUOC router /api/partner (giong muc-tieu): middleware khoa doi tac cua router do khong chay cho duong nay.
// Khoa: "dat-khoa dvbh MUA_LK_API_KEY" (kho etx87-khoa, ban goc dvbh__MUA_LK_API_KEY) - KHONG ghi gia tri vao code / tai lieu.
// Doc song (khong cache): app mua LK chi goi vai lan / ky, so phai moi nhat sau khi GS sua DT / HĐ.
import { Hono } from "hono";
import type { Env } from "../types";
import { nhomCaExpr } from "../lib/phanLoaiCa";
import { ktvHienThiSql } from "../lib/ktvHienThi";
import { nowVN } from "../lib/vnTime";
import { bumpVersions } from "../lib/dataVersions";
import { SELECT_CA_GOC, soTien, stmtSuaDt, stmtLog, type CaGoc } from "./suaDoanhThu";

const muaLk = new Hono<{ Bindings: Env }>();
const TOI_DA_NGAY = 31;
const TOI_DA_PAGE_SIZE = 5000;
const NGAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ngayHopLe = (s: string) => NGAY_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

async function khoaDung(guiLen: string, dung: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(guiLen)), crypto.subtle.digest("SHA-256", enc.encode(dung))]);
  return crypto.subtle.timingSafeEqual(a, b);
}

// Kiem khoa X-API-Key (trim 2 dau - secret dat tu Windows hay dinh CR cuoi, xem mucTieu.ts). Tra Response khi sai, null khi dung.
async function kiemKhoa(c: { env: Env; req: { header: (k: string) => string | undefined }; json: (b: unknown, s: 401 | 503) => Response }) {
  if (!c.env.MUA_LK_API_KEY) return c.json({ error: "CHUA_CAU_HINH" }, 503);
  const khoa = (c.req.header("X-API-Key") ?? "").trim();
  if (!khoa) return c.json({ error: "MISSING_API_KEY" }, 401);
  if (!(await khoaDung(khoa, c.env.MUA_LK_API_KEY.trim()))) return c.json({ error: "INVALID_API_KEY" }, 401);
  return null;
}

muaLk.get("/ca", async (c) => {
  const sai = await kiemKhoa(c);
  if (sai) return sai;

  const tu = c.req.query("tu") ?? "";
  const den = c.req.query("den") ?? "";
  if (!ngayHopLe(tu) || !ngayHopLe(den)) return c.json({ error: "INVALID_NGAY", message: "tu / den dang YYYY-MM-DD" }, 400);
  if (tu > den) return c.json({ error: "TU_SAU_DEN" }, 400);
  if ((Date.parse(`${den}T00:00:00Z`) - Date.parse(`${tu}T00:00:00Z`)) / 86_400_000 >= TOI_DA_NGAY) {
    return c.json({ error: "KHOANG_QUA_DAI", max_ngay: TOI_DA_NGAY }, 400);
  }
  const page = Math.max(1, Math.floor(Number(c.req.query("page") ?? 1)) || 1);
  const pageSize = Math.min(TOI_DA_PAGE_SIZE, Math.max(1, Math.floor(Number(c.req.query("pageSize") ?? TOI_DA_PAGE_SIZE)) || TOI_DA_PAGE_SIZE));
  const denCuoi = `${den} 23:59:59`;

  const dieuKien = `c.thoi_gian_hoan_thanh IS NOT NULL AND c.thoi_gian_hoan_thanh >= ? AND c.thoi_gian_hoan_thanh <= ?
     AND c.huy_bo_at IS NULL AND c.archived_at IS NULL AND c.quoc_gia = 'VN'`;
  const [dem, ds] = await c.env.DB.batch([
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM case_dvbh c WHERE ${dieuKien}`).bind(tu, denCuoi),
    c.env.DB.prepare(
      `SELECT c.id, c.ky_thuat_vien AS ktv, ${ktvHienThiSql("c.")} AS ktv_hien_thi, c.khu_vuc, c.tinh, c.quan_huyen,
              c.thoi_gian_cskh_tiep_nhan AS thoi_gian_tiep_nhan, c.thoi_gian_hoan_thanh, c.dt_san_pham, c.dt_linh_kien, c.dt_dich_vu,
              NULLIF(TRIM(c.mo_ta_loi), '') AS mo_ta_loi, NULLIF(TRIM(c.nhom_yeu_cau), '') AS nhom_yeu_cau,
              NULLIF(TRIM(c.loai_yeu_cau), '') AS loai_yeu_cau,
              ${nhomCaExpr("c.")} AS nhom_ca,
              COALESCE(h.xuat_hoa_don,
                       CASE WHEN EXISTS (SELECT 1 FROM don_hoa_don_lk d WHERE d.case_id = c.id AND d.da_huy = 0) THEN 1 END,
                       0) AS xuat_hoa_don
       FROM case_dvbh c LEFT JOIN case_hd_bh h ON h.case_id = c.id
       WHERE ${dieuKien}
       ORDER BY c.id LIMIT ? OFFSET ?`,
    ).bind(tu, denCuoi, pageSize, (page - 1) * pageSize),
  ]);
  const total = Number((dem.results[0] as { n: number } | undefined)?.n ?? 0);
  return c.json({ total, page, pageSize, tu, den, rows: ds.results });
});

// ---------- Nhan DS sua doanh thu tu app Mua LK (2026-12-19, chu he thong: "lam API day DS sua doanh thu sang DVBH", chon GHI THANG) ----------
//   POST /api/partner/mua-lk/sua-dt   header X-API-Key (cung khoa MUA_LK_API_KEY)
//   body { rows: [{ id, dt_san_pham, dt_linh_kien, dt_dich_vu, goc_san_pham?, goc_linh_kien?, goc_dich_vu?, ly_do?, nguoi? }] }  (toi da 2000)
//   -> { da_ghi: [id], khong_doi: [id], khong_tim_thay: [id], lech_goc: [{id, hien_tai}], loi: [{id, loi}] }
// - Ghi THANG vao case_dvbh.dt_* giong import Excel cua module "Sua DT · HĐ · BH": ban CRM goc giu o case_dt_sua (lan sua dau), khoa ca 3 cot
//   truoc import CRM (mask 7), nhat ky case_sua_log nguon "mua-lk", nguoi = "mua-lk:<email nguoi sua ben app Mua LK>". Khoi phuc theo CRM nhu thuong.
// - goc_* = so DVBH app Mua LK thay luc sua. Co goc_* ma DT hien tai tren DVBH khac (co nguoi vua sua ben DVBH) -> KHONG ghi de, tra lech_goc.
// - Khong kiem khu vuc (doi tac duoc tin bang khoa). Bump "doanh_thu" de Bao cao doanh thu tinh lai.
const SUA_TOI_DA = 2000;
muaLk.post("/sua-dt", async (c) => {
  const sai = await kiemKhoa(c);
  if (sai) return sai;
  const body = await c.req.json<{ rows?: Record<string, unknown>[] }>().catch(() => null);
  if (!body || !Array.isArray(body.rows) || !body.rows.length) return c.json({ error: "INVALID_BODY" }, 400);
  if (body.rows.length > SUA_TOI_DA) return c.json({ error: "TOO_MANY_ROWS", max: SUA_TOI_DA }, 400);

  const kq = { da_ghi: [] as string[], khong_doi: [] as string[], khong_tim_thay: [] as string[],
    lech_goc: [] as { id: string; hien_tai: (number | null)[] }[], loi: [] as { id: string; loi: string }[] };
  const theoId = new Map<string, Record<string, unknown>>();
  for (const raw of body.rows) {
    const id = String(raw?.id ?? "").replace(/\s+/g, "").toUpperCase();
    if (id) theoId.set(id, raw);
  }
  const ids = [...theoId.keys()];
  const db = c.env.DB;
  const caMap = new Map<string, CaGoc>();
  for (let i = 0; i < ids.length; i += 500) {
    const rs = await db.prepare(`${SELECT_CA_GOC} WHERE c.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids.slice(i, i + 500))).all<CaGoc>();
    for (const x of rs.results) caMap.set(x.id, x);
  }
  const luc = nowVN();
  const stmts: D1PreparedStatement[] = [];
  const COT = ["dt_san_pham", "dt_linh_kien", "dt_dich_vu"] as const;
  const GOC = ["goc_san_pham", "goc_linh_kien", "goc_dich_vu"] as const;
  for (const [id, raw] of theoId) {
    const ca = caMap.get(id);
    if (!ca) { kq.khong_tim_thay.push(id); continue; }
    const moi = COT.map((k) => soTien(raw[k] ?? 0));
    const goc = GOC.map((k) => (raw[k] === undefined || raw[k] === null ? undefined : soTien(raw[k])));
    if (moi.includes("loi") || moi.includes(null) || goc.includes("loi")) { kq.loi.push({ id, loi: "DT phai la so >= 0" }); continue; }
    const cu: [number | null, number | null, number | null] = [ca.dt_san_pham, ca.dt_linh_kien, ca.dt_dich_vu];
    const dtMoi = moi as [number, number, number];
    if (dtMoi.every((v, k) => v === (cu[k] ?? 0))) { kq.khong_doi.push(id); continue; }
    if (goc.some((v, k) => v !== undefined && v !== (cu[k] ?? 0))) { kq.lech_goc.push({ id, hien_tai: cu }); continue; }
    const nguoiSua = String(raw.nguoi ?? "").trim().slice(0, 120);
    const nguoi = nguoiSua ? `mua-lk:${nguoiSua}` : "mua-lk";
    const lyDo = typeof raw.ly_do === "string" && raw.ly_do.trim() ? raw.ly_do.trim().slice(0, 500) : "App Mua LK sửa doanh thu";
    stmts.push(...stmtSuaDt(db, id, dtMoi, lyDo, nguoi, luc, 7), stmtLog(db, id, "dt", cu, dtMoi, lyDo, "mua-lk", nguoi, luc));
    kq.da_ghi.push(id);
  }
  if (stmts.length) {
    for (let i = 0; i < stmts.length; i += 99) await db.batch(stmts.slice(i, i + 99));
    await bumpVersions(db, ["doanh_thu"]);
  }
  return c.json(kq);
});

export default muaLk;
