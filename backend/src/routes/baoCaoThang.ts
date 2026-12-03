// "Báo cáo tháng" (2026-12-02, chu he thong): menu rieng tai bao cao thang dang Excel. Server CHI tra JSON so lieu (frontend
// modules/BaoCaoThangModule.tsx dung file Excel + sheet giai thich). Moi so lieu TAI DUNG ham tinh + khoa cache cua man hinh goc
// (khong tu che cach tinh moi) -> so trong file khop man hinh:
//   - Hen lich 120': survey.ts computeSurveyKhuVucReport (dim ky_thuat_vien / khu_vuc) qua docSurveyBaoCaoThang.
//   - SLA / 24h / RTAT / so ca dong: dashboardCompute.ts computeBaoCaoNganh (cung khoa "dashboard/bao-cao-nganh-v2").
//   - Ty le loi lap: caLap.ts computeCaLapTongQuan.
//   - Doanh thu LK + DV: dieu kien loc cua revenueCompute.ts (buildRevenueFilterClause + kpiEligibleClause), gop theo khu vuc.
//   - Giai trinh ton: so chot 17:30 giai_trinh_daily_log + ngay loai tru (giong bang "Tỷ lệ giải trình theo ngày").
// Quyen: module "bao-cao-thang"; Giam sat chi thay khu vuc phu trach (scopeByKhuVuc). Doc tuan tu (khong Promise.all) - ngan sach D1.
import { Hono, type Context } from "hono";
import type { Env } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";
import { scopeByKhuVuc, khuVucWhereClause } from "../middleware/scopeByKhuVuc";
import { hasModule } from "../lib/moduleAccess";
import { cachedReport, buildReportKey } from "../lib/reportCache";
import { khuVucReportExclusionClause } from "../lib/filterParams";
import { computeBaoCaoNganh } from "../lib/dashboardCompute";
import { buildRevenueFilterClause } from "../lib/revenueCompute";
import { kpiEligibleClause } from "../lib/kpiEligible";
import { extractMaKtv } from "../lib/ktvCode";
import { layBangTenKtv } from "../lib/ktvTen";
import { quocGiaCua } from "../lib/phamVi";
import { locLoaiTruTheoNuoc } from "../lib/quocGia";
import { nowVN } from "../lib/vnTime";
import { docSurveyBaoCaoThang } from "./survey";
import { computeCaLapTongQuan } from "./caLap";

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
const khoaFile = (loai: string, thang: string, scope: string[] | null) => `bct:${buildReportKey(`bao-cao-thang/file-${loai}`, { thang }, scope).slice(4)}`;
/** Thang da qua (truoc thang hien tai theo gio VN): so giu co dinh, KHONG tu tinh lai khi sang ngay moi - chi tinh lai khi co nguoi bam "Tính lại"
 * (chu he thong 2026-12-03: "Các tháng cũ không tính lại tự động, chỉ tính lại tháng cũ nếu có người bấm"). Thang hien tai: 1 lan / ngay. */
const laThangCu = (thang: string) => thang < nowVN().slice(0, 7);
async function soTrongNgay<T>(db: D1Database, loai: string, thang: string, scope: string[] | null, tinhLai: boolean, nguoi: string, tinh: () => Promise<T>) {
  const key = khoaFile(loai, thang, scope);
  const homNay = nowVN().slice(0, 10);
  const row = await db.prepare("SELECT payload FROM precomputed_cache WHERE key = ?").bind(key).first<{ payload: string }>();
  if (row) {
    try {
      const cu = JSON.parse(row.payload) as { ngay: string; tinh_luc: string; tinh_ms: number; tinh_boi?: string; data: T };
      const vuaTinh = Date.now() - (cu.tinh_ms || 0) < CHAN_TINH_LAI_MS;
      if ((cu.ngay === homNay || laThangCu(thang)) && (!tinhLai || vuaTinh)) return { ...cu.data, tinh_luc: cu.tinh_luc, tinh_boi: cu.tinh_boi ?? null };
    } catch {
      /* ban luu hong -> tinh lai */
    }
  }
  const data = await tinh();
  const goi = { ngay: homNay, tinh_luc: nowVN(), tinh_ms: Date.now(), tinh_boi: nguoi, data };
  await db
    .prepare(
      `INSERT INTO precomputed_cache (key, payload, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
    )
    .bind(key, JSON.stringify(goi))
    .run();
  return { ...data, tinh_luc: goi.tinh_luc, tinh_boi: nguoi };
}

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
  for (const loai of ["hen-lich-120", "kpi"]) {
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
    const viTri = await thuLaiKhiQuaTai(() => cachedReport(db, buildReportKey("bao-cao-thang/ktv-vi-tri", { thang: ky.thang }, scope), ["cases"], async () => {
      const { results } = await db
        .prepare(
          `SELECT c.ky_thuat_vien AS ktv, c.khu_vuc, COALESCE(NULLIF(c.tinh, ''), c.tinh_moi) AS tinh, COUNT(*) AS so_ca
           FROM case_hieu_luc c
           WHERE c.archived_at IS NULL AND c.huy_bo_at IS NULL AND c.thoi_gian_cskh_tiep_nhan >= ? AND c.thoi_gian_cskh_tiep_nhan < ?
             AND c.ky_thuat_vien IS NOT NULL${loc.sql}
           GROUP BY c.ky_thuat_vien, c.khu_vuc, 3`,
        )
        .bind(ky.start, ky.end, ...loc.binds)
        .all<{ ktv: string; khu_vuc: string | null; tinh: string | null; so_ca: number }>();
      return results;
    }));

    // (3) Chi tiet ca bi tinh loi 120' = dung tap dem cot "vi_pham_120p" (survey.ts khoi 3): ca tiep nhan trong thang, co nghi ngo
    // 120', dong vi_pham "Loi 120 phut" MOI NHAT cua ca da xac nhan (QC chot loi, hoac QC chua xet ma CSKH ket luan khac "Khong loi").
    const loi = await thuLaiKhiQuaTai(() => cachedReport(db, buildReportKey("bao-cao-thang/loi-120-v1", { thang: ky.thang }, scope), [...DOMAINS_120], async () => {
      const { results } = await db
        .prepare(
          `SELECT c.id, c.khach_hang, c.tinh, c.tinh_moi, c.khu_vuc, c.ky_thuat_vien, c.ktv_trien_khai, c.thoi_gian_cskh_tiep_nhan,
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
      const ma = extractMaKtv(r.nhom.split("\u001f")[1] ?? "");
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
    const nganh = await thuLaiKhiQuaTai(() => cachedReport(db, buildReportKey("dashboard/bao-cao-nganh-v2", { tu_ngay: ky.start, den_ngay: ky.end }, scope), ["cases"], () =>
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
    const survey = await thuLaiKhiQuaTai(() => docSurveyBaoCaoThang(db, "khu_vuc", ky.thang, scope));

    // Giai trinh ton: so chot 17:30 moi ngay trong thang + ngay loai tru (Admin them) - giong GET /cases/giai-trinh-daily-trend.
    const lastDay = new Date(Date.parse(`${ky.end}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const scopeLog = khuVucWhereClause(scope, "khu_vuc");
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

export default baoCaoThang;
