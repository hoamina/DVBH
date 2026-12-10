/**
 * Tach rieng khoi routes/dashboard.ts (2026-08-01) de lib/dailySnapshot.ts co the goi truc tiep
 * computeDashboardKpis/computeDashboardPivot khi tinh "Bao cao ngay 08:00" ma KHONG tao import cycle
 * (routes/dashboard.ts da import tu lib/dailySnapshot.ts de doc snapshot - neu lib/dailySnapshot.ts
 * quay lai import tu routes/dashboard.ts se thanh vong lap). File nay la lib thuan (khong import gi
 * tu routes/*), dung chung cho ca routes/dashboard.ts (route /kpis, /pivot - duong live/fallback) lan
 * lib/dailySnapshot.ts (duong dong bang 08:00).
 */
import { nhomCaExpr } from "./phanLoaiCa";
import { ktvHienThiSql } from "./ktvHienThi";
import { khuVucWhereClause } from "../middleware/scopeByKhuVuc";
import { khuVucAdHocClause, khuVucReportExclusionClause, multiValueAdHocClause, CURRENT_MONTH_VALUE, dimGroupExpr, diaGioiLoc } from "./filterParams";

// Bo loc dung chung cho cac bao cao Dashboard (kpis/pivot) - PHIEN BAN KHONG PHU THUOC Context, khac
// parseFilterParams(c) trong lib/filterParams.ts, vi cac ham computeXxx phai goi lai duoc tu snapshot
// job (chi co db + params object thuan + scope, khong co Context).
export interface DashboardFilterParams {
  khu_vuc?: string;
  hang?: string;
  thang?: string;
  // CHOT 2026-08-12: bo loc "Model" (nhom_san_pham) o the "Tong quan" - ap dung dong thoi cho KPI
  // tong ("Filter tong") lan "Bang pivot phan tich da chieu" (ca 2 deu dung chung
  // buildDashboardFilterClause ben duoi).
  nhom_san_pham?: string;
  // 2026-11-20 (chu he thong): loc "Ngành" chon nhieu (gia tri noi "|") - cot nganh co idx_case_nganh nhung loc nay chi thu hep
  // tap ca da lay theo thang/tuan, khong doc them dong.
  nganh?: string;
  tu_ngay?: string;
  den_ngay?: string;
  // Index signature bat buoc de truyen truc tiep vao buildReportKey() (Record<string, string |
  // undefined>) khi bien da duoc gan kieu ten (interface) thay vi object literal - xem lib/reportCache.ts.
  [key: string]: string | undefined;
}

// Nguon FROM cho case_dvbh, da loc SAN theo dieu kien "thang hien tai HOAC con ton" bang UNION ALL
// 2 nhanh, MOI nhanh ep dung 1 index chon loc rieng qua INDEXED BY - CHOT 2026-07-30 sau khi phat
// hien bug hieu nang nghiem trong: viet dieu kien nay duoi dang 1 cau WHERE co OR (ban cu, xem git
// history) khien SQLite/D1 CHON SAI index (idx_case_huy_bo_at - gan nhu khong chon loc, huy_bo_at
// IS NULL khop ~96% bang) thay vi 2 index rat chon loc co san (idx_case_ton cho ca con ton,
// idx_case_hoan_thanh_not_null cho khoang ngay thang nay) - EXPLAIN QUERY PLAN xac nhan dung index
// sai, va do that tren production: 1 truy van dai dien giam tu 74,510 dong doc con 28,035 (~62%)
// sau khi tach UNION ALL + INDEXED BY (test them voi GROUP BY: 99,043 -> 52,579, ~47%). Ket qua
// CUOI CUNG giong het truoc (cung 1 tap dong), chi khac duong doc - AN TOAN doi voi moi noi goi.
// "archived_at"/"huy_bo_at" da loc SAN NGAY BEN TRONG day, khong con nam trong WHERE con lai nua.
function currentMonthOrOpenSource(alias: string): string {
  return `(
    SELECT * FROM case_dvbh INDEXED BY idx_case_ton
      WHERE thoi_gian_hoan_thanh IS NULL AND archived_at IS NULL AND huy_bo_at IS NULL
    UNION ALL
    SELECT * FROM case_dvbh INDEXED BY idx_case_hoan_thanh_not_null
      WHERE thoi_gian_hoan_thanh >= date('now','start of month') AND thoi_gian_hoan_thanh < date('now','start of month','+1 month')
        AND archived_at IS NULL AND huy_bo_at IS NULL
  ) ${alias}`;
}

