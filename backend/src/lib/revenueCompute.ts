/**
 * Tach rieng khoi routes/revenue.ts (2026-08-01) - cung ly do voi lib/dashboardCompute.ts: lib/
 * dailySnapshot.ts can goi truc tiep cac ham tinh doanh thu khi tinh "Bao cao ngay 08:00" ma khong
 * tao import cycle voi routes/revenue.ts (routes/revenue.ts se import nguoc lai lib/dailySnapshot.ts
 * de doc snapshot cho duong mac dinh). File nay la lib thuan, khong import gi tu routes/*.
 */
import { khuVucWhereClause } from "../middleware/scopeByKhuVuc";
import { khuVucAdHocClause, khuVucReportExclusionClause, multiValueAdHocClause, CURRENT_MONTH_VALUE } from "./filterParams";
import { kpiEligibleClause } from "./kpiEligible";
import { ktvHienThiSql } from "./ktvHienThi";

const REVENUE_EXPR = "COALESCE(dt_san_pham,0) + COALESCE(dt_linh_kien,0) + COALESCE(dt_dich_vu,0)";
// 2026-10-09: so ca PHAT SINH doanh thu (> 0) - cho cot "% Upsale" (= so_ca_co_dt / so_ca, so_ca da la ca Hoan thanh
// XLSC tinh KPI) va "Gia tri TB don" (= doanh_thu / so_ca_co_dt) o bang theo tinh / KTV.
const CO_DT_EXPR = `SUM(CASE WHEN (${REVENUE_EXPR}) > 0 THEN 1 ELSE 0 END)`;

// Doanh thu chi tinh ca "tinh vao KPI" - xem giai thich chi tiet trong lib/kpiEligible.ts. Truoc
// day route nay KHONG loc gi ca, gay lech ~161 trieu (tren tong ~2.8 ty) so voi cach tinh dung.
// Moi cau doanh thu deu loc 1 thang (buildRevenueFilterClause) -> bat theoThang (xem kpiEligible.ts).
const KPI_ELIGIBLE_CLAUSE = kpiEligibleClause("", true);

// Cac dim hop le cho GET /revenue?dim=... - CHOT 2026-08-01: them "ky_thuat_vien" (thay the hoan
// toan bang "Doanh thu theo Giam sat" cu, xem computeRevenueGiamSat da bi go bo).
// v1.736: KTV = "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts).
const KTV_EXPR = ktvHienThiSql("");
const REVENUE_DIMS: Record<string, string> = { khu_vuc: "khu_vuc", hang: "hang", ky_thuat_vien: KTV_EXPR };

// Bo loc dung chung cho cac bao cao Revenue - PHIEN BAN KHONG PHU THUOC Context, khac
// parseFilterParams(c) trong lib/filterParams.ts, vi cac ham computeXxx ben duoi phai goi lai duoc
// tu snapshot job (chi co db + params object thuan + scope, khong co Context).
export interface RevenueFilterParams {
  khu_vuc?: string;
  hang?: string;
  thang?: string;
}

export function buildRevenueFilterClause(params: RevenueFilterParams, scope: string[] | null, prefix = ""): { sql: string; binds: unknown[] } {
  const scopeClause = khuVucWhereClause(scope, `${prefix}khu_vuc`);
  const binds: unknown[] = [...scopeClause.binds];
  let sql = ` AND ${prefix}archived_at IS NULL AND ${prefix}huy_bo_at IS NULL${scopeClause.sql}`;

  const khuVucClause = khuVucAdHocClause(`${prefix}khu_vuc`, params.khu_vuc);
  sql += khuVucClause.sql;
  binds.push(...khuVucClause.binds);

  const exclusionClause = khuVucReportExclusionClause(`${prefix}khu_vuc`);
  sql += exclusionClause.sql;
  binds.push(...exclusionClause.binds);

  // Hang chon nhieu (2026-11-20, v1.645): gia tri noi "|", 1 gia tri van "= ?" nhu cu.
  const hangClause = multiValueAdHocClause(`${prefix}hang`, params.hang);
  sql += hangClause.sql;
  binds.push(...hangClause.binds);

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
  if (thang === CURRENT_MONTH_VALUE) {
    sql += ` AND ((${prefix}thoi_gian_hoan_thanh >= date('now','start of month') AND ${prefix}thoi_gian_hoan_thanh < date('now','start of month','+1 month')) OR ${prefix}thoi_gian_hoan_thanh IS NULL)`;
  } else {
    sql += ` AND ${prefix}thoi_gian_hoan_thanh >= ? || '-01' AND ${prefix}thoi_gian_hoan_thanh < date(? || '-01', '+1 month')`;
    binds.push(thang, thang);
  }

  return { sql, binds };
}

