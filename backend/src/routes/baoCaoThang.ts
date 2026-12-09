// "Báo cáo tháng" (2026-12-02, chu he thong): menu rieng tai bao cao thang dang Excel. Server CHI tra JSON so lieu (frontend
// modules/BaoCaoThangModule.tsx dung file Excel + sheet giai thich). Moi so lieu TAI DUNG ham tinh + khoa cache cua man hinh goc
// (khong tu che cach tinh moi) -> so trong file khop man hinh:
//   - Hen lich 120': survey.ts computeSurveyKhuVucReport (dim ky_thuat_vien / khu_vuc) qua docSurveyBaoCaoThang.
//   - SLA / 24h / RTAT / so ca dong: dashboardCompute.ts computeBaoCaoNganh (cung khoa BAO_CAO_NGANH_KEY).
//   - Ty le loi lap: caLap.ts computeCaLapTongQuan.
//   - Doanh thu LK + DV: dieu kien loc cua revenueCompute.ts (buildRevenueFilterClause + kpiEligibleClause), gop theo khu vuc.
//   - Giai trinh ton: so chot 17:30 giai_trinh_daily_log + ngay loai tru (giong bang "Tỷ lệ giải trình theo ngày").
// Quyen: module "bao-cao-thang"; Giam sat chi thay khu vuc phu trach (scopeByKhuVuc). Doc tuan tu (khong Promise.all) - ngan sach D1.
import { Hono, type Context } from "hono";
import { dbGoc } from "../lib/phamVi";
import { phamViLichSuCoKhuVucGoc } from "../lib/nhomTramPh";
import type { Env } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";
import { scopeByKhuVuc, khuVucWhereClause } from "../middleware/scopeByKhuVuc";
import { hasModule } from "../lib/moduleAccess";
import { cachedReport, buildReportKey } from "../lib/reportCache";
import { khuVucReportExclusionClause } from "../lib/filterParams";
import { computeBaoCaoNganh, BAO_CAO_NGANH_KEY } from "../lib/dashboardCompute";
import { apLuatNhomCa } from "../lib/phanLoaiCa";
import { buildRevenueFilterClause } from "../lib/revenueCompute";
import { kpiEligibleClause } from "../lib/kpiEligible";
import { extractMaKtv } from "../lib/ktvCode";
import { layBangTenKtv } from "../lib/ktvTen";
import { ktvHienThiSql, tachHauToTram } from "../lib/ktvHienThi";
import { quocGiaCua } from "../lib/phamVi";
import { locLoaiTruTheoNuoc } from "../lib/quocGia";
import { nowVN } from "../lib/vnTime";
import { docSurveyBaoCaoThang } from "./survey";
import { computeCaLapTongQuan } from "./caLap";
import { TT_LOI_LOC_EXPR, TT_DON_EXPR, DK_NSKX } from "./qlNskx";

const baoCaoThang = new Hono<{ Bindings: Env }>();
baoCaoThang.use("*", verifySessionMiddleware, loadUser, async (c, next) => {
  if (!hasModule(c.get("user"), "bao-cao-thang")) return c.json({ error: "FORBIDDEN_ROLE" }, 403);
  await next();
});

/** "YYYY-MM" -> [dau thang, dau thang sau) dang "YYYY-MM-DD" (khong gio - xem monthBounds() o survey.ts). null = sai dinh dang. */
function kyThang(thang: string | undefined): { thang: string; start: string; end: string } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(thang ?? "");
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  const ny = mo === 12 ? y + 1 : y;
  const nm = mo === 12 ? 1 : mo + 1;
  return { thang: thang!, start: `${m[1]}-${m[2]}-01`, end: `${ny}-${String(nm).padStart(2, "0")}-01` };
}

// Domain giong SURVEY_REPORT_DOMAINS (survey.ts) - 2 bang phu ben duoi doc cung bang case_dvbh / vi_pham / ket_qua_goi.

/** D1 tra "D1 DB is overloaded" khi vuot han muc tai nguyen trong cua so 10 giay (vd nhieu man cung tinh bao cao luc do) -> doi roi thu
 * lai (toi da 2 lan, 3 giay / 6 giay). Loi khac nem ra ngay. Lan sau thuong trung cache (cachedReport) nen nhe. */
async function thuLaiKhiQuaTai<T>(lam: () => Promise<T>): Promise<T> {
  for (let lan = 0; ; lan++) {
    try {
      return await lam();
    } catch (e) {
      if (lan >= 2 || !/overloaded/i.test(String((e as Error)?.message ?? e))) throw e;
      await new Promise((r) => setTimeout(r, 3000 * (lan + 1)));
    }
  }
}
const DOMAINS_120 = ["cases", "vi_pham", "ket_qua_goi", "khao_sat_loai_tru"] as const;