export function buildDashboardFilterClause(params: DashboardFilterParams, scope: string[] | null, prefix = ""): { from: string; sql: string; binds: unknown[] } {
  const alias = prefix ? prefix.slice(0, -1) : "case_dvbh";
  const scopeClause = khuVucWhereClause(scope, `${prefix}khu_vuc`);
  const binds: unknown[] = [...scopeClause.binds];
  let sql = scopeClause.sql;

  const khuVucClause = khuVucAdHocClause(`${prefix}khu_vuc`, params.khu_vuc);
  sql += khuVucClause.sql;
  binds.push(...khuVucClause.binds);

  const exclusionClause = khuVucReportExclusionClause(`${prefix}khu_vuc`);
  sql += exclusionClause.sql;
  binds.push(...exclusionClause.binds);

  // Hang / Model chon nhieu (2026-11-20, v1.645): gia tri noi "|"; 1 gia tri van ra "= ?" nhu cu (link / bo loc da luu khong doi).
  const hangClause = multiValueAdHocClause(`${prefix}hang`, params.hang);
  sql += hangClause.sql;
  binds.push(...hangClause.binds);

  const modelClause = multiValueAdHocClause(`${prefix}nhom_san_pham`, params.nhom_san_pham);
  sql += modelClause.sql;
  binds.push(...modelClause.binds);

  const nganhClause = multiValueAdHocClause(`${prefix}nganh`, params.nganh);
  sql += nganhClause.sql;
  binds.push(...nganhClause.binds);

  // Doi strftime('%Y-%m', cot) = ... sang dang RANGE (>=, <) de planner dung duoc index tren
  // thoi_gian_hoan_thanh thay vi phai quet toan bo case_dvbh (strftime la expression tren cot nen
  // khong dung duoc index - xem migration 0007 idx_case_hoan_thanh_not_null va migration 0001
  // idx_case_ton). So sanh chuoi ISO 'YYYY-MM-DD HH:MM:SS' >= 'YYYY-MM-01' va < 'YYYY-MM-01' (thang
  // ke tiep) tuong duong so thang, giu nguyen ngu nghia. 'now' trong SQLite la UTC nen range cung
  // tinh theo UTC, khop voi ban goc strftime('%Y-%m','now').
  // Chot 2026-07-24: BAT BUOC luon gioi han theo 1 thang (khong con nhanh "khong chon = toan thoi
  // gian") - "thang" rong/thieu mac dinh ve CURRENT_MONTH_VALUE ngay o day, phong truong hop 1 loi
  // goi API truc tiep khong kem "thang" (FE luon gui san, day la lop phong ve thu 2).
  const thang = params.thang || CURRENT_MONTH_VALUE;
  if (params.tu_ngay && params.den_ngay) {
    sql = ` AND ${prefix}archived_at IS NULL AND ${prefix}huy_bo_at IS NULL${sql}`;
    sql += ` AND ${prefix}thoi_gian_hoan_thanh >= ? AND ${prefix}thoi_gian_hoan_thanh < ?`;
    binds.push(params.tu_ngay, params.den_ngay);
    return { from: prefix ? `case_dvbh ${alias}` : "case_dvbh", sql, binds };
  }
  if (thang === CURRENT_MONTH_VALUE) {
    return { from: currentMonthOrOpenSource(alias), sql, binds };
  }

  const from = prefix ? `case_dvbh ${alias}` : "case_dvbh";
  sql = ` AND ${prefix}archived_at IS NULL AND ${prefix}huy_bo_at IS NULL${sql}`;
  sql += ` AND ${prefix}thoi_gian_hoan_thanh >= ? || '-01' AND ${prefix}thoi_gian_hoan_thanh < date(? || '-01', '+1 month')`;
  binds.push(thang, thang);
  return { from, sql, binds };
}