// Tach rieng phan tinh toan cua GET / - dung chung cho compute-on-miss (fallback) va "Bao cao ngay
// 08:00" (lib/dailySnapshot.ts).
export async function computeRevenue(
  db: D1Database,
  params: RevenueFilterParams & { dim?: string },
  scope: string[] | null,
): Promise<{ totals: unknown; byDim: unknown[] }> {
  const { sql, binds } = buildRevenueFilterClause(params, scope);

  // 2026-10-09: "ky_thuat_vien_tinh" = KTV x tinh (cho bo loc Tinh cua bang "Doanh thu theo KTV"). 2026-10-10: tra CA
  // cap tho (tinh = tinh cu, tinh_moi) - frontend chuan hoa ten + gom theo che do "Dia gioi cu / moi" (lib/diaGioi.ts).
  // Khong co trong snapshot 08:00 -> luon qua cachedReport.
  if (params.dim === "ky_thuat_vien_tinh") {
    const { results } = await db.prepare(
      `SELECT ${KTV_EXPR} as nhom, tinh, tinh_moi, COUNT(*) as so_ca, ${CO_DT_EXPR} as so_ca_co_dt, SUM(${REVENUE_EXPR}) as doanh_thu
       FROM case_hieu_luc WHERE ky_thuat_vien IS NOT NULL AND ${KPI_ELIGIBLE_CLAUSE}${sql}
       GROUP BY 1, tinh, tinh_moi`,
    )
      .bind(...binds)
      .all();
    return { totals: null, byDim: results };
  }

  // 2026-10-09: "tinh" = bao cao "Doanh thu theo tinh" - MOI ca (ke ca chua gan KTV). 2026-10-10: nhom theo cap tho
  // (tinh cu, tinh_moi) - frontend chuan hoa + gom theo che do cu/moi.
  if (params.dim === "tinh") {
    const { results } = await db.prepare(
      `SELECT tinh, tinh_moi, COUNT(*) as so_ca, ${CO_DT_EXPR} as so_ca_co_dt, SUM(${REVENUE_EXPR}) as doanh_thu
       FROM case_hieu_luc WHERE ${KPI_ELIGIBLE_CLAUSE}${sql}
       GROUP BY tinh, tinh_moi`,
    )
      .bind(...binds)
      .all();
    return { totals: null, byDim: results };
  }

  const dim = REVENUE_DIMS[params.dim ?? "khu_vuc"] ?? "khu_vuc";

  const totals = await db.prepare(
    `SELECT SUM(${REVENUE_EXPR}) as tong,
       SUM(COALESCE(dt_san_pham,0)) as dt_san_pham,
       SUM(COALESCE(dt_linh_kien,0)) as dt_linh_kien,
       SUM(COALESCE(dt_dich_vu,0)) as dt_dich_vu
     FROM case_hieu_luc WHERE ${KPI_ELIGIBLE_CLAUSE}${sql}`,
  )
    .bind(...binds)
    .first();

  const { results } = await db.prepare(
    `SELECT ${dim} as nhom, COUNT(*) as so_ca, ${CO_DT_EXPR} as so_ca_co_dt, SUM(${REVENUE_EXPR}) as doanh_thu
     FROM case_hieu_luc WHERE ${dim} IS NOT NULL AND ${KPI_ELIGIBLE_CLAUSE}${sql}
     GROUP BY 1 ORDER BY doanh_thu DESC`,
  )
    .bind(...binds)
    .all();

  return { totals, byDim: results };
}