// ---------- "Số cố định trong ngày" (v1.694, chu he thong 2026-12-03: "2 báo cáo này là số cố định, chỉ cần tính 1 lần 1 ngày, tính lại nếu bấm
// tính lại"): ca payload 1 file luu 1 dong precomputed_cache (ban theo pham vi / quoc gia qua lop phamVi) kem ngay VN. Trong ngay tra lai dung
// ban da luu (khong doc D1 tinh lai, ke ca khi co import moi); ?tinh_lai=1 -> tinh moi + ghi de. Chan bam lien: ban vua tinh < 2 phut thi tra
// ban do. Khoa "rpt:..." -> tu don sau 7 ngay nhu moi cache bao cao.
const CHAN_TINH_LAI_MS = 2 * 60 * 1000;
// v1.697: khoa "bct:" (KHONG phai "rpt:") - "rpt:%" bi don sau 7 ngay (lib/precomputedCache.ts donRacCacheBaoCao), ban thang cu phai giu lau.
// So dong it (2 file x so thang x so pham vi) nen khong can don.
// Phien ban ban luu tung file: TANG khi sua LOI cach tinh (ban thang cu giu co dinh se khong tu tinh lai) -> ban cu bi bo, lan tai sau tinh lai.
// chat-luong-tg v2 (v1.703): sua nhan dien "điều hòa" (ĐH/LN) bo sot cach viet "hòa".
// chat-luong-tg v3 (v1.704): them ca co "nskx" trong mo ta (DK_NSKX) - tap ca thang cu doi.
// chat-luong-tg v4 (v1.714): them cot LK sua + Linh kien gui BH - ban thang cu chua co 2 cot nay.
// kpi v2 (v1.729): tu 12/2026 tach SLA / 24h / RTAT / hen 120' theo nhom ca B2B / ĐMX / KRF (lib/phanLoaiCa.ts) - ban cu thieu nhom_ca.
// hen-lich-120 v2 (v1.736): KTV = "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts) - 1 dong tram tach thanh nhieu dong KTV cap 2.
const PHIEN_BAN_FILE: Record<string, string> = { "chat-luong-tg": "-v4", kpi: "-v2", "hen-lich-120": "-v2" };
const khoaFile = (loai: string, thang: string, scope: string[] | null) =>
  `bct:${buildReportKey(`bao-cao-thang/file-${loai}${PHIEN_BAN_FILE[loai] ?? ""}`, { thang }, scope).slice(4)}`;
/** Bo dau tieng Viet (đ -> d) + chu thuong - so khop chu khong phu thuoc cach bo dau ("hòa" / "hoà") hay dung san / to hop. */
const khongDau = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
/** Thang da qua (truoc thang hien tai theo gio VN): so giu co dinh, KHONG tu tinh lai khi sang ngay moi - chi tinh lai khi co nguoi bam "Tính lại"
 * (chu he thong 2026-12-03: "Các tháng cũ không tính lại tự động, chỉ tính lại tháng cũ nếu có người bấm"). Thang hien tai: 1 lan / ngay. */