// SLA MOI (khong loai tru, chot 2026-11-20): dung_han_klt = gio tu luc tiep nhan -> dong ca so voi moc "SLA (giờ)" Odoo
// (18/30/42/90h), pipeline auto qs gui; ca KHONG co moc (QuickSight / Odoo cu / Odoo khong co SLA) -> dung_han_klt NULL
// -> lui ve dung_han CU. Gio xu ly moi = so_gio_xu_ly_klt, thieu thi lui ve so_gio_xu_ly. Cung mau so voi SLA cu
// (tinh_vao_kpi = 1). Bao cao SLA moi chi co nghia tu 11/2026 (frontend chan ky truoc).
export const DUNG_HAN_MOI_EXPR = "COALESCE(dung_han_klt, dung_han)";
export const GIO_XU_LY_MOI_EXPR = "COALESCE(so_gio_xu_ly_klt, so_gio_xu_ly)";

export const GIO_HOP_LE_MOI = `tinh_vao_kpi = 1 AND thoi_gian_hoan_thanh IS NOT NULL AND ${GIO_XU_LY_MOI_EXPR} >= 0 AND ${GIO_XU_LY_MOI_EXPR} < 8760`;

export interface TrendRow {
  [key: string]: unknown;
}

export interface DashboardKpisPayload {
  total: number;
  hoanThanh: number;
  ton: number;
  tonDaGiaiTrinh: number;
  nghiNgo: number;
  xacNhan: number;
  tySla: number;
  ty24h: number;
  tySlaMoi: number;
  ty24hMoi: number;
  tyGiaiTrinh: number;
  tyViPham: number;
  tyDaKhaoSat: number;
}

