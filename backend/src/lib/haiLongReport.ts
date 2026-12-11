import { buildDashboardFilterClause } from "./dashboardCompute";
import { ktvHienThiSql } from "./ktvHienThi";

/*
 * "Báo cáo hài lòng" (tab trong Tổng quan, v1.787, chu he thong 2026-12-11: "thêm bc hài lòng" - theo vung, theo KTV / tram, ly do
 * khong hai long, xu huong; moi nuoc theo nuoc dang xem). Nguon: case_khao_sat_hai_long_odoo (khao sat Odoo, migration 0156) JOIN
 * case_dvbh theo id - FROM case_dvbh di qua D1 boc pham vi (lib/phamVi.ts) nen tu loc dung nuoc dang xem + khu vuc nguoi xem.
 * Ky tinh theo NGAY DONG CA (c.thoi_gian_hoan_thanh) - giong khoi "hai_long" cua cong App Muc tieu (lib/mucTieu.ts).
 * Muc danh gia: 5 muc that (MUC_DA_KHAO_SAT) = mau so; "Hai long" = hai_long + rat_hai_long (chot 2026-12-11, khong gom binh_thuong);
 * 2 ma "khong khao sat duoc" (kh_khong_danh_gia, kh_khong_lam_viec_truc_tiep) dem rieng, khong vao ty le.
 */

export const HAI_LONG_REPORT_KEY = "dashboard/hai-long";

export interface HaiLongDong {
  ngay: string;
  khu_vuc: string;
  nhan: string;
  tram: string;
  ktv: string;
  muc: string;
  ly_do: string;
  so_ca: number;
}
export interface HaiLongCaXau {
  id: string;
  ngay: string;
  khu_vuc: string;
  nhan: string;
  tram: string;
  ktv: string;
  muc: string;
  ly_do: string;
  ghi_chu: string;
}
export interface HaiLongThang {
  thang: string;
  khu_vuc: string;
  nhan: string;
  muc: string;
  so_ca: number;
}
export interface HaiLongPayload {
  dong: HaiLongDong[];
  caKhongHaiLong: HaiLongCaXau[];
  theoThang: HaiLongThang[];
}

const NHAN_SQL = "COALESCE(NULLIF(s.nhan, ''), '')";

/** tu / den: "YYYY-MM-DD" (den KHONG tinh). thang6Tu: ngay dau cua 6 thang gan nhat (cho xu huong theo thang). */
export async function computeHaiLongReport(db: D1Database, tu: string, den: string, thang6Tu: string, scope: string[] | null): Promise<HaiLongPayload> {
  const ky = buildDashboardFilterClause({ tu_ngay: tu, den_ngay: den }, scope, "c.");
  // 3 cau TUAN TU (khong Promise.all - ngan sach D1, CLAUDE.md luat 8). Moi cau chi cham ca dong trong ky (index thoi_gian_hoan_thanh)
  // + 1 lan tra PK bang khao sat moi ca.
  const { results: dong } = await db
    .prepare(
      `SELECT substr(c.thoi_gian_hoan_thanh, 1, 10) AS ngay, COALESCE(c.khu_vuc, '') AS khu_vuc, ${NHAN_SQL} AS nhan,
         COALESCE(c.ky_thuat_vien, '') AS tram, COALESCE(${ktvHienThiSql("c.")}, '') AS ktv,
         COALESCE(s.hai_long, '') AS muc, COALESCE(s.ly_do, '') AS ly_do, COUNT(*) AS so_ca
       FROM ${ky.from} JOIN case_khao_sat_hai_long_odoo s ON s.case_id = c.id
       WHERE 1=1${ky.sql}
       GROUP BY 1, 2, 3, 4, 5, 6, 7`,
    )
    .bind(...ky.binds)
    .all<HaiLongDong>();
  const { results: caKhongHaiLong } = await db
    .prepare(
      `SELECT c.id AS id, substr(c.thoi_gian_hoan_thanh, 1, 10) AS ngay, COALESCE(c.khu_vuc, '') AS khu_vuc, ${NHAN_SQL} AS nhan,
         COALESCE(c.ky_thuat_vien, '') AS tram, COALESCE(${ktvHienThiSql("c.")}, '') AS ktv,
         s.hai_long AS muc, COALESCE(s.ly_do, '') AS ly_do, COALESCE(s.ghi_chu, '') AS ghi_chu
       FROM ${ky.from} JOIN case_khao_sat_hai_long_odoo s ON s.case_id = c.id
       WHERE s.hai_long IN ('khong_hai_long', 'rat_khong_hai_long')${ky.sql}
       ORDER BY c.thoi_gian_hoan_thanh DESC
       LIMIT 2000`,
    )
    .bind(...ky.binds)
    .all<HaiLongCaXau>();
  const ky6 = buildDashboardFilterClause({ tu_ngay: thang6Tu, den_ngay: den }, scope, "c.");
  const { results: theoThang } = await db
    .prepare(
      `SELECT substr(c.thoi_gian_hoan_thanh, 1, 7) AS thang, COALESCE(c.khu_vuc, '') AS khu_vuc, ${NHAN_SQL} AS nhan,
         COALESCE(s.hai_long, '') AS muc, COUNT(*) AS so_ca
       FROM ${ky6.from} JOIN case_khao_sat_hai_long_odoo s ON s.case_id = c.id
       WHERE 1=1${ky6.sql}
       GROUP BY 1, 2, 3, 4`,
    )
    .bind(...ky6.binds)
    .all<HaiLongThang>();
  return { dong, caKhongHaiLong, theoThang };
}