const laThangCu = (thang: string) => thang < nowVN().slice(0, 7);
async function soTrongNgay<T>(db: D1Database, loai: string, thang: string, scope: string[] | null, tinhLai: boolean, nguoi: string, tinh: () => Promise<T>) {
  const key = khoaFile(loai, thang, scope);
  const homNay = nowVN().slice(0, 10);
  const row = await db.prepare("SELECT payload FROM precomputed_cache WHERE key = ?").bind(key).first<{ payload: string }>();
  if (row) {
    try {
      // v1.698: ban lon (file chat luong TG) chia "phan" dong rieng "<key>|p<i>" - dong chinh chi giu thong tin + so phan.
      const cu = JSON.parse(row.payload) as { ngay: string; tinh_luc: string; tinh_ms: number; tinh_boi?: string; data?: T; phan?: number };
      const vuaTinh = Date.now() - (cu.tinh_ms || 0) < CHAN_TINH_LAI_MS;
      if ((cu.ngay === homNay || laThangCu(thang)) && (!tinhLai || vuaTinh)) {
        let data = cu.data;
        if (cu.phan) {
          const { results } = await db
            .prepare("SELECT key, payload FROM precomputed_cache WHERE key >= ? AND key < ?")
            .bind(`${key}|p`, `${key}|q`)
            .all<{ key: string; payload: string }>();
          const theoSo = new Map(results.map((r) => [Number(r.key.slice(key.length + 2)), r.payload]));
          const phanDu = Array.from({ length: cu.phan }, (_, i) => theoSo.get(i));
          if (phanDu.every((x) => x !== undefined)) data = JSON.parse(phanDu.join("")) as T;
        }
        if (data !== undefined) return { ...data, tinh_luc: cu.tinh_luc, tinh_boi: cu.tinh_boi ?? null };
      }
    } catch {
      /* ban luu hong -> tinh lai */
    }
  }
  const data = await tinh();
  const meta = { ngay: homNay, tinh_luc: nowVN(), tinh_ms: Date.now(), tinh_boi: nguoi };
  const chuoi = JSON.stringify(data);
  const ghi = (k: string, v: string) =>
    db
      .prepare(
        `INSERT INTO precomputed_cache (key, payload, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      )
      .bind(k, v);
  // D1 gioi han ~2 MB / dong: chuoi > CO_PHAN ky tu (chu Viet <= 3 byte -> <= ~1 MB) thi chia phan, ghi chung 1 batch.
  if (chuoi.length <= CO_PHAN) {
    await ghi(key, JSON.stringify({ ...meta, data })).run();
  } else {
    const phan: string[] = [];
    for (let i = 0; i < chuoi.length; i += CO_PHAN) phan.push(chuoi.slice(i, i + CO_PHAN));
    await db.batch([...phan.map((p, i) => ghi(`${key}|p${i}`, p)), ghi(key, JSON.stringify({ ...meta, phan: phan.length }))]);
  }
  return { ...data, tinh_luc: meta.tinh_luc, tinh_boi: nguoi };
}
const CO_PHAN = 300_000;

/** Chi giu cac cot file 120' dung (tranh luu ~60 cot x hang nghin dong KTV vao 1 dong cache). */
const COT_120 = ["tong_tiep_nhan", "nghi_ngo_120p", "da_goi_120p", "bo_qua_120p", "thanh_cong_120p", "da_goi_120p_hen_thanh_cong", "vi_pham_120p"] as const;
function rutGon120(rows: { nhom: string; loai_tru?: string }[]) {
  return rows.map((r) => {
    const o: Record<string, unknown> = { nhom: r.nhom };
    for (const c of COT_120) o[c] = (r as unknown as Record<string, number>)[c] ?? 0;
    if (r.loai_tru) o.loai_tru = r.loai_tru;
    return o;
  });
}

/** Ngay tao lan hen DAU TIEN trong case_dvbh.lich_hen (JSON Odoo, migration 0142) - ca QuickSight / chua co log = null. */
function ngayTaoHenDauTien(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return null;
    let min: string | null = null;
    for (const p of arr) {
      const v = p && typeof p === "object" ? (p as { ngay_tao?: unknown }).ngay_tao : null;
      if (typeof v === "string" && v.trim() && (min === null || v.trim() < min)) min = v.trim();
    }
    return min;
  } catch {
    return null;
  }
}

const tenNguoi = (c: Context<{ Bindings: Env }>) => {
  const u = c.get("user");
  return u.ten_goi || u.ten || u.email;
};

// GET /api/bao-cao-thang/trang-thai?thang=YYYY-MM (v1.695, chu he thong "thêm thời gian tạo báo cáo gần nhất để người dùng hạn chế bấm lại"):
// thoi diem + nguoi tinh ban da luu gan nhat cua 2 file (thang + pham vi dang xem) - 2 dong precomputed_cache theo PK, chi lay vai truong JSON.
// la_hom_nay = ban tinh trong hom nay; thang_cu = thang da qua (ban luu giu co dinh); dung_lai = bam Tai Excel se dung lai ban nay (khong tinh).
baoCaoThang.get("/trang-thai", async (c) => {
  const ky = kyThang(c.req.query("thang"));
  if (!ky) return c.json({ error: "INVALID_THANG" }, 400);
  const scope = scopeByKhuVuc(c);
  const homNay = nowVN().slice(0, 10);
  const thangCu = laThangCu(ky.thang);
  const out: Record<string, { tinh_luc: string; tinh_boi: string | null; la_hom_nay: boolean; thang_cu: boolean; dung_lai: boolean } | null> = {};
  for (const loai of ["hen-lich-120", "kpi", "chat-luong-tg"]) {
    const r = await c.env.DB
      .prepare("SELECT json_extract(payload, '$.ngay') AS ngay, json_extract(payload, '$.tinh_luc') AS luc, json_extract(payload, '$.tinh_boi') AS boi FROM precomputed_cache WHERE key = ?")
      .bind(khoaFile(loai, ky.thang, scope))
      .first<{ ngay: string | null; luc: string | null; boi: string | null }>();
    out[loai] = r?.luc
      ? { tinh_luc: r.luc, tinh_boi: r.boi, la_hom_nay: r.ngay === homNay, thang_cu: thangCu, dung_lai: r.ngay === homNay || thangCu }
      : null;
  }
  return c.json(out);
});

// GET /api/bao-cao-thang/hen-lich-120?thang=YYYY-MM - so lieu file "Báo cáo tỷ lệ KTV hẹn lịch 120'".
baoCaoThang.get("/hen-lich-120", async (c) => {
  const ky = kyThang(c.req.query("thang"));
  if (!ky) return c.json({ error: "INVALID_THANG" }, 400);
  const db = c.env.DB;
  const scope = scopeByKhuVuc(c);
  const goi = await soTrongNgay(db, "hen-lich-120", ky.thang, scope, c.req.query("tinh_lai") === "1", tenNguoi(c), async () => {

    // (1) Chi so 120' theo (khu vuc x KTV) - 1 LAN tinh duy nhat bang dung ham cua Quan ly khao sat (dim "khu_vuc_ktv"). Trinh duyet cong ra
    // 3 sheet: theo khu vuc, KTV trong tung khu vuc DVBH, KTV toan bo. SUA v1.694: v1.692 goi 8 lan tinh rieng (KTV, khu vuc, 6 khu vuc) noi
    // tiep -> production loi "D1 DB is overloaded. Too many resources consumed within a 10 second window" (nhom tinh nay da co Promise.all 6
    // cau ben trong).
    const ktvKv = await thuLaiKhiQuaTai(() => docSurveyBaoCaoThang(db, "khu_vuc_ktv", ky.thang, scope));

    const scopeSql = khuVucWhereClause(scope, "c.khu_vuc");
    const anKhoi = khuVucReportExclusionClause("c.khu_vuc");
    const loc = { sql: scopeSql.sql + anKhoi.sql, binds: [...scopeSql.binds, ...anKhoi.binds] };

    // (2) Khu vuc / tinh cua tung KTV = gia tri gap nhieu nhat trong cac ca tiep nhan thang nay (1 KTV co the lam nhieu tinh).
    const viTri = await thuLaiKhiQuaTai(() => cachedReport(db, buildReportKey("bao-cao-thang/ktv-vi-tri-v2", { thang: ky.thang }, scope), ["cases"], async () => {
      const { results } = await db
        .prepare(
          `SELECT ${ktvHienThiSql("c.")} AS ktv, c.khu_vuc, COALESCE(NULLIF(c.tinh, ''), c.tinh_moi) AS tinh, COUNT(*) AS so_ca
           FROM case_hieu_luc c
           WHERE c.archived_at IS NULL AND c.huy_bo_at IS NULL AND c.thoi_gian_cskh_tiep_nhan >= ? AND c.thoi_gian_cskh_tiep_nhan < ?
             AND c.ky_thuat_vien IS NOT NULL${loc.sql}
           GROUP BY 1, c.khu_vuc, 3`,
        )
        .bind(ky.start, ky.end, ...loc.binds)
        .all<{ ktv: string; khu_vuc: string | null; tinh: string | null; so_ca: number }>();
      return results;
    }));

    // (3) Chi tiet ca bi tinh loi 120' = dung tap dem cot "vi_pham_120p" (survey.ts khoi 3): ca tiep nhan trong thang, co nghi ngo
    // 120', dong vi_pham "Loi 120 phut" MOI NHAT cua ca da xac nhan (QC chot loi, hoac QC chua xet ma CSKH ket luan khac "Khong loi").
    const loi = await thuLaiKhiQuaTai(() => cachedReport(db, buildReportKey("bao-cao-thang/loi-120-v2", { thang: ky.thang }, scope), [...DOMAINS_120], async () => {
      const { results } = await db
        .prepare(
          `SELECT c.id, c.khach_hang, c.tinh, c.tinh_moi, c.khu_vuc, c.ky_thuat_vien, c.ktv_trien_khai, ${ktvHienThiSql("c.")} AS ktv_hien_thi, c.thoi_gian_cskh_tiep_nhan,
                  c.thoi_gian_hen_xu_ly, c.lich_hen, v.id AS vi_pham_id, v.ket_qua_cap_1, v.chot_bo_cap_2, v.ngay_ghi_nhan, v.ngay_chot,
                  v.nguoi_ghi_nhan, COALESCE(ug.ten, v.nguoi_ghi_nhan) AS ten_nguoi_ghi_nhan, COALESCE(uc.ten, v.nguoi_chot) AS ten_nguoi_chot,
                  kq.da_hen_kh, kq.ghi_chu
           FROM case_hieu_luc c
           JOIN vi_pham v ON v.id = (
             SELECT v2.id FROM vi_pham v2 WHERE v2.case_id = c.id AND v2.loai_loi = 'Loi 120 phut' ORDER BY v2.ngay_ghi_nhan DESC, v2.id DESC LIMIT 1
           )
           LEFT JOIN ket_qua_goi kq ON kq.id = v.ket_qua_goi_id
           LEFT JOIN users ug ON ug.email = v.nguoi_ghi_nhan
           LEFT JOIN users uc ON uc.email = v.nguoi_chot
           WHERE c.archived_at IS NULL AND c.huy_bo_at IS NULL AND c.thoi_gian_cskh_tiep_nhan >= ? AND c.thoi_gian_cskh_tiep_nhan < ?
             AND c.loi_120p = 1 AND c.ky_thuat_vien IS NOT NULL${loc.sql}
             AND COALESCE(v.chot_bo_cap_2, CASE WHEN v.ket_qua_cap_1 != 'Khong loi' THEN 1 ELSE 0 END) = 1
           ORDER BY c.thoi_gian_cskh_tiep_nhan`,
        )
        .bind(ky.start, ky.end, ...loc.binds)
        .all<Record<string, unknown>>();
      return results.map(({ lich_hen, ...r }) => ({ ...r, ngay_tao_hen_dau_tien: ngayTaoHenDauTien(lich_hen) }));
    }));

    // Ma KTV -> ten moi nhat (lib/ktvTen.ts) - frontend gop dong theo ma.
    const bang = await layBangTenKtv(db);
    const tenMoiNhat: Record<string, string> = {};
    for (const r of ktvKv.rows) {
      const ma = extractMaKtv(tachHauToTram(r.nhom.split("\u001f")[1] ?? "").goc);
      if (ma && bang.has(ma)) tenMoiNhat[ma] = bang.get(ma)!;
    }
    return { thang: ky.thang, ktvKv: rutGon120(ktvKv.rows), viTri, loi, tenMoiNhat, mocLoaiTru: ktvKv.moc_loai_tru };
  });
  return c.json(goi);
});

// GET /api/bao-cao-thang/kpi?thang=YYYY-MM - so lieu file "Chỉ số KPI tháng" theo khu vuc.
baoCaoThang.get("/kpi", async (c: Context<{ Bindings: Env }>) => {
  const ky = kyThang(c.req.query("thang"));
  if (!ky) return c.json({ error: "INVALID_THANG" }, 400);
  const db = c.env.DB;
  const scope = scopeByKhuVuc(c);
  const goi = await soTrongNgay(db, "kpi", ky.thang, scope, c.req.query("tinh_lai") === "1", tenNguoi(c), async () => {

    // SLA / 24h / RTAT / so ca dong (theo ngay hoan thanh) - cung khoa cache voi "Báo cáo đúng hạn theo ngành".
    const nganh = await thuLaiKhiQuaTai(() => cachedReport(db, buildReportKey(BAO_CAO_NGANH_KEY, { tu_ngay: ky.start, den_ngay: ky.end }, scope), ["cases"], () =>
      computeBaoCaoNganh(db, ky.start, ky.end, scope),
    ));

    // Doanh thu: dung dieu kien man "Báo cáo doanh thu" (ca Hoàn thành XLSC tinh KPI, khong huy, hoan thanh trong thang).
    const doanhThu = await thuLaiKhiQuaTai(() => cachedReport(db, buildReportKey("bao-cao-thang/doanh-thu", { thang: ky.thang }, scope), ["cases", "doanh_thu"], async () => {
      const f = buildRevenueFilterClause({ thang: ky.thang }, scope);
      const { results } = await db
        .prepare(
          `SELECT khu_vuc, COUNT(*) AS so_ca,
             SUM(CASE WHEN COALESCE(dt_linh_kien,0) + COALESCE(dt_dich_vu,0) > 0 THEN 1 ELSE 0 END) AS so_ca_co_dt,
             SUM(COALESCE(dt_linh_kien,0)) AS dt_linh_kien, SUM(COALESCE(dt_dich_vu,0)) AS dt_dich_vu, SUM(COALESCE(dt_san_pham,0)) AS dt_san_pham
           FROM case_hieu_luc WHERE khu_vuc IS NOT NULL AND ${kpiEligibleClause("", true)}${f.sql}
           GROUP BY khu_vuc`,
        )
        .bind(...f.binds)
        .all<{ khu_vuc: string; so_ca: number; so_ca_co_dt: number; dt_linh_kien: number; dt_dich_vu: number; dt_san_pham: number }>();
      return results;
    }));

    // Loi lap (ty le = loi lap da chot / ca can ra soat) - man Ca lặp, tu cache ben trong.
    const caLap = await thuLaiKhiQuaTai(() => computeCaLapTongQuan(db, { thang: ky.thang }, scope));

    // Hen lich 120' + vi pham khao sat theo khu vuc - man Quan ly khao sat.
    // Tu 12/2026: nhom = "<khu_vuc><nhom ca>" de tach 120' / chu dong theo B2B / ĐMX / KRF (frontend cong lai theo khu vuc).
    const survey = await thuLaiKhiQuaTai(() => docSurveyBaoCaoThang(db, apLuatNhomCa(ky.thang) ? "khu_vuc_nhom_ca" : "khu_vuc", ky.thang, scope));

    // Giai trinh ton: so chot 17:30 moi ngay trong thang + ngay loai tru (Admin them) - giong GET /cases/giai-trinh-daily-trend.
    const lastDay = new Date(Date.parse(`${ky.end}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    // v1.766: ngay cu truoc khi tach khu vuc PH mang ten goc "MM" (lib/nhomTramPh.ts).
    const scopeLog = khuVucWhereClause(await phamViLichSuCoKhuVucGoc(dbGoc(db), scope), "khu_vuc");
    const { results: logRows } = await db
      .prepare(`SELECT ngay, khu_vuc, can_giai_trinh, da_giai_trinh FROM giai_trinh_daily_log WHERE ngay >= ? AND ngay <= ?${scopeLog.sql}`)
      .bind(ky.start, lastDay, ...scopeLog.binds)
      .all<{ ngay: string; khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }>();
    const { results: exRows } = await db
      .prepare("SELECT ngay, khu_vuc, ghi_chu FROM settings_giai_trinh_exclude_ngay WHERE ngay >= ? AND ngay <= ?")
      .bind(ky.start, lastDay)
      .all<{ ngay: string; khu_vuc: string; ghi_chu: string | null }>();

    return {
      thang: ky.thang,
      nganh: nganh.nhom,
      doanhThu,
      caLap: caLap.khuVuc,
      survey: survey.rows,
      giaiTrinh: { rows: logRows, excludedNgay: locLoaiTruTheoNuoc(exRows, quocGiaCua(db)) },
    };
  });
  return c.json(goi);
});