// Tach rieng phan tinh toan cua /kpis (khong goi truc tiep tu route) de dung chung cho ca
// compute-on-miss (cachedReport, duong fallback filter khac mac dinh) va "Bao cao ngay 08:00"
// (lib/dailySnapshot.ts, duong mac dinh - xem YEU_CAU_BAO_CAO_TINH_SAN.md).
export async function computeDashboardKpis(db: D1Database, params: DashboardFilterParams, scope: string[] | null): Promise<DashboardKpisPayload> {
  const { from, sql, binds } = buildDashboardFilterClause(params, scope);
  const { from: fromC, sql: sqlC, binds: bindsC } = buildDashboardFilterClause(params, scope, "c.");

  const base = await db.prepare(
    `SELECT
      SUM(CASE WHEN tien_do_hoan_thanh IN ('Hoàn thành XLSC', 'Không hoàn thành XLSC') THEN 1 ELSE 0 END) as total,
      SUM(CASE WHEN tinh_vao_kpi = 1 AND tien_do_hoan_thanh = 'Hoàn thành XLSC' THEN 1 ELSE 0 END) as hoan_thanh,
      SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han = 'Đúng hạn' THEN 1 ELSE 0 END) as dung_han_count,
      SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han IS NOT NULL THEN 1 ELSE 0 END) as dung_han_tinh,
      SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket = '0. Dưới 24h' THEN 1 ELSE 0 END) as duoi_24h_count,
      SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket IS NOT NULL THEN 1 ELSE 0 END) as co_tinh_24h,
      SUM(CASE WHEN tinh_vao_kpi = 1 AND ${DUNG_HAN_MOI_EXPR} = 'Đúng hạn' THEN 1 ELSE 0 END) as dung_han_moi_count,
      SUM(CASE WHEN tinh_vao_kpi = 1 AND ${DUNG_HAN_MOI_EXPR} IS NOT NULL THEN 1 ELSE 0 END) as dung_han_moi_tinh,
      SUM(CASE WHEN ${GIO_HOP_LE_MOI} AND ${GIO_XU_LY_MOI_EXPR} < 24 THEN 1 ELSE 0 END) as duoi_24h_moi,
      SUM(CASE WHEN ${GIO_HOP_LE_MOI} THEN 1 ELSE 0 END) as co_tinh_gio_moi,
      SUM(CASE WHEN thoi_gian_hoan_thanh IS NULL THEN 1 ELSE 0 END) as ton,
      SUM(loi_120p + loi_qua_han_24h + loi_lo_ke_hoach + loi_kh_hen_lai) as nghi_ngo
    FROM ${from} WHERE 1=1${sql}`,
  )
    .bind(...binds)
    .first<Record<string, number>>();

  const tonDaGiaiTrinh = await db.prepare(
    `SELECT COUNT(*) as n FROM ${fromC}
     WHERE c.thoi_gian_hoan_thanh IS NULL AND EXISTS (SELECT 1 FROM giai_trinh g WHERE g.case_id = c.id)${sqlC}`,
  )
    .bind(...bindsC)
    .first<{ n: number }>();

  const xacNhan = await db.prepare(
    `SELECT COUNT(*) as n FROM vi_pham v
     INNER JOIN ${fromC} ON c.id = v.case_id
     WHERE COALESCE(v.chot_bo_cap_2, CASE WHEN v.ket_qua_cap_1 != 'Khong loi' THEN 1 ELSE 0 END) = 1
       ${sqlC}`,
  )
    .bind(...bindsC)
    .first<{ n: number }>();

  // Da khao sat = so luot co nghi ngo da co ket qua goi ghi nhan (bat ke ket luan Loi/Khong loi),
  // tuc la so dong vi_pham da ton tai cho case trong pham vi loc - khac tyViPham (chi tinh loi da xac nhan).
  const daKhaoSat = await db.prepare(
    `SELECT COUNT(*) as n FROM vi_pham v
     INNER JOIN ${fromC} ON c.id = v.case_id
     WHERE 1=1${sqlC}`,
  )
    .bind(...bindsC)
    .first<{ n: number }>();

  const total = base?.total ?? 0;
  const ton = base?.ton ?? 0;
  const nghiNgo = base?.nghi_ngo ?? 0;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

  return {
    total,
    hoanThanh: base?.hoan_thanh ?? 0,
    ton,
    tonDaGiaiTrinh: tonDaGiaiTrinh?.n ?? 0,
    nghiNgo,
    xacNhan: xacNhan?.n ?? 0,
    tySla: pct(base?.dung_han_count ?? 0, base?.dung_han_tinh ?? 0),
    ty24h: pct(base?.duoi_24h_count ?? 0, base?.co_tinh_24h ?? 0),
    tySlaMoi: pct(base?.dung_han_moi_count ?? 0, base?.dung_han_moi_tinh ?? 0),
    ty24hMoi: pct(base?.duoi_24h_moi ?? 0, base?.co_tinh_gio_moi ?? 0),
    tyGiaiTrinh: pct(tonDaGiaiTrinh?.n ?? 0, ton),
    tyViPham: pct(xacNhan?.n ?? 0, nghiNgo),
    tyDaKhaoSat: pct(daKhaoSat?.n ?? 0, nghiNgo),
  };
}

// v1.736: "<KTV cap 2> [ma tram]" thay cho chi ten KTV cap 2 (lib/ktvHienThi.ts).
export const PIVOT_KTV_TRIEN_KHAI_EXPR = ktvHienThiSql("");

export const PIVOT_DIMS: Record<string, string> = {
  khu_vuc: "khu_vuc",
  tinh: "tinh",
  doi_tac: "doi_tac",
  hang: "hang",
  ky_thuat_vien: "ky_thuat_vien",
  nhom_yeu_cau: "nhom_yeu_cau",
};

// Tach rieng phan tinh toan cua /pivot - dung chung cho compute-on-miss (fallback) va "Bao cao ngay
// 08:00" (dailySnapshot.ts tinh san CA 5 dim). "dimKey" da duoc route validate qua PIVOT_DIMS truoc
// khi goi - mac dinh "khu_vuc" neu khong hop le.
export async function computeDashboardPivot(
  db: D1Database,
  params: DashboardFilterParams & { dimKey?: string; dg_loc?: string },
  scope: string[] | null,
): Promise<{ rows: TrendRow[] }> {
  // "tinh" -> cap tho (tinh, tinh_moi), frontend gom theo che do "Dia gioi cu / moi" (filterParams.ts dimGroupExpr).
  // "ky_thuat_vien" (CHOT 2026-10-22, chu he thong): nhom theo KTV TRIEN KHAI - tram nhieu nguoi (vd "(bhptdv.mn) Tram Ho Chi
  // Minh") tach ra tung KTV thuc su xu ly (case_dvbh.ktv_trien_khai, migration 0135, chi ca Odoo); ca khong co thi giu tram.
  const dim =
    params.dimKey === "ky_thuat_vien"
      ? PIVOT_KTV_TRIEN_KHAI_EXPR
      : dimGroupExpr(PIVOT_DIMS[params.dimKey ?? "khu_vuc"] ?? "khu_vuc", "");
  const filter = buildDashboardFilterClause(params, scope);
  const { from } = filter;
  // Loc phu Tinh (dg_loc, cot khong prefix - FROM khong dat alias o day).
  const tinhLoc = diaGioiLoc(params.dg_loc, "");
  const sql = filter.sql + tinhLoc.sql;
  const binds = [...filter.binds, ...tinhLoc.binds];
  // Station-level rows are only requested for local PH grouping. Keep normal KTV ranking unchanged.
  const byStation = params.dimKey === "ky_thuat_vien" && params.theo_tram === "1";
  const stationSelect = byStation ? ", ky_thuat_vien AS tram" : "";
  const stationGroup = byStation ? ", ky_thuat_vien" : "";
  const gioHopLe = "tinh_vao_kpi = 1 AND thoi_gian_hoan_thanh IS NOT NULL AND so_gio_xu_ly >= 0 AND so_gio_xu_ly < 8760";
  const slaHours = [8, 24, 48, 72, 168].map((h) => `SUM(CASE WHEN ${gioHopLe} AND so_gio_xu_ly <= ${h} THEN 1 ELSE 0 END) AS sla_${h}h`).join(", ");
  const slaHoursMoi = [8, 24, 48, 72, 168].map((h) => `SUM(CASE WHEN ${GIO_HOP_LE_MOI} AND ${GIO_XU_LY_MOI_EXPR} <= ${h} THEN 1 ELSE 0 END) AS sla_${h}h_moi`).join(", ");

  const { results } = await db.prepare(
    `SELECT ${dim} as nhom${stationSelect},
       ${slaHours},
       SUM(CASE WHEN ${gioHopLe} THEN 1 ELSE 0 END) AS co_tinh_gio,
       SUM(CASE WHEN tien_do_hoan_thanh IN ('Hoàn thành XLSC', 'Không hoàn thành XLSC') THEN 1 ELSE 0 END) as total,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND tien_do_hoan_thanh = 'Hoàn thành XLSC' THEN 1 ELSE 0 END) as ht_tinh_kpi,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han = 'Đúng hạn' THEN 1 ELSE 0 END) as sla_ok,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han IS NOT NULL THEN 1 ELSE 0 END) as dung_han_tinh,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket = '0. Dưới 24h' THEN 1 ELSE 0 END) as duoi_24h_count,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket IS NOT NULL THEN 1 ELSE 0 END) as co_tinh_24h,
       SUM(loi_120p + loi_qua_han_24h + loi_lo_ke_hoach + loi_kh_hen_lai) as nghi_ngo,
       SUM(loi_120p) as loi_120p, SUM(loi_qua_han_24h) as loi_qua_han_24h,
       SUM(loi_lo_ke_hoach) as loi_lo_ke_hoach, SUM(loi_kh_hen_lai) as loi_kh_hen_lai,
       ${slaHoursMoi},
       SUM(CASE WHEN ${GIO_HOP_LE_MOI} THEN 1 ELSE 0 END) AS co_tinh_gio_moi,
       SUM(CASE WHEN ${GIO_HOP_LE_MOI} AND ${GIO_XU_LY_MOI_EXPR} < 24 THEN 1 ELSE 0 END) AS duoi_24h_moi,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND ${DUNG_HAN_MOI_EXPR} = 'Đúng hạn' THEN 1 ELSE 0 END) as sla_ok_moi,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND ${DUNG_HAN_MOI_EXPR} IS NOT NULL THEN 1 ELSE 0 END) as dung_han_tinh_moi,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han_klt IS NOT NULL THEN 1 ELSE 0 END) as co_moc_odoo,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han = 'Đúng hạn' AND dung_han_klt = 'Quá hạn' THEN 1 ELSE 0 END) as cu_dh_moi_qh,
       SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han = 'Quá hạn' AND dung_han_klt = 'Đúng hạn' THEN 1 ELSE 0 END) as cu_qh_moi_dh,
       SUM(CASE WHEN ${gioHopLe} THEN so_gio_xu_ly ELSE 0 END) AS tong_gio,
       SUM(CASE WHEN ${GIO_HOP_LE_MOI} THEN ${GIO_XU_LY_MOI_EXPR} ELSE 0 END) AS tong_gio_moi
     FROM ${from} WHERE ${dim} IS NOT NULL${sql}
     GROUP BY ${dim}${stationGroup}
     ORDER BY total DESC`,
  )
    .bind(...binds)
    .all<TrendRow>();

  return { rows: results };
}