// ======================= BC chất lượng kênh trả góp (v1.698, chu he thong 2026-12-03, mau "261130 - BC chất lượng kênh TG.xlsx" sheet DATA) =======================
// Pham vi (chot): ca doi tac NSKX + Minh Thanh (VN) "Hoàn thành XLSC" co thoi gian hoan thanh trong thang. Server tra dong ca da tinh san cac cot
// tinh toan (thay ham Excel cua file mau) - trinh duyet chi dung file. Nguon goc loi tu Odoo (linh_kien_loi.nguon_goc_loi) gop 3 nhom (chot):
//   Lỗi sản xuất = Lỗi sản xuất + Lỗi nhà máy · Lỗi lắp đặt = Lỗi lắp đặt · Lỗi khách quan = Lỗi khách quan + Lỗi khách hàng + Lỗi vận chuyển.
// "hết 1 năm" (chot): ngay CSKH tiep nhan - ngay lap (ngay_mua; khong co thi ngay_san_xuat) >= 365 ngay (v1.703: tron 1 nam - cung ngay nam sau - la het 1 nam, khop file NSKX T11).
// Nguon chiu phi: dung cong thuc file mau (cot BK) - NSKX tra bang Note (Tại nhà KH / Tại kho x Không / ĐHKK x loai loi), MT: chi "Lỗi sản xuất"
// -> KRF chịu phí, con lai MT chịu phí. Lõi đã thay / đánh giá lõi / tình trạng đặt lõi = dung bieu thuc man QL NSKX (qlNskx.ts).
// v1.701 (chu he thong 2026-12-03 "lọc ca NSKX theo logic đang lọc QL NSKX"): ca NSKX = DUNG dieu kien DK_NSKX cua menu QL NSKX (qlNskx.ts);
// Minh Thanh: doi tac co "MINH TH" (VN). Ca doi tac khac (vd KAROFI, ke ca ten KH "[CRM NSKX]") khong tinh - giong QL NSKX.
const DK_MT = "c.doi_tac LIKE '%MINH TH%' AND COALESCE(c.quoc_gia, 'VN') = 'VN'";
const DK_TG = `((${DK_NSKX}) OR (${DK_MT}))`;
const NHAN_LOI_LOC: Record<string, string> = {
  thay: "Có thay",
  khong_thay: "Không thay",
  khong_ap_dung: "Không áp dụng",
  tu_dong_khong_thay: "Không thay lõi (tự động)",
  chua_danh_gia: "Chưa đánh giá",
};
const NHAN_DON: Record<string, string> = { da_len_don: "Đã đặt lõi", khong_can: "Không cần", khong_ap_dung: "Không áp dụng", chua_len_don: "Chưa đặt lõi" };
// Nhan trang thai don bao hanh Odoo - giong frontend components/LoiLinhKienPanel.tsx DON_BH_TRANG_THAI.
const TT_DON_BH: Record<string, string> = {
  new: "Chưa tiếp nhận",
  repairing: "Đang sửa chữa",
  repaired: "Đã sửa xong",
  done: "Hoàn thành",
  cancelled: "Hủy đơn bảo hành",
  rejected: "Từ chối bảo hành",
};
const NHOM_NGUON_GOC: Record<string, "sx" | "ld" | "kq"> = {
  "lỗi sản xuất": "sx",
  "lỗi nhà máy": "sx",
  "lỗi lắp đặt": "ld",
  "lỗi khách quan": "kq",
  "lỗi khách hàng": "kq",
  "lỗi vận chuyển": "kq",
};
// Bang "Note" cua file mau: [Tại nhà KH | Tại kho];[Không | ĐHKK] x loai loi tong hop.
const BANG_CHIU_PHI: Record<string, Record<string, string>> = {
  "Tại nhà KH;Không": { "Lỗi sản xuất": "KRF chịu phí", "Lỗi lắp đặt": "KRF chịu phí", "Lỗi khách quan": "KRF chịu phí" },
  "Tại nhà KH;ĐHKK": { "Lỗi sản xuất": "KRF chịu phí", "Lỗi lắp đặt": "NSKX chịu phí", "Lỗi khách quan": "KRF chịu phí" },
  "Tại kho;Không": { "Lỗi sản xuất": "KRF chịu phí", "Lỗi lắp đặt": "NSKX chịu phí", "Lỗi khách quan": "NSKX chịu phí" },
  "Tại kho;ĐHKK": { "Lỗi sản xuất": "KRF chịu phí", "Lỗi lắp đặt": "NSKX chịu phí", "Lỗi khách quan": "NSKX chịu phí" },
};