// ======================= BAO CAO DUNG HAN TUAN / THANG THEO NGANH (2026-11-20, chu he thong) =======================
// Nhom "đối tác KRF" (chu he thong): Đối tác chua KAROFI / KORIHOME / LIVOTEC / NSKX / PURASTAR / SIMPLE HOME; con lai (3T, ECOM,
// B2B-..., MINH THÀNH, KHO ĐMX, trong) = "Hãng khác". UPPER chi doi chu ASCII - cac ten nay khong dau nen du.
export const DOI_TAC_KRF_EXPR = `(${["KAROFI", "KORIHOME", "LIVOTEC", "NSKX", "PURASTAR", "SIMPLE HOME", "SIMPE HOME"]
  .map((t) => `UPPER(COALESCE(doi_tac, '')) LIKE '%${t}%'`)
  .join(" OR ")})`;

// Khoa cache dung chung (Tong quat + Bao cao thang). v3 (2026-12-05): them cot nhom_ca (luat chung lib/phanLoaiCa.ts).
export const BAO_CAO_NGANH_KEY = "dashboard/bao-cao-nganh-v3";

export interface BaoCaoNganhNhom {
  nganh: string;
  khu_vuc: string;
  hang: string;
  krf: number;
  /** 'B2B' | 'ĐMX' | 'KRF' | 'Nước khác' - luat chung, frontend chi dung tu ky 12/2026 (MOC_LUAT_NHOM_CA); ky cu dung "krf". */
  nhom_ca: string;
  ca_dong: number;
  d24_cu: number;
  m24_cu: number;
  d24_moi: number;
  m24_moi: number;
  sla_ok: number;
  sla_tinh: number;
  sla_ok_moi: number;
  sla_tinh_moi: number;
  tong_gio: number;
  co_gio: number;
  tong_gio_moi: number;
  co_gio_moi: number;
}

/** Ca DONG trong [tuNgay, denNgay) (ngay hoan thanh), gop theo (Ngành, Hãng goc, nhom KRF) - viet hoa Hãng o trinh duyet (UPPER cua
 * SQLite khong doi chu co dau: "Hãng khác" -> "HãNG KHáC"). 1 lan doc / ky, bo loc Ngành / Hãng
 * lam o trinh duyet (khong goi lai server). Cung dinh nghia Tong quat: 24h cu = bucket CRM, 24h moi = gio khong loai tru < 24; SLA cu
 * / moi nhu the KPI; RTAT = gio xu ly TB (ca tinh KPI, gio hop le 0-8760). nhom_ca = B2B / ĐMX / KRF / Nước khác (lib/phanLoaiCa.ts). */
export async function computeBaoCaoNganh(db: D1Database, tuNgay: string, denNgay: string, scope: string[] | null): Promise<{ nhom: BaoCaoNganhNhom[] }> {
  const { from, sql, binds } = buildDashboardFilterClause({ tu_ngay: tuNgay, den_ngay: denNgay }, scope);
  const gioHopLe = "tinh_vao_kpi = 1 AND thoi_gian_hoan_thanh IS NOT NULL AND so_gio_xu_ly >= 0 AND so_gio_xu_ly < 8760";
  const { results } = await db
    .prepare(
      `SELECT COALESCE(TRIM(nganh), '') AS nganh, TRIM(COALESCE(hang, '')) AS hang, COALESCE(khu_vuc, '') AS khu_vuc, CASE WHEN ${DOI_TAC_KRF_EXPR} THEN 1 ELSE 0 END AS krf,
         ${nhomCaExpr()} AS nhom_ca,
         SUM(CASE WHEN tinh_vao_kpi = 1 THEN 1 ELSE 0 END) AS ca_dong,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket = '0. Dưới 24h' THEN 1 ELSE 0 END) AS d24_cu,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket IS NOT NULL THEN 1 ELSE 0 END) AS m24_cu,
         SUM(CASE WHEN ${GIO_HOP_LE_MOI} AND ${GIO_XU_LY_MOI_EXPR} < 24 THEN 1 ELSE 0 END) AS d24_moi,
         SUM(CASE WHEN ${GIO_HOP_LE_MOI} THEN 1 ELSE 0 END) AS m24_moi,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han = 'Đúng hạn' THEN 1 ELSE 0 END) AS sla_ok,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han IS NOT NULL THEN 1 ELSE 0 END) AS sla_tinh,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND ${DUNG_HAN_MOI_EXPR} = 'Đúng hạn' THEN 1 ELSE 0 END) AS sla_ok_moi,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND ${DUNG_HAN_MOI_EXPR} IS NOT NULL THEN 1 ELSE 0 END) AS sla_tinh_moi,
         SUM(CASE WHEN ${gioHopLe} THEN so_gio_xu_ly ELSE 0 END) AS tong_gio,
         SUM(CASE WHEN ${gioHopLe} THEN 1 ELSE 0 END) AS co_gio,
         SUM(CASE WHEN ${GIO_HOP_LE_MOI} THEN ${GIO_XU_LY_MOI_EXPR} ELSE 0 END) AS tong_gio_moi,
         SUM(CASE WHEN ${GIO_HOP_LE_MOI} THEN 1 ELSE 0 END) AS co_gio_moi
       FROM ${from} WHERE 1=1${sql}
       GROUP BY 1, 2, 3, 4, 5`,
    )
    .bind(...binds)
    .all<BaoCaoNganhNhom>();
  return { nhom: results };
}