/** WEEKNUM(ngay, 15) cua Excel (tuan bat dau thu Sau, tuan 1 chua 01/01) - giong cot "Tuần" file mau. */
function tuanExcel15(ngay: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ngay);
  if (!m) return "";
  const y = Number(m[1]);
  const d = Date.UTC(y, Number(m[2]) - 1, Number(m[3]));
  const dau = Date.UTC(y, 0, 1);
  const lechThuSau = (new Date(dau).getUTCDay() - 5 + 7) % 7;
  const tuan = Math.floor(((d - dau) / 86_400_000 + lechThuSau) / 7) + 1;
  return `Tuần ${String(tuan).padStart(2, "0")}`;
}

function soNgay(a: string, b: string): number | null {
  const ta = Date.parse(`${a.slice(0, 10)}T00:00:00Z`);
  const tb = Date.parse(`${b.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(ta) && Number.isFinite(tb) ? (ta - tb) / 86_400_000 : null;
}

interface DongTgTho {
  [k: string]: unknown;
  id: string;
  khach_hang: string | null;
  nhom_kh: string | null;
  muc_do: string | null;
  doi_tac: string | null;
  san_pham_bao_hanh: string | null;
  thoi_gian_cskh_tiep_nhan: string | null;
  thoi_gian_hoan_thanh: string | null;
  ngay_mua: string | null;
  ngay_san_xuat: string | null;
  linh_kien_loi: string | null;
  tt_loi_loc: string | null;
  tt_don: string | null;
  ds_loi: string | null;
  co_nskx: number;
}

function tinhDongTg(r: DongTgTho) {
  const kh = r.khach_hang ?? "";
  const laNskx = !!r.co_nskx;
  const vipNguon = `${r.nhom_kh ?? ""} ${r.muc_do ?? ""} ${kh}`;
  const vip = /S\.?\s?VIP/i.test(vipNguon) ? "S.VIP" : /VIP/i.test(vipNguon) ? "VIP" : "";
  // Ngay lap = ngay mua (CRM/Odoo); khong co thi ngay san xuat.
  const ngayLap = r.ngay_mua || r.ngay_san_xuat || "";
  const tuoi = ngayLap && r.thoi_gian_cskh_tiep_nhan ? soNgay(r.thoi_gian_cskh_tiep_nhan, ngayLap) : null;
  const phanLoaiTg = tuoi === null ? "Không có ngày lắp / SX" : tuoi >= 365 ? "Trên 1 năm" : "Dưới 1 năm";
  const nguon = `${laNskx ? "NSKX" : "MT"}${tuoi !== null && tuoi >= 365 ? " - hết 1 năm" : ""}`;
  // Linh kien loi Odoo: nguyen nhan + nguon goc tung linh kien.
  let lk: { ma_linh_kien?: string; ten_linh_kien?: string; nguon_goc_loi?: string; nguyen_nhan_loi?: string; mo_ta_nguyen_nhan?: string }[] = [];
  try {
    const p = r.linh_kien_loi ? JSON.parse(r.linh_kien_loi) : [];
    if (Array.isArray(p)) lk = p;
  } catch {
    /* JSON hong -> coi nhu khong co */
  }
  const khac = (xs: (string | undefined)[]) => [...new Set(xs.map((x) => (x ?? "").trim()).filter(Boolean))];
  const nguyenNhan = khac(lk.map((x) => (x.nguyen_nhan_loi === "Khác" && x.mo_ta_nguyen_nhan ? `Khác: ${x.mo_ta_nguyen_nhan}` : x.nguyen_nhan_loi))).join("; ");
  const nguonGoc = khac(lk.map((x) => x.nguon_goc_loi));
  // v1.714 (chu he thong "cột lk sửa (ghép các linh kiện sửa)"; chot: TAT CA linh kien loi KTV khai tren Odoo): "Mã - Tên", bo trung, "; ".
  const lkSua = khac(lk.map((x) => [x.ma_linh_kien, x.ten_linh_kien].map((v) => (v ?? "").trim()).filter(Boolean).join(" - "))).join("; ");
  // v1.714 ("cột Linh kiện gửi bh (ghép các linh kiện tạo bảo hành)"; chot: MOI don bao hanh Odoo cua ca, kem trang thai): "Mã - Tên ×SL (trạng thái)".
  let donBh: { ma?: string; ten?: string; sl?: number; tt?: string; hl?: number }[] = [];
  try {
    const p = typeof r.don_bh === "string" ? JSON.parse(r.don_bh) : [];
    if (Array.isArray(p)) donBh = p;
  } catch {
    /* bo qua */
  }
  const lkGuiBh = donBh
    .map((d) => {
      const ten = [d.ma, d.ten].map((v) => (v ?? "").trim()).filter(Boolean).join(" - ");
      const tt = [TT_DON_BH[d.tt ?? ""] ?? d.tt ?? "", d.hl === 0 ? "đã lưu trữ" : ""].filter(Boolean).join(", ");
      return `${ten}${d.sl ? ` ×${d.sl}` : ""}${tt ? ` (${tt})` : ""}`;
    })
    .filter(Boolean)
    .join("; ");
  const nhom = new Set(nguonGoc.map((g) => NHOM_NGUON_GOC[g.toLowerCase()]).filter(Boolean));
  const loiSx = nhom.has("sx") ? "Lỗi sản xuất" : "";
  const loiLd = nhom.has("ld") ? "Lỗi lắp đặt" : "";
  const loiKq = nhom.has("kq") ? "Lỗi khách quan" : "";
  const tongLoi = loiSx + loiLd + loiKq || "Chưa đánh giá";
  const tongHop = loiSx || loiLd || loiKq || "Chưa đánh giá";
  const taiKho = kh.includes("Kho ") ? "Tại kho" : "Tại nhà KH";
  // SUA v1.703: truoc chi bat "hoà" (dau tren a), bo sot "hòa" (dau tren o) -> 13 ca dieu hoa T10-T11 ghi nham "Không" (doi chieu file NSKX T10+11).
  const spKd = khongDau(r.san_pham_bao_hanh ?? "");
  // Quat dieu hoa (Livotec LAC-...) KHONG phai dieu hoa khong khi - giong danh muc "Hãng" file mau.
  const dhkk = spKd.includes("dieu hoa") && !spKd.includes("quat dieu hoa") ? "ĐHKK" : "Không";
  const nguonChiuPhi = laNskx
    ? (BANG_CHIU_PHI[`${taiKho};${dhkk}`]?.[tongHop] ?? "Chưa đánh giá")
    : tongLoi === "Lỗi sản xuất"
      ? "KRF chịu phí"
      : "MT chịu phí";
  let loiDaThay = "";
  try {
    const ds = r.ds_loi ? JSON.parse(r.ds_loi) : [];
    if (Array.isArray(ds))
      loiDaThay = ds.map((x: { ma_linh_kien?: string; ten_linh_kien?: string; so_luong?: number }) => `${x.ten_linh_kien ?? x.ma_linh_kien ?? ""}${x.so_luong ? ` x${x.so_luong}` : ""}`).join("; ");
  } catch {
    /* bo qua */
  }
  const ht = r.thoi_gian_hoan_thanh ?? "";
  const { linh_kien_loi: _lk, ds_loi: _ds, co_nskx: _n, tt_loi_loc, tt_don, muc_do: _md, don_bh: _bh, ...goc } = r;
  return {
    ...goc,
    vip,
    nguyen_nhan_loi: nguyenNhan,
    lk_sua: lkSua,
    lk_gui_bh: lkGuiBh,
    nguon_goc_loi: nguonGoc.join("; "),
    ngay_lap: ngayLap,
    phan_loai_tg: phanLoaiTg,
    nguon,
    thang: ht ? `Y${ht.slice(2, 4)}${ht.slice(5, 7)}` : "",
    loi_da_thay: loiDaThay,
    danh_gia_loi: laNskx ? (NHAN_LOI_LOC[tt_loi_loc ?? ""] ?? "") : "",
    tinh_trang_dat_hang: laNskx ? (NHAN_DON[tt_don ?? ""] ?? "") : "",
    phan_loai_kh: /kho/i.test(kh) ? "Kho NSKX" : "KH lẻ",
    tuan: ht ? tuanExcel15(ht) : "",
    tai_nha_kho: taiKho,
    dh_ln: dhkk,
    loi_sx: loiSx,
    loi_ld: loiLd,
    loi_kq: loiKq,
    tong_loi: tongLoi,
    nguon_chiu_phi: nguonChiuPhi,
  };
}

// GET /api/bao-cao-thang/chat-luong-tg?thang=YYYY-MM[&tinh_lai=1] - so lieu file "BC chất lượng kênh TG" (sheet DATA).
baoCaoThang.get("/chat-luong-tg", async (c) => {
  const ky = kyThang(c.req.query("thang"));
  if (!ky) return c.json({ error: "INVALID_THANG" }, 400);
  const db = c.env.DB;
  const scope = scopeByKhuVuc(c);
  const goi = await soTrongNgay(db, "chat-luong-tg", ky.thang, scope, c.req.query("tinh_lai") === "1", tenNguoi(c), async () => {
    const sc = khuVucWhereClause(scope, "c.khu_vuc");
    const anKhoi = khuVucReportExclusionClause("c.khu_vuc");
    // 1 cau / lan tinh: loc theo khoang thoi_gian_hoan_thanh (co index) + doi tac; JOIN 2 bang QL NSKX theo PK case_id.
    // KHONG loai ca luu tru (archived_at - ca dong > 3 thang van con du lieu) - giong QL NSKX, de thang cu van du ca.
    const { results } = await thuLaiKhiQuaTai(() =>
      db
        .prepare(
          `SELECT c.id, c.khach_hang, c.nhom_kh, c.muc_do, COALESCE(NULLIF(c.tinh, ''), c.tinh_moi) AS tinh, COALESCE(NULLIF(c.xa_moi, ''), c.xa_cu) AS xa,
             c.thoi_gian_cskh_tiep_nhan, c.nhom_yeu_cau, c.loai_yeu_cau, c.mo_ta_loi, c.san_pham_bao_hanh, c.hang, c.doi_tac, c.ky_thuat_vien,
             c.ktv_trien_khai, c.hinh_thuc_bao_hanh, c.tien_do_hoan_thanh, c.thoi_gian_hoan_thanh, c.cach_thuc_xu_ly, c.luu_y_loi_linh_kien,
             c.ly_do_qua_han, c.ngay_mua, c.ngay_san_xuat, c.noi_dung_xu_ly, c.dt_san_pham, c.dt_linh_kien, c.dt_dich_vu, c.khu_vuc, c.linh_kien_loi,
             n.ds_loi, ${TT_LOI_LOC_EXPR} AS tt_loi_loc, ${TT_DON_EXPR} AS tt_don,
             -- v1.714: moi don bao hanh Odoo cua ca (chi muc idx_don_bao_hanh_odoo_case, tra theo case_id) - JSON de Worker ghep + doi nhan trang thai.
             (SELECT json_group_array(json_object('ma', b.ma_linh_kien, 'ten', b.ten_linh_kien, 'sl', b.so_luong, 'tt', b.trang_thai, 'hl', b.con_hieu_luc))
                FROM don_bao_hanh_odoo b WHERE b.case_id = c.id) AS don_bh,
             CASE WHEN ${DK_NSKX} THEN 1 ELSE 0 END AS co_nskx
           FROM case_hieu_luc c LEFT JOIN nskx_loi_loc n ON n.case_id = c.id LEFT JOIN nskx_don_lk d ON d.case_id = c.id
           WHERE c.thoi_gian_hoan_thanh >= ? AND c.thoi_gian_hoan_thanh < ? AND c.tien_do_hoan_thanh = 'Hoàn thành XLSC'
             AND c.huy_bo_at IS NULL AND ${DK_TG}${sc.sql}${anKhoi.sql}
           ORDER BY c.thoi_gian_hoan_thanh`,
        )
        .bind(ky.start, ky.end, ...sc.binds, ...anKhoi.binds)
        .all<DongTgTho>(),
    );
    return { thang: ky.thang, rows: results.map(tinhDongTg) };
  });
  return c.json(goi);
});

export default baoCaoThang;
