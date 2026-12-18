import { computeExplanationReasons } from "../lib/explanationReasonReport";
import { phamViLichSuCoKhuVucGoc, danhSachKhuVucTruocKhiTach } from "../lib/nhomTramPh";
import { layGuiBhTheoCa } from "../lib/guiBhCa";
import { Hono } from "hono";
import { layKhuVucQldvbh } from "../lib/khuVucQldvbh";
import { bocPhamVi, chonQuocGia, dbGoc, docPhamVi, hauToPhamVi, phamViCua, quocGiaCua } from "../lib/phamVi";
import { QUOC_GIA_MAC_DINH, locLoaiTruTheoNuoc } from "../lib/quocGia";
import type { Context } from "hono";
import type { Env } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";
import { requireRole } from "../middleware/requireRole";
import { scopeByKhuVuc, khuVucWhereClause } from "../middleware/scopeByKhuVuc";
import { ageExpr, ageFilterClause as ageFilterClauseFor } from "../lib/ageCalc";
import { khuVucAdHocClause, REPORT_DIMS, dimAdHocClause, sharedReportFilters, QLDVBH_FILTER_VALUE, khuVucReportExclusionClause, diaGioiLoc, dimGroupExpr, multiValueAdHocClause } from "../lib/filterParams";
import { getDaDongManifest, getDaDongChunks, getDaDongReasons, getDaDongRowsTuD1 } from "../lib/daDongDayChunks";
import { checkAndConsumeDownloadQuota } from "../lib/r2DownloadRateLimit";
import { findExistingCaseIds, runBatched, logImportHistory } from "../lib/backfillImportProcessor";
import { csvTemplateResponse } from "../lib/csvTemplate";
import {
  latestGiaiTrinhJoin,
  CASE_FILTER_TON,
  CASE_FILTER_TON_AND_CLOSED_RECENTLY,
  caseFilterTonAt0800,
  NEED_GIAI_TRINH_CATEGORIES,
  NEED_LO_KE_HOACH,
  NEED_TAI_GIAI_TRINH,
} from "../lib/needGiaiTrinh";
import { getCaLapDetection, NGUONG_NGAY_LAP } from "./caLap";
import { refreshCaLapPrecompute } from "../lib/caLapRefresh";
import { bumpVersions, getVersionTag, type DataDomain } from "../lib/dataVersions";

// Cac domain ma GET /cases/:id doc (xem Promise.all trong route do). FE cache chi tiet ca DA DONG vao
// IndexedDB (fetchCaseDetailCached, CaseDetail.tsx) - truoc day giu VO THOI HAN, nen vi pham/giai trinh
// ghi tu NOI KHAC (import Excel, QC, dong bo Sheet, nguoi dung khac) khong hien (bug 2026-09-30, ca
// 1341623: import bao "da co" nhung chi tiet ca khong thay). Nay tra kem detailVersion = version-tag cac
// domain nay; FE so voi GET /cases/detail-version truoc khi dung cache.
const CASE_DETAIL_DOMAINS: DataDomain[] = ["blacklist", "canh_bao_ton_log", "case_mo_rong", "cases", "don_bao_hanh_odoo", "giai_trinh", "giai_trinh_lap", "hd_bh", "khao_sat_hai_long_odoo", "ket_qua_goi", "lada", "nap_gas_danh_gia", "tranh_chap", "vi_pham", "vi_pham_giai_trinh"];
import { cachedReport, buildReportKey, getVnDateStr, chayGomDoc } from "../lib/reportCache";
import { nowVN } from "../lib/vnTime";
import { getBacklogDailyWithDelta, computeTonDailyEntries, getBacklogDailyForKhuVuc, getBacklogDailyForKhuVucGroup, getBacklogSnapshotIds, roleVariantOf, buildSnapshotScopeKey, buildKhuVucFilterScopeKey } from "../lib/dailySnapshot";
import { parseLocCot, locCotClause, coLocCot, COT_LOC, NHOM_TON_NEED, boDau } from "../lib/locCot";
import { CAP1_KEYS } from "../lib/canhBaoTon";
import { CAP2_KEYS } from "../lib/canhBaoCap2GiaiTrinh";
import { docChotNskxHomNay, lichSuNskx08TheoKv } from "../lib/nskxTon";
import { getCanhBaoTonSnapshot, getCanhBaoTonTrendDeltas, filterBucketsByKhuVuc, computeCanhBaoTonProgressToday, type CanhBaoTonMetricKey } from "../lib/canhBaoTon";
import { hasModule } from "../lib/moduleAccess";
import { CASE_TRANH_CHAP_STATUS_EXPR, LATEST_TIEN_TRINH_ID_OF_CASE, TRANH_CHAP_TRANG_THAI_DONG, canWriteTranhChap } from "../lib/tranhChapTienTrinh";
import { dongBoDonLkGanNhat } from "../lib/donLkGanNhat";
import { mienCaKey, damBaoPoHangVe } from "../lib/poHangVeMien";
import { fetchLinhKienTimeline, donLkNhanHang, MA_DON_LK_DUNG } from "../lib/linhKienTimeline";
import { fetchSuaChuaTimeline, donBhNhanHang } from "../lib/suaChuaTimeline";
import { fetchMailTimeline, postDoiTraAction, type DoiTraAction } from "../lib/mailTimeline";
import { getTonKtvMonth } from "../lib/tonKtvSnapshot";
import { gopDongTheoKtv, ktvLocClause, layBangTenKtv, tenKtvChuan } from "../lib/ktvTen";
import { ganKtvHienThi, ktvHienThiSql } from "../lib/ktvHienThi";
import { fetchLadaDon } from "../lib/etxGiaiTrinhSync";

const cases = new Hono<{ Bindings: Env }>();

function validateReportParams(c: Context<{ Bindings: Env }>): string | null {
  const khuVuc = c.req.query("khu_vuc");
  // "khu_vuc" = NHIEU khu vuc noi bang dau phay (khuVucAdHocClause) - gioi han tong 200 ky tu cu lam 400 ngay khi chon ~5+ khu
  // vuc ten dai ("(qldvbh.mb1) Quản lý khu vực MB1"...), bug 2026-11-11: Viewer chon 9 khu vuc -> Quan ly ton trong het. Gioi han
  // theo TUNG gia tri + so luong (bind D1 toi da 100/cau, scope nguoi xem cung chiem bind).
  if (khuVuc) {
    const ds = khuVuc.split(",").map((v) => v.trim()).filter(Boolean);
    if (ds.length > 40) return "khu_vuc: too many values";
    if (ds.some((v) => v.length > 150)) return "khu_vuc too long";
  }

  const ktv = c.req.query("ky_thuat_vien");
  if (ktv) {
    if (ktv.length > 120) return "ky_thuat_vien too long";
    // Định dạng KTV chuẩn của CRM phải bắt đầu bằng mã trong ngoặc đơn, vd: "(ma) Tên"
    const hasParentheses = /^\([^)]+\)/.test(ktv);
    const isSpecialPlaceholder = ["Chưa phân công", "Không có", "N/A", "null", "undefined"].includes(ktv.trim());
    if (!hasParentheses && !isSpecialPlaceholder) {
      return "invalid ky_thuat_vien format";
    }
  }

  // Xác thực độ dài các tham số dimension khác trong whitelist REPORT_DIMS
  for (const dimKey of Object.keys(REPORT_DIMS)) {
    if (dimKey === "khu_vuc") continue;
    const value = c.req.query(dimKey);
    if (value && value.length > 100) {
      return `${dimKey} too long`;
    }
  }

  return null;
}

cases.use("*", verifySessionMiddleware, loadUser, async (c, next) => {
  const error = validateReportParams(c);
  if (error) return c.json({ error: "INVALID_PARAMETERS", message: error }, 400);
  await next();
});

const TAB_FILTERS: Record<string, string> = {
  "da-giai-trinh": "lg.case_id IS NOT NULL",
  "da-giai-trinh-trong-ngay": "lg.case_id IS NOT NULL AND lg.ngay_giai_trinh >= date(datetime('now', '+7 hours'))",
};

/** "2026-06" -> { start: "2026-06-01", end: "2026-07-01" } - dung range thay vi strftime(...) = ? de
 * tan dung index. KHONG duoc them gio "00:00:00" vao day: mot so ca co thoi_gian_hoan_thanh chi
 * la ngay thuan (vd "2026-07-01", khong gio) do nguon CRM khong co gio cho dong do - neu bound la
 * "2026-07-01 00:00:00" thi so sanh chuoi "2026-07-01" >= "2026-07-01 00:00:00" se la FALSE (chuoi
 * ngan hon la tien to cua chuoi dai hon, SQLite coi la NHO HON), lam ca dong dung ngay dau thang bi
 * rot khoi bao cao thang do. Dung ngay thuan (khong gio) o ca 2 dau lam bound thi moi gia tri (co
 * gio hay khong) deu so sanh dung. */
function monthBounds(thang: string): { start: string; end: string } {
  const m = thang.match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  const [y, mo] = m ? [Number(m[1]), Number(m[2])] : [now.getUTCFullYear(), now.getUTCMonth() + 1];
  const start = `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-01`;
  const nextMo = mo === 12 ? 1 : mo + 1;
  const nextY = mo === 12 ? y + 1 : y;
  const end = `${String(nextY).padStart(4, "0")}-${String(nextMo).padStart(2, "0")}-01`;
  return { start, end };
}

const AGE_EXPR = ageExpr("c.thoi_gian_cskh_tiep_nhan");

function ageFilterClause(tuoiTu?: string, tuoiDen?: string): { sql: string; binds: unknown[] } {
  return ageFilterClauseFor("c.thoi_gian_cskh_tiep_nhan", tuoiTu, tuoiDen);
}

// ---------- Bao cao tinh san (cachedReport - xem lib/reportCache.ts) cho /counts, /backlog-stats,
// /backlog-by-khu-vuc: tach params doc tu Context ra khoi phan tinh toan (computeXxx) de vua build
// duoc cache key TRUOC khi goi compute, vua cho R7 (warm-up sau import) goi lai dung ham compute voi
// bo params thuan (khong can Context) - xem "BO SUNG BAT BUOC cho R5/R6" trong
// YEU_CAU_BAO_CAO_TINH_SAN.md.

/** Doc khu_vuc (ad-hoc) + tat ca dim con lai trong REPORT_DIMS (tru khu_vuc, da co rieng) tu query
 * string - dung lam "params" cho ca buildReportKey() lan computeXxx() ben duoi, thay the viec goi
 * thang sharedReportFilters(c, ...) (nhan Context) trong than ham compute. Them "ky_thuat_vien"
 * RIENG cho cases.ts (khong dua vao REPORT_DIMS dung chung o filterParams.ts vi se anh huong
 * missingParts.ts/napGas.ts/survey.ts - giong quyet dinh o computeSurveyKhuVucReport truoc do). */
function readReportFilterParams(c: Context<{ Bindings: Env }>): Record<string, string | undefined> {
  const params: Record<string, string | undefined> = { khu_vuc: c.req.query("khu_vuc"), ky_thuat_vien: c.req.query("ky_thuat_vien"), dg_loc: c.req.query("dg_loc") };
  for (const dimKey of Object.keys(REPORT_DIMS)) {
    if (dimKey === "khu_vuc") continue;
    params[dimKey] = c.req.query(dimKey);
  }
  return params;
}

/** Ban sao cua sharedReportFilters() trong lib/filterParams.ts nhung nhan "params" (Record thuan)
 * thay vi Context - de dung duoc trong computeXxx (khong co Context o R7 warm-up). Logic PHAI khop
 * y het sharedReportFilters (cung doc tu REPORT_DIMS, bo qua khu_vuc), CONG THEM ky_thuat_vien
 * (xem readReportFilterParams). */
function sharedReportFiltersFromParams(params: Record<string, string | undefined>, prefix = ""): { sql: string; binds: unknown[] } {
  let sql = "";
  const binds: unknown[] = [];
  for (const [dimKey, col] of Object.entries(REPORT_DIMS)) {
    if (dimKey === "khu_vuc") continue;
    const value = params[dimKey];
    if (value) {
      sql += ` AND ${prefix}${col} = ?`;
      binds.push(value);
    }
  }
  if (params.ky_thuat_vien) {
    // Khop moi ten cua cung ma KTV (ten cu + ten moi) - lib/ktvTen.ts.
    const ktvLoc = ktvLocClause(ktvHienThiSql(prefix), params.ky_thuat_vien);
    sql += ktvLoc.sql;
    binds.push(...ktvLoc.binds);
  }
  const dg = diaGioiLoc(params.dg_loc, prefix);
  return { sql: sql + dg.sql, binds: [...binds, ...dg.binds] };
}

export interface CasesCountsPayload {
  can_giai_trinh_tong: number;
  lo_ke_hoach: number;
  tai_giai_trinh: number;
  chua_gt_3_ngay: number;
  chua_gt_5_ngay: number;
  dieu_hoa: number;
  b2b: number;
  nskx: number;
  loc_tong_bcn: number;
  vip_24h: number;
  da_giai_trinh: number;
  dmx_3_ngay: number;
  dmx_chua_gt_3_ngay: number;
  dmx_tai_giai_trinh: number;
  dmx_lo_ke_hoach: number;
}

/** Tach tu cases.get("/counts") - xem chu thich route ben duoi. Domain phu thuoc (khai bao o route
 * khi goi cachedReport): cases, giai_trinh, settings - theo dung bang R5 trong
 * YEU_CAU_BAO_CAO_TINH_SAN.md (dong bo domain voi backlog-stats/backlog-by-khu-vuc, cung nhom "Ton/
 * giai trinh"). */
export async function computeCasesCounts(db: D1Database, params: Record<string, string | undefined>, scope: string[] | null): Promise<CasesCountsPayload> {
  const scopeClause = khuVucWhereClause(scope, "c.khu_vuc");
  const khuVucClause = khuVucAdHocClause("c.khu_vuc", params.khu_vuc);
  const sharedClause = sharedReportFiltersFromParams(params, "c.");
  const exclusionClause = khuVucReportExclusionClause("c.khu_vuc");
  const extraFilter = khuVucClause.sql + sharedClause.sql + exclusionClause.sql;
  const extraBinds = [...khuVucClause.binds, ...sharedClause.binds, ...exclusionClause.binds];

  const row = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.tong} THEN 1 ELSE 0 END) as tong,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.lo_ke_hoach} THEN 1 ELSE 0 END) as lo_ke_hoach,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.tai_giai_trinh} THEN 1 ELSE 0 END) as tai_giai_trinh,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.chua_gt_3_ngay} THEN 1 ELSE 0 END) as chua_gt_3_ngay,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.chua_gt_5_ngay} THEN 1 ELSE 0 END) as chua_gt_5_ngay,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.dieu_hoa} THEN 1 ELSE 0 END) as dieu_hoa,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.b2b} THEN 1 ELSE 0 END) as b2b,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.nskx} THEN 1 ELSE 0 END) as nskx,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.loc_tong_bcn} THEN 1 ELSE 0 END) as loc_tong_bcn,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.vip_24h} THEN 1 ELSE 0 END) as vip_24h,
         SUM(CASE WHEN lg.case_id IS NOT NULL THEN 1 ELSE 0 END) as da_giai_trinh,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.dmx_3_ngay} THEN 1 ELSE 0 END) as dmx_3_ngay,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.dmx_chua_gt_3_ngay} THEN 1 ELSE 0 END) as dmx_chua_gt_3_ngay,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.dmx_tai_giai_trinh} THEN 1 ELSE 0 END) as dmx_tai_giai_trinh,
         SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.dmx_lo_ke_hoach} THEN 1 ELSE 0 END) as dmx_lo_ke_hoach
       FROM case_hieu_luc c
       ${latestGiaiTrinhJoin()}
       WHERE c.thoi_gian_hoan_thanh IS NULL AND c.archived_at IS NULL AND c.huy_bo_at IS NULL${scopeClause.sql}${extraFilter}`,
    )
    .bind(...scopeClause.binds, ...extraBinds)
    .first<Record<string, number>>();

  return {
    can_giai_trinh_tong: row?.tong ?? 0,
    lo_ke_hoach: row?.lo_ke_hoach ?? 0,
    tai_giai_trinh: row?.tai_giai_trinh ?? 0,
    chua_gt_3_ngay: row?.chua_gt_3_ngay ?? 0,
    chua_gt_5_ngay: row?.chua_gt_5_ngay ?? 0,
    dieu_hoa: row?.dieu_hoa ?? 0,
    b2b: row?.b2b ?? 0,
    nskx: row?.nskx ?? 0,
    loc_tong_bcn: row?.loc_tong_bcn ?? 0,
    vip_24h: row?.vip_24h ?? 0,
    da_giai_trinh: row?.da_giai_trinh ?? 0,
    dmx_3_ngay: row?.dmx_3_ngay ?? 0,
    dmx_chua_gt_3_ngay: row?.dmx_chua_gt_3_ngay ?? 0,
    dmx_tai_giai_trinh: row?.dmx_tai_giai_trinh ?? 0,
    dmx_lo_ke_hoach: row?.dmx_lo_ke_hoach ?? 0,
  };
}

export interface BacklogStatsPayload {
  tongTon: { tong: number; tren1: number; tren3: number; tren5: number; tren7: number; tren14: number; daGiaiTrinh: number; vipTon: number };
}

/** Tach tu cases.get("/backlog-stats") - xem chu thich route ben duoi.
 *
 * R9.1 (YEU_CAU_BAO_CAO_TINH_SAN.md): truoc day ca ham nay chi doc 1 lan qua 1 cachedReport() gop
 * chung domain ["cases","giai_trinh","settings"] o cap route, nen moi khi co giai trinh moi thi CA
 * "tong/tren_1/tren_3/tren_7/tren_14" (thuan case_dvbh, khong doc gi tu lg.*) cung bi tinh lai theo.
 * Tach thanh 2 cachedReport() doc lap NGAY TRONG ham nay (thay vi o route) de cases.ts van la file
 * duy nhat bi sua (computeBacklogStats() giu nguyen chu ky/kieu tra ve cho reportWarmup.ts):
 *   - Phan A (khong JOIN giai_trinh): tong/tren_1/tren_3/tren_5/tren_7/tren_14 - domain ["cases"].
 *   - Phan B (JOIN giai_trinh, chi lay da_giai_trinh) - domain ["cases","giai_trinh"].
 * CHOT 2026-08-01: bo Phan C (byReason) + "aging" cua Phan A - 2 bieu do "Phan bo tuoi ca ton"/"Co
 * cau ca ton theo ly do cham gan nhat" da bi go khoi Quan ly ton, khong con noi nao doc 2 truong nay.
 * Cong thuc SQL tung cot con lai GIU NGUYEN 100% so voi ban truoc. */
export async function computeBacklogStats(db: D1Database, params: Record<string, string | undefined>, scope: string[] | null): Promise<BacklogStatsPayload> {
  const scopeClauseC = khuVucWhereClause(scope, "c.khu_vuc");
  const khuVucClauseC = khuVucAdHocClause("c.khu_vuc", params.khu_vuc);
  const sharedClause = sharedReportFiltersFromParams(params, "c.");
  const exclusionClause = khuVucReportExclusionClause("c.khu_vuc");
  const extraFilter = khuVucClauseC.sql + sharedClause.sql + exclusionClause.sql;
  const extraBinds = [...khuVucClauseC.binds, ...sharedClause.binds, ...exclusionClause.binds];

  const keyA = buildReportKey("cases/backlog-stats/khong-join", params, scope);
  const partA = cachedReport(db, keyA, ["cases"], async () => {
    const tongTon = await db
      .prepare(
        `SELECT
           COUNT(*) as tong,
           SUM(CASE WHEN ${AGE_EXPR} >= 1 THEN 1 ELSE 0 END) as tren_1,
           SUM(CASE WHEN ${AGE_EXPR} >= 3 THEN 1 ELSE 0 END) as tren_3,
           SUM(CASE WHEN ${AGE_EXPR} >= 5 THEN 1 ELSE 0 END) as tren_5,
           SUM(CASE WHEN ${AGE_EXPR} >= 7 THEN 1 ELSE 0 END) as tren_7,
           SUM(CASE WHEN ${AGE_EXPR} >= 14 THEN 1 ELSE 0 END) as tren_14,
           SUM(CASE WHEN c.nhom_kh LIKE '%VIP%' THEN 1 ELSE 0 END) as vip_ton
         FROM case_hieu_luc c
         WHERE c.thoi_gian_hoan_thanh IS NULL AND c.archived_at IS NULL AND c.huy_bo_at IS NULL${scopeClauseC.sql}${extraFilter}`,
      )
      .bind(...scopeClauseC.binds, ...extraBinds)
      .first<Record<string, number>>();

    return { tongTon };
  });

  const keyB = buildReportKey("cases/backlog-stats/join", params, scope);
  const partB = cachedReport(db, keyB, ["cases", "giai_trinh"], async () => {
    const row = await db
      .prepare(
        `SELECT SUM(CASE WHEN lg.case_id IS NOT NULL THEN 1 ELSE 0 END) as da_giai_trinh
         FROM case_hieu_luc c
         ${latestGiaiTrinhJoin()}
         WHERE c.thoi_gian_hoan_thanh IS NULL AND c.archived_at IS NULL AND c.huy_bo_at IS NULL${scopeClauseC.sql}${extraFilter}`,
      )
      .bind(...scopeClauseC.binds, ...extraBinds)
      .first<Record<string, number>>();
    return row?.da_giai_trinh ?? 0;
  });

  const [{ tongTon }, daGiaiTrinh] = await Promise.all([partA, partB]);

  return {
    tongTon: {
      tong: tongTon?.tong ?? 0,
      tren1: tongTon?.tren_1 ?? 0,
      tren3: tongTon?.tren_3 ?? 0,
      tren5: tongTon?.tren_5 ?? 0,
      tren7: tongTon?.tren_7 ?? 0,
      tren14: tongTon?.tren_14 ?? 0,
      daGiaiTrinh: daGiaiTrinh ?? 0,
      vipTon: tongTon?.vip_ton ?? 0,
    },
  };
}

/** Tach tu cases.get("/backlog-by-khu-vuc") - xem chu thich route ben duoi. "dim" (ten cot nhom, da
 * qua whitelist REPORT_DIMS o route) nam trong params.dim.
 *
 * R9.2 (YEU_CAU_BAO_CAO_TINH_SAN.md): tach 1 cau SELECT ...GROUP BY duy nhat (gop ca cot thuan
 * case_dvbh lan cot doc lg.* hoac EXISTS settings_ly_do) thanh 2 cachedReport() doc lap NGAY TRONG ham
 * nay (giu nguyen chu ky computeBacklogByKhuVuc() cho reportWarmup.ts, chi sua cases.ts):
 *   - Cau A (khong JOIN giai_trinh): nhom, tong_ton/tren_3/tren_5/tren_7/tren_14 - domain ["cases"].
 *   - Cau B (JOIN giai_trinh + EXISTS settings_ly_do): nhom, da_giai_trinh/can_giai_trinh_tong/
 *     lo_ke_hoach/cho_giai_trinh_lai/chua_gt_3_ngay/chua_gt_5_ngay/dieu_hoa_1_ngay/b2b_1_ngay/
 *     nskx_2_ngay/thieu_linh_kien - domain ["cases","giai_trinh","settings"].
 * Merge 2 mang ket qua theo khoa "nhom" bang Map (LEFT JOIN thu cong) truoc khi tra ve, giu dung
 * shape { rows } nhu cu (du tat ca cot, khong thieu field nao dù 1 ben khong co dong tuong ung -
 * ly thuyet khong xay ra vi ca A va B cung GROUP BY 1 dimCol tren cung tap ca dang ton, nhung van
 * fallback 0 cho an toan). Cong thuc SQL tung cot GIU NGUYEN 100% so voi ban truoc khi tach. */
export async function computeBacklogByKhuVuc(db: D1Database, params: Record<string, string | undefined>, scope: string[] | null): Promise<{ rows: Record<string, string | number>[] }> {
  const dimColRaw = REPORT_DIMS[params.dim ?? "khu_vuc"] ?? "khu_vuc";
  const dimCol = dimGroupExpr(dimColRaw);

  const scopeClauseC = khuVucWhereClause(scope, "c.khu_vuc");
  const khuVucClauseC = khuVucAdHocClause("c.khu_vuc", params.khu_vuc);
  const sharedClause = sharedReportFiltersFromParams(params, "c.");
  const exclusionClause = khuVucReportExclusionClause("c.khu_vuc");
  const extraFilter = khuVucClauseC.sql + sharedClause.sql + exclusionClause.sql;
  const extraBinds = [...khuVucClauseC.binds, ...sharedClause.binds, ...exclusionClause.binds];

  const keyA = buildReportKey("cases/backlog-by-khu-vuc/khong-join", params, scope);
  const partA = cachedReport(db, keyA, ["cases"], async () => {
    const { results } = await db
      .prepare(
        `SELECT ${dimCol} as nhom,
           SUM(CASE WHEN ${AGE_EXPR} >= 1 THEN 1 ELSE 0 END) as tong_ton,
           SUM(CASE WHEN ${AGE_EXPR} >= 3 THEN 1 ELSE 0 END) as tren_3,
           SUM(CASE WHEN ${AGE_EXPR} >= 5 THEN 1 ELSE 0 END) as tren_5,
           SUM(CASE WHEN ${AGE_EXPR} >= 7 THEN 1 ELSE 0 END) as tren_7,
           SUM(CASE WHEN ${AGE_EXPR} >= 14 THEN 1 ELSE 0 END) as tren_14
         FROM case_hieu_luc c
         WHERE c.thoi_gian_hoan_thanh IS NULL AND c.archived_at IS NULL AND c.huy_bo_at IS NULL AND ${dimCol} IS NOT NULL${scopeClauseC.sql}${extraFilter}
         GROUP BY ${dimCol}
         ORDER BY tong_ton DESC`,
      )
      .bind(...scopeClauseC.binds, ...extraBinds)
      .all<Record<string, string | number>>();
    return results;
  });

  const keyB = buildReportKey("cases/backlog-by-khu-vuc/join", params, scope);
  const partB = cachedReport(db, keyB, ["cases", "giai_trinh", "settings"], async () => {
    const { results } = await db
      .prepare(
        `SELECT ${dimCol} as nhom,
           SUM(CASE WHEN lg.case_id IS NOT NULL THEN 1 ELSE 0 END) as da_giai_trinh,
           SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.tong} THEN 1 ELSE 0 END) as can_giai_trinh_tong,
           SUM(CASE WHEN ${NEED_LO_KE_HOACH} THEN 1 ELSE 0 END) as lo_ke_hoach,
           SUM(CASE WHEN ${NEED_TAI_GIAI_TRINH} THEN 1 ELSE 0 END) as cho_giai_trinh_lai,
           SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.dmx_chua_gt_3_ngay} THEN 1 ELSE 0 END) as dmx_chua_gt_3_ngay,
           SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.chua_gt_5_ngay} THEN 1 ELSE 0 END) as chua_gt_5_ngay,
           SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.dieu_hoa} THEN 1 ELSE 0 END) as dieu_hoa_1_ngay,
           SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.b2b} THEN 1 ELSE 0 END) as b2b_1_ngay,
           SUM(CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.nskx} THEN 1 ELSE 0 END) as nskx_2_ngay,
           SUM(CASE WHEN EXISTS (SELECT 1 FROM settings_ly_do sld WHERE sld.ten_ly_do = lg.ly_do_cham AND sld.thuoc_thieu_linh_kien = 1) THEN 1 ELSE 0 END) as thieu_linh_kien
         FROM case_hieu_luc c
         ${latestGiaiTrinhJoin()}
         WHERE c.thoi_gian_hoan_thanh IS NULL AND c.archived_at IS NULL AND c.huy_bo_at IS NULL AND ${dimCol} IS NOT NULL${scopeClauseC.sql}${extraFilter}
         GROUP BY ${dimCol}`,
      )
      .bind(...scopeClauseC.binds, ...extraBinds)
      .all<Record<string, string | number>>();
    return results;
  });

  const [rowsA, rowsB] = await Promise.all([partA, partB]);

  const mapB = new Map<string | number, Record<string, string | number>>();
  for (const r of rowsB) mapB.set(r.nhom, r);

  const rows = rowsA.map((a) => {
    const b = mapB.get(a.nhom);
    return {
      nhom: a.nhom,
      tong_ton: a.tong_ton,
      tren_3: a.tren_3,
      tren_5: a.tren_5,
      tren_7: a.tren_7,
      tren_14: a.tren_14,
      da_giai_trinh: b?.da_giai_trinh ?? 0,
      can_giai_trinh_tong: b?.can_giai_trinh_tong ?? 0,
      lo_ke_hoach: b?.lo_ke_hoach ?? 0,
      cho_giai_trinh_lai: b?.cho_giai_trinh_lai ?? 0,
      dmx_chua_gt_3_ngay: b?.dmx_chua_gt_3_ngay ?? 0,
      chua_gt_5_ngay: b?.chua_gt_5_ngay ?? 0,
      dieu_hoa_1_ngay: b?.dieu_hoa_1_ngay ?? 0,
      b2b_1_ngay: b?.b2b_1_ngay ?? 0,
      nskx_2_ngay: b?.nskx_2_ngay ?? 0,
      thieu_linh_kien: b?.thieu_linh_kien ?? 0,
    };
  });

  return { rows };
}

// GET /api/cases?tab=&khu_vuc=&page=&pageSize=&sortBy=&sortDir=&export=
// tab dac biet:
// - "ton-hien-tai": TOAN BO ca dang ton (khong phan biet da/chua giai trinh), loc them duoc qua
//   tuoi_tu/tuoi_den (vd "Ton tren 7 ngay").
// - "can-giai-trinh": 1 trong 5 nhom NEED_GIAI_TRINH_CATEGORIES (query "category", mac dinh "tong"
//   = hop OR ca 5 nhom, 1 ca thuoc nhieu nhom van chi dem/hien 1 lan).
cases.get("/", async (c) => {
  const scope = scopeByKhuVuc(c);
  const tab = c.req.query("tab") ?? "ton-hien-tai";
  // Drill-down tu the "Bao cao ngay 08:00" phai giu ca da dong sau 08:00: day van la
  // case thuoc baseline va Giám sát can giai trinh. Cac danh sach thong thuong van chi lay ca mo.
  // "canh-bao-ton" chi co du lieu dong bang -> luon doc snapshot (truoc 2026-11-20 thieu co snapshot_0800 thi tra TOAN BO ca ton).
  const snapshot0800 =
    tab === "canh-bao-ton" || (c.req.query("snapshot_0800") === "true" && (tab === "can-giai-trinh" || tab === "da-giai-trinh-trong-ngay"));
  const khuVucFilter = c.req.query("khu_vuc");
  const isExport = c.req.query("export") === "true";
  const scopeClause = khuVucWhereClause(scope, "c.khu_vuc");
  const dimClause = dimAdHocClause(`c.${REPORT_DIMS[c.req.query("dim") ?? ""] ?? "khu_vuc"}`, c.req.query("dim"), c.req.query("dim_value"));
  const sharedClause = sharedReportFilters(c, "c.");
  // CHOT 2026-08-12: "id" query param gio khop CA ID lan Serial (truoc chi khop ID) - o tim kiem
  // "Danh sach chi tiet" cua Quan ly ton doi ten placeholder thanh "Tim theo ID/Serial…" tuong ung.
  const idFilter = (c.req.query("id") ?? "").trim();
  const idClause: { sql: string; binds: unknown[] } = idFilter
    ? { sql: " AND (c.id LIKE ? OR c.seri_san_pham LIKE ?)", binds: [`%${idFilter}%`, `%${idFilter}%`] }
    : { sql: "", binds: [] };

  // "Ca da dong" (tab=da-dong) da tach rieng thanh 2 route ben duoi (da-dong-manifest/da-dong-chunks)
  // - snapshot theo tung ngay tren R2, chi ghi khi import (xem lib/daDongDayChunks.ts).
  if (tab === "da-dong") return c.json({ error: "DEPRECATED_USE_MANIFEST_ENDPOINT" }, 410);

  const page = Math.max(1, Number(c.req.query("page") ?? 1));
  const pageSize = Math.min(200, Math.max(1, Number(c.req.query("pageSize") ?? 20)));
  const sortByRaw = c.req.query("sortBy") ?? "id";
  const sortDir = c.req.query("sortDir") === "asc" ? "ASC" : "DESC";

  let tabFilter: string | null = null;
  if (tab === "ton-hien-tai") {
    tabFilter = "1=1";
  } else if (tab === "can-giai-trinh") {
    const category = c.req.query("category") ?? "tong";
    // "ceo" (2026-10-21, the "CEO cần giải trình") chi co trong snapshot 08:00 (bucket canhBaoCap2, xem
    // lib/canhBaoCap2GiaiTrinh.ts) - "1=1" chi de qua kiem tra, loc that qua snapshotIdClause ben duoi.
    tabFilter = category === "ceo" && snapshot0800 ? "1=1" : (NEED_GIAI_TRINH_CATEGORIES[category] ?? null);
  } else if (tab === "canh-bao-ton") {
    // Loc thuc su qua snapshotIdClause (id IN json_each(?)) ben duoi - "1=1" chi la placeholder de
    // qua kiem tra INVALID_TAB, khong tu tinh dieu kien NEED_* song (bucket da dong bang tu 08:00).
    tabFilter = "1=1";
  } else {
    tabFilter = TAB_FILTERS[tab] ?? null;
  }
  if (!tabFilter) return c.json({ error: "INVALID_TAB" }, 400);

  // Chi dung tap ID da chot khi xem "Bao cao ngay 08:00" de drill-down. "since" PHAI lay tu CUNG
  // snapshot da sinh ra "ids" (tra ve chung tu getBacklogSnapshotIds) - truoc day goi rieng
  // getSnapshotForUser() (luon la snapshot theo vai_tro) du khuVucFilter dang tro toi 1 snapshot khac
  // (theo khu_vuc, xem getBacklogBucketsForKhuVuc trong dailySnapshot.ts), lam lech moc "since" so voi
  // moc da dung de tinh "remaining" tren StatCard - gay bug so lieu Danh sach chi tiet khong khop
  // StatCard "Tong can giai trinh" khi loc theo khu_vuc.
  // "canh-bao-ton": bucket toan he thong, khong theo vai_tro/khu_vuc (xem lib/canhBaoTon.ts) - "since"
  // de null (khong dung block loc theo ngay_giai_trinh ben duoi, block do chi chay cho can-giai-trinh/
  // da-giai-trinh-trong-ngay).
  const snapshotResult =
    tab === "canh-bao-ton" && snapshot0800
      ? await (async () => {
          const metricKey = c.req.query("category") as CanhBaoTonMetricKey | undefined;
          const snap = await getCanhBaoTonSnapshot(c.env);
          const bucket = metricKey ? snap.buckets[metricKey] : undefined;
          if (!bucket) return null;
          return { ids: bucket.ids, since: null as unknown as string, sinceByKhuVuc: {} as Record<string, string> };
        })()
      : snapshot0800
        ? await getBacklogSnapshotIds(c.env.DB, c.get("user"), khuVucFilter || undefined, tab === "da-giai-trinh-trong-ngay" ? "tong_ton" : (c.req.query("category") ?? "tong"), scope)
        : null;
  if (snapshot0800 && snapshotResult === null) return c.json({ error: "SNAPSHOT_NOT_FOUND" }, 409);
  // Bug 2026-10-07 (MB2 "Tong can giai trinh" = 1 nhung danh sach trong): ca SC26100356 thuoc MB2 luc
  // chot 08:00, sau do import doi khu_vuc sang MN2 -> StatCard (tap ID dong bang) van dem, danh sach
  // loc lai "c.khu_vuc = MB2" theo gia tri HIEN TAI nen loai mat. Khi tap ID lay tu snapshot rieng
  // theo khu_vuc (perKhuVuc) thi no DA gioi han dung khu_vuc luc 08:00 -> bo loc khu_vuc/scope/
  // exclusion theo gia tri hien tai, chi kiem tra quyen xem khu_vuc duoc chon (giong /backlog-daily).
  const frozenPerKhuVuc = tab !== "canh-bao-ton" && !!snapshotResult && "perKhuVuc" in snapshotResult && snapshotResult.perKhuVuc;
  if (frozenPerKhuVuc && khuVucFilter !== QLDVBH_FILTER_VALUE && !khuVucFilter!.includes(",") && scope !== null && !scope.includes(khuVucFilter!)) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }
  const noClause = { sql: "", binds: [] as unknown[] };
  const listScopeClause = frozenPerKhuVuc ? noClause : scopeClause;
  const snapshotIds = snapshotResult ? snapshotResult.ids : null;
  if (snapshotIds && snapshotIds.length === 0) return c.json({ rows: [], page, pageSize, total: 0 });

  const since = snapshotResult ? snapshotResult.since : null;
  const sinceByKhuVuc = snapshotResult ? snapshotResult.sinceByKhuVuc : {};

  const khuVucClause = frozenPerKhuVuc ? noClause : khuVucAdHocClause("c.khu_vuc", khuVucFilter);
  const ageClause = ageFilterClause(c.req.query("tuoi_tu"), c.req.query("tuoi_den"));
  const ktv = c.req.query("ky_thuat_vien");
  const ktvClause: { sql: string; binds: unknown[] } = ktv ? ktvLocClause(ktvHienThiSql("c."), ktv) : { sql: "", binds: [] };
  const exclusionClause = frozenPerKhuVuc ? noClause : khuVucReportExclusionClause("c.khu_vuc");
  const extraFilter = khuVucClause.sql + ageClause.sql + dimClause.sql + sharedClause.sql + idClause.sql + ktvClause.sql + exclusionClause.sql;
  // D1 gioi han 100 bind parameters/cau. Snapshot toan he thong co the co hang tram ID, nen
  // truyen ca tap qua json_each(?) thay vi tao mot "?" cho tung ID (loi nay tung lam UI chi hien
  // "Khong tai duoc du lieu" khi click the Bao cao 08:00).
  const snapshotIdClause = snapshotIds ? "c.id IN (SELECT value FROM json_each(?))" : null;

  const isDaGiaiTrinhTrongNgay = tab === "da-giai-trinh-trong-ngay";
  const caseStateFilter = snapshotIdClause ?? (snapshot0800 ? caseFilterTonAt0800("c") : (isDaGiaiTrinhTrongNgay ? "(c.thoi_gian_hoan_thanh IS NULL OR c.thoi_gian_hoan_thanh >= date(datetime('now', '+7 hours')))" : "c.thoi_gian_hoan_thanh IS NULL"));

  // "canh-bao-ton" (Bao cao ton danh cho QL) chi dung tab nay - "Bao cao" (can-giai-trinh/
  // da-giai-trinh-trong-ngay) van giu nguyen logic scope/khu_vuc/tuoi... o nhanh else ben duoi.
  // Yeu cau nguoi dung: so da chot luc 08:00 phai LUON khop tuyet doi voi danh sach click-through, bat
  // ke trang thai ca thay doi the nao sau do (giai trinh, archived, huy bo, doi khu_vuc...) hay vien
  // dang xem co scope khu_vuc_phu_trach bi han che hay khong (card tong VAN tinh toan he thong khong
  // theo vai_tro - xem canhBaoTon.ts). Vi vay CHI giu id/serial search + loc KTV (2 loc THU CONG nguoi
  // dung tu go/chon trong luc xem) + khuVucClause - CHOT 2026-08-20: khuVucClause (bo loc khu_vuc dang
  // chon tren UI, KHAC scopeClause theo vai_tro) DUOC ap dung lai (truoc bi bo hoan toan) vi StatCard
  // /canh-bao-ton (xem cases.ts route rieng) gio cung loc theo DUNG khuVucAdHocClause nay khi co
  // "khu_vuc" tren query string - giu tinh khop tuyet doi giua StatCard va danh sach click-through, chi
  // KHONG dung scopeClause/ageClause/dim/shared/exclusion (van bo, giu dung y nghia "escalation toan
  // he thong" cho phan KHONG duoc nguoi dung chu dong loc).
  const isCanhBaoTonFrozen = tab === "canh-bao-ton" && !!snapshotIdClause;
  // v1.808 (chu he thong 2026-12-18 "sua luon 2 cho" - danh sach phai khop TUYET DOI the tab Bao cao): danh sach dong bang 08:00 cua
  // "can giai trinh" / "da GT hom nay" cung doc bang goc + KHONG bo ca huy / luu tru sau moc chot - the (count - da GT sau moc) van dem
  // cac ca nay, bo khoi danh sach thi so lech. Ca huy hien nhan "Da huy", luu tru hien nhan "Da luu tru" (cot ID).
  const isGiaiTrinhFrozen = (tab === "can-giai-trinh" || tab === "da-giai-trinh-trong-ngay") && !!snapshotIdClause;
  // CHOT 2026-10-12: danh sach dong bang 08:00 cua Canh bao ton doc BANG GOC (khong qua view case_hieu_luc)
  // - ca bi huy bo SAU 08:00 van phai hien (kem nhan "Da huy") cho khop so da chot, tranh nguoi giai
  // trinh thay so con ma khong thay ca.
  const listFrom = isCanhBaoTonFrozen || isGiaiTrinhFrozen ? "case_dvbh" : "case_hieu_luc";

  // Loc kieu Excel tren tieu de cot (lib/locCot.ts, 2026-11-10). "gia_tri_cot" = lay danh sach gia tri + so ca cua 1 cot cho popup
  // loc (ap moi bo loc KHAC cot do, giong Excel).
  const locCot = parseLocCot(c.req.query("loc_cot"));
  const giaTriCot = c.req.query("gia_tri_cot") ?? "";
  const canCapTon = giaTriCot === "cap_ton" || (Array.isArray(locCot.cap_ton?.in) && (locCot.cap_ton.in as unknown[]).length > 0);
  const capTonIds: Record<string, string[]> = {};
  if (canCapTon) {
    const snapCb = await getCanhBaoTonSnapshot(c.env);
    for (const [k, keys] of [["cap2", CAP2_KEYS], ["cap1", CAP1_KEYS]] as const) {
      const ids = new Set<string>();
      for (const m of keys) for (const id of snapCb.buckets[m]?.ids ?? []) ids.add(String(id));
      capTonIds[k] = [...ids];
    }
  }
  const xayWhere = (locX: { sql: string; binds: unknown[] }) => {
  let whereSql: string;
  let binds: unknown[];
  if (isCanhBaoTonFrozen) {
    whereSql = `WHERE ${snapshotIdClause}${idClause.sql}${ktvClause.sql}${khuVucClause.sql}${locX.sql}`;
    binds = [JSON.stringify(snapshotIds), ...idClause.binds, ...ktvClause.binds, ...khuVucClause.binds, ...locX.binds];
  } else {
    whereSql = `WHERE ${caseStateFilter}${isGiaiTrinhFrozen ? "" : " AND c.archived_at IS NULL AND c.huy_bo_at IS NULL"}${snapshotIdClause ? "" : ` AND ${tabFilter}`}${listScopeClause.sql}${extraFilter}${locX.sql}`;
    binds = [
      ...(snapshotIds ? [JSON.stringify(snapshotIds)] : []),
      ...listScopeClause.binds,
      ...khuVucClause.binds,
      ...ageClause.binds,
      ...dimClause.binds,
      ...sharedClause.binds,
      ...idClause.binds,
      ...ktvClause.binds,
      ...exclusionClause.binds,
      ...locX.binds,
    ];
  }
  if (snapshot0800 && since) {
    // Nhom "Tat ca DVBH" co the gom nhieu khu_vuc voi "since" KHAC NHAU (1 khu_vuc moi tu-heal
    // rieng le se co generatedAt lech xa cac khu_vuc con lai, xem chu thich sinceByKhuVuc trong
    // dailySnapshot.ts) - neu vay PHAI so sanh theo DUNG since cua khu_vuc tung dong (CASE WHEN
    // c.khu_vuc), khong duoc dung 1 gia tri "since" chung cho ca nhom (se lam so dong danh sach
    // lech voi StatCard "remaining" von tinh dung tung khu_vuc). Truong hop thuong (0/1 khu_vuc,
    // hoac tat ca deu chung 1 since) van dung nhanh scalar don gian nhu cu.
    const distinctSinceValues = new Set(Object.values(sinceByKhuVuc));
    const perKhuVucSql = (() => {
      if (distinctSinceValues.size <= 1) return null;
      const entries = Object.entries(sinceByKhuVuc);
      const whenSql = entries.map(() => "WHEN ? THEN ?").join(" ");
      return { sql: `(CASE c.khu_vuc ${whenSql} ELSE ? END)`, binds: [...entries.flat(), since] };
    })();
    if (tab === "can-giai-trinh") {
      if (perKhuVucSql) {
        whereSql += ` AND (lg.ngay_giai_trinh IS NULL OR lg.ngay_giai_trinh <= ${perKhuVucSql.sql})`;
        binds.push(...perKhuVucSql.binds);
      } else {
        whereSql += " AND (lg.ngay_giai_trinh IS NULL OR lg.ngay_giai_trinh <= ?)";
        binds.push(since);
      }
    } else if (tab === "da-giai-trinh-trong-ngay") {
      if (perKhuVucSql) {
        whereSql += ` AND lg.ngay_giai_trinh > ${perKhuVucSql.sql}`;
        binds.push(...perKhuVucSql.binds);
      } else {
        whereSql += " AND lg.ngay_giai_trinh > ?";
        binds.push(since);
      }
    }
  }

  return { whereSql, binds };
  };

  // "Giai trinh gan nhat" tra theo TUNG ca (2026-11-10, xem latestGiaiTrinhJoin) - khong con subquery loc theo tap ca/snapshotIds
  // nen json_each(snapshotIds) chi con 1 lan trong whereSql (truoc day 2 lan: join + where). Tra theo ca luon dung ca voi drill-down
  // dong bang 08:00 (bug 2026-08-12 "Chua giai trinh" du GS da giai trinh khong the tai dien: khong con dieu kien loc danh gia lai).
  const join = latestGiaiTrinhJoin();

  // Loc "chua tu khoa" (khong dau): doc (id, gia tri) cua danh sach da ap cac loc khac, so khop trong Worker -> tap id.
  const qIds: Record<string, string[]> = {};
  const cotQ = Object.entries(locCot).filter(([k, f]) => COT_LOC[k] && k !== giaTriCot && typeof f?.q === "string" && f.q.trim() !== "");
  if (cotQ.length) {
    const w0 = xayWhere(locCotClause(locCot, giaTriCot || undefined, capTonIds));
    for (const [k, f] of cotQ) {
      const tuKhoa = boDau(String(f.q).trim());
      const { results } = await c.env.DB.prepare(
        `SELECT CAST(c.id AS TEXT) AS id, CAST(${COT_LOC[k].expr} AS TEXT) AS v FROM ${listFrom} c ${join} ${w0.whereSql}`,
      )
        .bind(...w0.binds)
        .all<{ id: string; v: string | null }>();
      qIds[k] = results.filter((r) => boDau(r.v ?? "").includes(tuKhoa)).map((r) => r.id);
    }
  }
  const { whereSql, binds } = xayWhere(locCotClause(locCot, giaTriCot || undefined, capTonIds, qIds));

  if (giaTriCot) {
    const tu = `FROM ${listFrom} c ${join} ${whereSql}`;
    if (giaTriCot === "nhom_ton") {
      const cols = Object.entries(NHOM_TON_NEED).map(([k, d]) => `SUM(CASE WHEN ${d} THEN 1 ELSE 0 END) AS ${k}`);
      const r = await c.env.DB.prepare(`SELECT ${cols.join(", ")} ${tu}`).bind(...binds).first<Record<string, number | null>>();
      return c.json({ cot: giaTriCot, rows: Object.keys(NHOM_TON_NEED).map((k) => ({ v: k, n: r?.[k] ?? 0 })) });
    }
    if (giaTriCot === "cap_ton") {
      const { results } = await c.env.DB.prepare(`SELECT CAST(c.id AS TEXT) AS id ${tu}`).bind(...binds).all<{ id: string }>();
      const co = new Set(results.map((r) => r.id));
      return c.json({ cot: giaTriCot, rows: ["cap2", "cap1"].map((k) => ({ v: k, n: (capTonIds[k] ?? []).filter((id) => co.has(id)).length })) });
    }
    if (giaTriCot === "tinh") {
      const { results } = await c.env.DB.prepare(`SELECT c.tinh AS tinh, c.tinh_moi AS tinh_moi, COUNT(*) AS n ${tu} GROUP BY 1, 2`).bind(...binds).all();
      return c.json({ cot: giaTriCot, rows: results });
    }
    const def = COT_LOC[giaTriCot];
    if (!def) return c.json({ error: "INVALID_COT" }, 400);
    const { results } = await c.env.DB.prepare(
      `SELECT CAST(${def.expr} AS TEXT) AS v, COUNT(*) AS n ${tu} GROUP BY 1 ORDER BY n DESC LIMIT 3000`,
    )
      .bind(...binds)
      .all<{ v: string | null; n: number }>();
    return c.json({ cot: giaTriCot, rows: results });
  }

  const countRow = await c.env.DB.prepare(
    `SELECT COUNT(*) as total FROM ${listFrom} c ${join} ${whereSql}`,
  )
    .bind(...binds)
    .first<{ total: number }>();

  // Cot "nhom ton" (Danh sach chi tiet BacklogModule.tsx) - tinh san server-side, tai dung DUNG
  // bieu thuc NEED_GIAI_TRINH_CATEGORIES (needGiaiTrinh.ts) de dam bao khop 100% voi cac StatCard/
  // pivot dang dung cung dinh nghia, thay vi tinh lai tuoi ca o client (de sai lech moc VN). Them
  // cot KHONG lam tang so dong quet (van cung 1 WHERE/JOIN, D1 tinh phi theo dong quet chu khong
  // theo so cot - xem CLAUDE.md "D1 read-budget discipline").
  // "last_ma_linh_kien_thieu"/"last_ma_xuat_hang_lien_quan" (CHOT 2026-08-06): lay thang tu "gt.*"
  // da co san trong subquery "lg" cua latestGiaiTrinhJoin() (chi con thieu 2 dong SELECT nay, khong
  // JOIN them bang nao) - dung cho cot tuy chon "Ma/Ten linh kien thieu gan nhat" + tinh nhanh "SL
  // don mua" (khop logic matchMuaHang() dang dung o CaseDetail.tsx) ben frontend, khong luu them gi
  // vao DB ca - chi 100% frontend nhu chu he thong yeu cau.
  // "last_tranh_chap_trang_thai"/"tranh_chap_so_ngay_ton" (them 2026-08-22, cot moi cho "Danh sach chi
  // tiet" - Quan ly ton): tai dung dung CASE_TRANH_CHAP_STATUS_EXPR/LATEST_TIEN_TRINH_ID_OF_CASE cua
  // module Tranh chap (khong tinh lai logic rieng, tranh sai lech voi TranhChapModule.tsx). So ngay ton
  // CHI tinh khi tien trinh dang MO (khong phai 'Chua xu ly' - ca chua tung co tien trinh nao - va
  // khong thuoc 4 trang thai dong TRANH_CHAP_TRANG_THAI_DONG), nguoc lai la NULL ("khong ap dung").
  const tranhChapDongList = TRANH_CHAP_TRANG_THAI_DONG.map((s) => `'${s}'`).join(", ");
  const latestTienTrinhNgayTaoExpr = `(SELECT tt.ngay_tao FROM tranh_chap_tien_trinh tt WHERE tt.id = ${LATEST_TIEN_TRINH_ID_OF_CASE})`;
  const latestTienTrinhPhanLoaiExpr = `(SELECT tt.phan_loai_tranh_chap FROM tranh_chap_tien_trinh tt WHERE tt.id = ${LATEST_TIEN_TRINH_ID_OF_CASE})`;

  // Sort "Danh sach chi tiet" (BacklogModule.tsx, them 2026-08-22) - moi key la 1 bieu thuc SQL, tai
  // dung DUNG cac bieu thuc da tinh o tren (AGE_EXPR/CASE_TRANH_CHAP_STATUS_EXPR/...) de gia tri sort
  // luon khop voi gia tri dang hien thi tren cot, khong tinh lai rieng. sortByRaw noi truc tiep vao
  // chuoi SQL (khong bind duoc ten cot qua parameter) nen BAT BUOC di qua whitelist nay, khong duoc
  // dung truc tiep gia tri tu query string.
  const SORT_EXPR: Record<string, string> = {
    id: "c.id",
    khach_hang: "c.khach_hang",
    ky_thuat_vien: ktvHienThiSql("c."),
    khu_vuc: "c.khu_vuc",
    thoi_gian_cskh_tiep_nhan: "c.thoi_gian_cskh_tiep_nhan",
    ngay_import: "c.ngay_import",
    last_ngay_du_kien_hoan_thanh: "lg.ngay_du_kien_hoan_thanh",
    last_ly_do_cham: "lg.ly_do_cham",
    last_tranh_chap_trang_thai: CASE_TRANH_CHAP_STATUS_EXPR,
    tranh_chap_so_ngay_ton: `(CASE WHEN ${CASE_TRANH_CHAP_STATUS_EXPR} NOT IN ('Chua xu ly', ${tranhChapDongList}) THEN ${ageExpr(latestTienTrinhNgayTaoExpr)} ELSE NULL END)`,
    tuoi_ton: AGE_EXPR,
  };
  const sortExpr = SORT_EXPR[sortByRaw] ?? COT_LOC[sortByRaw]?.expr ?? SORT_EXPR.id;
  // SUA 2026-10-29 (Quan ly ton > Danh sach chi tiet "Khong tai duoc du lieu"): D1 gioi han 100 COT / ket qua - "c.*" (82 cot sau
  // migration 0148 quoc_gia) + 19 cot tinh them = 101 -> "too many columns in result set". Gio 2 buoc: cau nay chi lay c.id + cac cot
  // tinh them (loc/sap xep/phan trang giu nguyen), roi layDuCotCa() lay du cot case_dvbh cua DUNG cac id do (khoa chinh) va ghep lai -
  // them cot vao case_dvbh ve sau khong lam vo danh sach nua.
  const baseQuery = `
    SELECT c.id AS id, lg.ly_do_cham as last_ly_do_cham, lg.ngay_giai_trinh as last_ngay_giai_trinh,
           lg.ngay_du_kien_hoan_thanh as last_ngay_du_kien_hoan_thanh, lg.noi_dung as last_noi_dung_giai_trinh,
           lg.linh_kien_thieu as last_ma_linh_kien_thieu, lg.ma_xuat_hang_lien_quan as last_ma_xuat_hang_lien_quan,
           ${CASE_TRANH_CHAP_STATUS_EXPR} as last_tranh_chap_trang_thai,
           ${latestTienTrinhPhanLoaiExpr} as last_phan_loai_tranh_chap,
           (CASE WHEN ${CASE_TRANH_CHAP_STATUS_EXPR} NOT IN ('Chua xu ly', ${tranhChapDongList}) THEN ${ageExpr(latestTienTrinhNgayTaoExpr)} ELSE NULL END) as tranh_chap_so_ngay_ton,
           (CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.lo_ke_hoach} THEN 1 ELSE 0 END) as need_lo_ke_hoach,
           (CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.tai_giai_trinh} THEN 1 ELSE 0 END) as need_tai_giai_trinh,
           (CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.chua_gt_3_ngay} THEN 1 ELSE 0 END) as need_chua_gt_3_ngay,
           (CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.chua_gt_5_ngay} THEN 1 ELSE 0 END) as need_chua_gt_5_ngay,
           (CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.dieu_hoa} THEN 1 ELSE 0 END) as need_dieu_hoa,
           (CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.b2b} THEN 1 ELSE 0 END) as need_b2b,
           (CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.nskx} THEN 1 ELSE 0 END) as need_nskx,
           (CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.loc_tong_bcn} THEN 1 ELSE 0 END) as need_loc_tong_bcn,
           (CASE WHEN ${NEED_GIAI_TRINH_CATEGORIES.vip_24h} THEN 1 ELSE 0 END) as need_vip_24h,
           ${AGE_EXPR} as tuoi_ton,
           ${COT_LOC.trang_thai_odoo.expr} as trang_thai_odoo
    FROM ${listFrom} c
    ${join}
    ${whereSql}
    ORDER BY (CASE WHEN c.nhom_kh LIKE '%VIP%' THEN 0 ELSE 1 END), ${sortExpr} ${sortDir}
  `;

  // Ghep du cot case_dvbh (theo khoa chinh, 1 bind json_each) vao cac dong da loc/sap xep - giu thu tu, cot tinh them de len sau.
  const layDuCotCa = async (dong: Record<string, unknown>[]) => {
    if (!dong.length) return dong;
    c.executionCtx.waitUntil(damBaoPoHangVe(c.env.DB));
    const { results: full } = await c.env.DB.prepare("SELECT * FROM case_dvbh WHERE id IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify(dong.map((r) => r.id)))
      .all<Record<string, unknown>>();
    const theoId = new Map(full.map((r) => [String(r.id), r]));
    // "ID đặt hàng gần nhất" (lib/donLkGanNhat.ts) - doc theo khoa chinh cho DUNG cac ca cua trang, khong JOIN vao cau loc/dem.
    const { results: dl } = await c.env.DB.prepare(
      `SELECT case_id, don_id AS don_lk_id, trang_thai AS don_lk_trang_thai, ngay_dat AS don_lk_ngay_dat, ngay_duyet AS don_lk_ngay_duyet,
              ngay_xuat AS don_lk_ngay_xuat, ngay_ktv_nhan AS don_lk_ngay_ktv_nhan, nguon AS don_lk_nguon, khop_ma_lk AS don_lk_khop_ma_lk,
              ma_lk_don AS don_lk_ma_lk, so_don AS don_lk_so_don, cap_nhat_luc AS don_lk_cap_nhat_luc
       FROM don_lk_gan_nhat WHERE case_id IN (SELECT value FROM json_each(?))`,
    )
      .bind(JSON.stringify(dong.map((r) => r.id)))
      .all<Record<string, unknown>>();
    const dlTheoId = new Map(dl.map(({ case_id, ...r }) => [String(case_id), r]));
    // Gui bao hanh theo ca + so LK Odoo bao gui BH + han BH sua tay (lib/guiBhCa.ts, 2026-11-18) - so tho, frontend tinh nhan / so ngay.
    const bh = await layGuiBhTheoCa(c.env.DB, dong.map((r) => String(r.id)));
    // v1.736: kem "ktv_hien_thi" = "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts).
    const gop: Record<string, unknown>[] = await ganKtvHienThi(
      c.env.DB,
      dong.map((r) => ({ ...(theoId.get(String(r.id)) ?? {}), ...(dlTheoId.get(String(r.id)) ?? {}), ...(bh.get(String(r.id)) ?? {}), ...r })),
    );
    // 4 cot PO theo mien cua ca (lib/poHangVeMien.ts, 2026-11-14) - cung bang voi loc/sap xep COT_LOC, doc theo ma LK cua trang.
    const maLks = [...new Set(gop.map((r) => r.last_ma_linh_kien_thieu).filter((v): v is string => typeof v === "string" && v !== ""))];
    if (!maLks.length) return gop;
    const { results: hv } = await c.env.DB.prepare("SELECT * FROM po_hang_ve_mien WHERE ma_lk IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify(maLks))
      .all<{ ma_lk: string; mien: string; du_kien: string | null; ve_gan_nhat: string | null; nm_cam_ket: string | null; so_lan_lui: number | null }>();
    const hvMap = new Map(hv.map((h) => [`${h.ma_lk}|${h.mien}`, h]));
    return gop.map((r) => {
      const ma = r.last_ma_linh_kien_thieu;
      const h = typeof ma === "string" && ma ? hvMap.get(`${ma}|${mienCaKey(r.khu_vuc as string | null)}`) : undefined;
      return h
        ? { ...r, ngay_hang_ve_du_kien_kv: h.du_kien, ngay_ve_gan_nhat_kv: h.ve_gan_nhat, ngay_nm_cam_ket: h.nm_cam_ket, so_lan_lui_dk: h.so_lan_lui }
        : r;
    });
  };

  if (isExport) {
    const { results } = await c.env.DB.prepare(`${baseQuery} LIMIT 5000`).bind(...binds).all<Record<string, unknown>>();
    return c.json({ rows: await layDuCotCa(results) });
  }

  const offset = (page - 1) * pageSize;
  const { results } = await c.env.DB.prepare(`${baseQuery} LIMIT ? OFFSET ?`)
    .bind(...binds, pageSize, offset)
    .all<Record<string, unknown>>();

  // "x / tong" khi dang loc cot: dem them 1 lan khong ap loc cot.
  let totalChuaLoc: number | undefined;
  if (coLocCot(locCot)) {
    const goc = xayWhere({ sql: "", binds: [] });
    const r0 = await c.env.DB.prepare(`SELECT COUNT(*) as total FROM ${listFrom} c ${join} ${goc.whereSql}`)
      .bind(...goc.binds)
      .first<{ total: number }>();
    totalChuaLoc = r0?.total ?? 0;
  }

  return c.json({
    rows: await layDuCotCa(results),
    page,
    pageSize,
    total: countRow?.total ?? 0,
    total_chua_loc: totalChuaLoc,
  });
});

// GET /api/cases/da-dong-manifest?thang=YYYY-MM - hash + so dong tung ngay trong thang (khong dung
// R2, khong rate-limit - chi doc bang manifest nho + cache "ly do gan nhat" co san). Client so hash
// nay voi cache IndexedDB cuc bo de biet ngay nao can goi POST /da-dong-chunks.
cases.get("/da-dong-manifest", async (c) => {
  const thang = c.req.query("thang") || new Date().toISOString().slice(0, 7);
  const { start, end } = monthBounds(thang);
  const [chunks, reasons] = await Promise.all([
    getDaDongManifest(c.env.DB, start, end),
    getDaDongReasons(c.env.DB, thang, start, end),
  ]);
  return c.json({ thang, chunks, reasons });
});

// POST /api/cases/da-dong-chunks {ngay: string[]} - tai noi dung chunk R2 cho tung ngay trong danh
// sach. Loc theo scope (khu_vuc_phu_trach) TRUOC KHI tra ve - ranh gioi bao mat, khong doi so voi
// truoc day. Loc ad-hoc (khu_vuc nguoi dung tu chon/hang/dim/id) KHONG con o server nua, chuyen het
// sang client (khong phai ranh gioi bao mat, chi la thu hep them trong pham vi da duoc phep xem).
// Rate-limit RIENG cho tung ngay (xem lib/r2DownloadRateLimit.ts) - ngay nao bi chan thi xep vao
// "throttled", KHONG chan cac ngay con lai trong cung request.
cases.post("/da-dong-chunks", async (c) => {
  const scope = scopeByKhuVuc(c);
  const user = c.get("user");
  const body = await c.req
    .json<{ ngay?: unknown; qg?: unknown; dang?: unknown }>()
    .catch(() => ({ ngay: [] as unknown, qg: undefined as unknown, dang: undefined as unknown }));
  // "Đa quốc gia" (SRS §12, Q5 - tach theo nuoc): file R2 la chung moi nuoc -> server chi tra dong cua nuoc dang xem
  // (kiem lai quyen nhu GET, chonQuocGia). Dong chunk cu chua co cot quoc_gia = VN (moi du lieu truoc 2026-10-29).
  const qg = await chonQuocGia(dbGoc(c.env.DB), user.pham_vi_quoc_gia, typeof body.qg === "string" ? body.qg : c.req.query("qg"));
  const requested = Array.isArray(body.ngay)
    ? [...new Set(body.ngay.filter((n): n is string => typeof n === "string" && /^\d{4}-\d{2}-\d{2}$/.test(n)))]
    : [];
  if (requested.length === 0) return c.json({ chunks: {}, throttled: {} });

  const allowedDates: string[] = [];
  const throttled: Record<string, { retryAfterSeconds: number }> = {};
  // SUA 2026-10-30: toi da 5 ngay/request - ca thang 1 lan lam JSON phan hoi qua lon -> 500 "RangeError: Invalid string length"
  // (Danh sach tong thang 09). Ngay vuot qua tra ve "cho" 1s, KHONG tru han muc - client moi tai theo dot 3 ngay
  // (frontend/src/lib/daDongChunkFetch.ts), client cu tu thu lai phan con lai.
  const MAX_NGAY_MOI_LAN = 5;
  for (const ngay of requested.slice(MAX_NGAY_MOI_LAN)) throttled[ngay] = { retryAfterSeconds: 1 };
  // Nuoc ngoai VN (2026-11-10): doc thang D1 theo index mot phan cua nuoc (vai chuc dong) thay vi file R2 chung toan ca VN
  // -> khong doc R2, khong tru han muc tai (han muc de bao ve R2/bang thong file lon).
  const tuD1 = qg !== null && qg !== QUOC_GIA_MAC_DINH;
  for (const ngay of tuD1 ? [] : requested.slice(0, MAX_NGAY_MOI_LAN)) {
    // Han muc tai tinh RIENG theo nuoc dang xem (khoa "ngay|NUOC"): moi nuoc co cache trinh duyet rieng, doi nut Quoc gia
    // phai tai lai ca thang - dung chung 1 han muc thi lan doi thu 2 trong 10 phut bi chan va hien 0 dong (loi v1.505).
    const quota = await checkAndConsumeDownloadQuota(c.env.DB, user.email, qg ? `${ngay}|${qg}` : ngay);
    if (quota.allowed) allowedDates.push(ngay);
    else throttled[ngay] = { retryAfterSeconds: quota.retryAfterSeconds ?? 60 };
  }

  const rawChunks = tuD1
    ? await getDaDongRowsTuD1(bocPhamVi(c.env.DB, { qg, pv: "tat_ca" }), requested.slice(0, MAX_NGAY_MOI_LAN))
    : allowedDates.length > 0
      ? await getDaDongChunks(c.env, allowedDates)
      : {};
  // dang "cot" (v1.512): { cot, dong } thay vi mang object - bo ten 82 cot lap lai o tung ca (~40% dung luong, thang 10 ~216 MB
  // giai nen). Client cu (khong gui dang) van nhan mang object.
  const dangCot = body.dang === "cot";
  const chunks: Record<string, Record<string, unknown>[] | { cot: string[]; dong: unknown[][] }> = {};
  for (const [ngay, rows] of Object.entries(rawChunks)) {
    const theoNuoc = qg === null ? rows : rows.filter((row) => ((row.quoc_gia as string | null | undefined) ?? QUOC_GIA_MAC_DINH) === qg);
    const daLoc =
      scope === null
        ? theoNuoc
        : theoNuoc.filter((row) => scope.length > 0 && typeof row.khu_vuc === "string" && scope.includes(row.khu_vuc as string));
    if (!dangCot) {
      chunks[ngay] = daLoc;
      continue;
    }
    // Hop ten cot moi dong (chunk cu/moi co the lech cot sau migration) - cot thieu o 1 dong = null.
    const cot = [...new Set(daLoc.flatMap((row) => Object.keys(row)))];
    chunks[ngay] = { cot, dong: daLoc.map((row) => cot.map((k) => row[k] ?? null)) };
  }

  return c.json({ chunks, throttled });
});

// GET /api/cases/search?q= - tra cuu nhanh theo ID hoac Serial (TopBar). Tra ve MANG "matches" (khong
// phai 1 ID duy nhat) - tim theo ID luon ra dung 1 ca, nhung tim theo Serial co the trung nhieu ca
// (cung 1 san pham qua nhieu lan bao hanh) - frontend tu quyet dinh mo thang 1 ca (0-1 ket qua) hay
// hien popup danh sach (>1 ket qua, tai dung style "Chuoi lich su theo serial" cua CaseDetail).
// "id = ?" la index seek (PRIMARY KEY), "seri_san_pham = ?" cung co index rieng (idx_case_seri,
// migration 0001) - ca 2 nhanh deu la index-seek theo gia tri chinh xac, KHONG quet toan bang, chi
// phi ty le voi so ca thuc su trung (thuong vai ca), khong dang ngai du khong co LIMIT chan tren
// (van them LIMIT cho an toan truong hop hiem serial la gia tri rac dung chung hang chuc ca).
cases.get("/search", async (c) => {
  const q = (c.req.query("q") ?? "").trim();
  if (!q) return c.json({ matches: [] });
  // Khong phan biet hoa/thuong (loi 2026-11-13: go "sc261026817" khong ra SC261026817). KHONG dung COLLATE NOCASE (bo index
  // khoa chinh / seri -> quet ca bang) - khop 3 bien the nguyen van / HOA / thuong, moi bien the van la index seek.
  const bienThe = JSON.stringify([...new Set([q, q.toUpperCase(), q.toLowerCase()])]);

  const scope = scopeByKhuVuc(c);
  const scopeClause = khuVucWhereClause(scope, "c.khu_vuc");
  // "can_giai_trinh_lap" (CHOT 2026-08-12) - khop CHINH XAC dieu kien "eligible_for_eval" cua
  // getCaLapDetection() (caLap.ts) CONG THEM gl.chot_danh_gia_lap IS NULL (GS CHUA danh gia) - dung
  // de TopBar lam noi bat trong popup ket qua tim theo Serial nhung ca dang thuc su bi tinh vao "Ca
  // lap can danh gia" (tab "Can danh gia" cua module Ca lap), giup nguoi dung nhan ra ngay khong can
  // mo tung ca. Chi 1 LEFT JOIN theo case_id (PRIMARY KEY cua giai_trinh_lap) tren toi da 20 dong da
  // loc san boi id/seri_san_pham (index seek) - khong dang ke thay doi chi phi doc so voi truoc.
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.khach_hang, c.khu_vuc, c.thoi_gian_cskh_tiep_nhan, c.thoi_gian_hoan_thanh, c.tien_do_hoan_thanh,
            ${ktvHienThiSql("c.")} AS ky_thuat_vien, c.cach_thuc_xu_ly, c.link_crm,
            (c.ca_lap_prior_ht IS NOT NULL AND c.huy_bo_at IS NULL
             AND (julianday(c.thoi_gian_hoan_thanh) - julianday(c.ca_lap_prior_ht)) <= ${NGUONG_NGAY_LAP}
             AND gl.chot_danh_gia_lap IS NULL) as can_giai_trinh_lap
     FROM case_hieu_luc c LEFT JOIN giai_trinh_lap gl ON gl.case_id = c.id
     WHERE (c.id IN (SELECT value FROM json_each(?)) OR c.seri_san_pham IN (SELECT value FROM json_each(?)))${scopeClause.sql}
     ORDER BY c.thoi_gian_hoan_thanh DESC LIMIT 20`,
  )
    .bind(bienThe, bienThe, ...scopeClause.binds)
    .all();

  if (results.length > 0) return c.json({ matches: results });

  // Sua 2026-11-06 ("tim ID SC261012748 bao khong thay du co tren he thong"): khong ra ket qua thi tra kem LY DO de
  // nguoi dung biet vi sao (truoc day chi 1 cau "khong tim thay"). Doc BANG GOC case_dvbh (van qua proxy quoc gia ->
  // ca nuoc khac khong lo), khong loc khu vuc/huy - chi tra ma ly do, khong tra du lieu ca ngoai quyen. Toi da vai dong
  // theo id/seri (index seek), chi chay khi khong co ket qua.
  const { results: tho } = await c.env.DB.prepare(
    `SELECT c.khu_vuc, c.huy_bo_at FROM case_dvbh c WHERE (c.id IN (SELECT value FROM json_each(?)) OR c.seri_san_pham IN (SELECT value FROM json_each(?))) LIMIT 20`,
  )
    .bind(bienThe, bienThe)
    .all<{ khu_vuc: string | null; huy_bo_at: string | null }>();
  let ly_do: "khong_co" | "da_huy" | "ngoai_khu_vuc" = "khong_co";
  if (tho.length > 0) {
    const conHieuLuc = tho.filter((r) => r.huy_bo_at === null);
    if (conHieuLuc.length === 0) ly_do = "da_huy";
    else if (scope !== null && conHieuLuc.every((r) => !r.khu_vuc || !scope.includes(r.khu_vuc))) ly_do = "ngoai_khu_vuc";
  }
  return c.json({ matches: [], ly_do });
});

// GET /api/cases/counts - so luong tung tab Backlog trong 1 query (cho hien thi "Chua giai trinh (4500)")
// Boc qua cachedReport (xem lib/reportCache.ts) - domain phu thuoc: cases, giai_trinh, settings (bang
// R5 trong YEU_CAU_BAO_CAO_TINH_SAN.md). Params dua vao key: khu_vuc (ad-hoc) + cac dim con lai trong
// REPORT_DIMS + scope khu_vuc theo vai tro (khong phu thuoc vai_tro/email nen khong can them).
cases.get("/counts", async (c) => {
  const scope = scopeByKhuVuc(c);
  const params = readReportFilterParams(c);
  const key = buildReportKey("cases/counts", params, scope);
  const data = await cachedReport(c.env.DB, key, ["cases", "giai_trinh", "settings"], () => computeCasesCounts(c.env.DB, params, scope));
  return c.json(data);
});

// GET /api/cases/backlog-stats - tong ton hien tai theo nguong tuoi (1/3/7/14 ngay) + phan bo tuoi
// ca ton (cho bieu do) + co cau theo ly do cham gan nhat
// R9.1 (YEU_CAU_BAO_CAO_TINH_SAN.md): computeBacklogStats() tu goi cachedReport 3 lan doc lap ben
// trong (domain rieng cho phan thuan case_dvbh vs phan can JOIN giai_trinh) - route KHONG boc them
// 1 lop cachedReport gop domain nua de tranh luu trung du lieu (xem chu thich computeBacklogStats).
cases.get("/backlog-stats", async (c) => {
  const scope = scopeByKhuVuc(c);
  const params = readReportFilterParams(c);
  const data = await computeBacklogStats(c.env.DB, params, scope);
  return c.json(data);
});

// GET /api/cases/backlog-by-khu-vuc?dim= - bao cao ca dang TON (thoi diem hien tai, khong theo
// thang) nhom theo 1 cot bat ky trong REPORT_DIMS (mac dinh khu_vuc): tong ton + tung nguong tuoi
// (1/3/7/14 ngay), so ca thieu linh kien, so/ty le da giai trinh, va 5 nhom "can giai trinh" (dung
// chung dinh nghia needGiaiTrinh.ts voi phan con lai cua he thong). Tra ten cot nhom chung la "nhom".
// R9.2 (YEU_CAU_BAO_CAO_TINH_SAN.md): computeBacklogByKhuVuc() tu goi cachedReport 2 lan doc lap
// ben trong (domain rieng cho phan thuan case_dvbh vs phan can JOIN giai_trinh/settings) - route
// KHONG boc them 1 lop cachedReport gop domain nua (xem chu thich computeBacklogByKhuVuc). "dim"
// van validate qua REPORT_DIMS truoc, tra 400 NGOAI moi cache.
cases.get("/backlog-by-khu-vuc", async (c) => {
  const dimKey = c.req.query("dim") ?? "khu_vuc";
  if (!REPORT_DIMS[dimKey]) return c.json({ error: "INVALID_DIM" }, 400);

  const scope = scopeByKhuVuc(c);
  const params = { ...readReportFilterParams(c), dim: dimKey };
  const data = await computeBacklogByKhuVuc(c.env.DB, params, scope);
  return c.json(data);
});

// GET /api/cases/backlog-daily?khu_vuc= - "Bao cao ngay 08:00" cho Quan ly ton (dong bang + delta
// trong ngay, xem lib/dailySnapshot.ts). Khong kem "khu_vuc" (hoac khong co y nghia - xem duoi): doc
// snapshot theo vai_tro (getBacklogDailyWithDelta), CHI dung khi Quan ly ton khong co bo loc phu nao
// dang bat (isFrozenEligible o frontend). Kem "khu_vuc" DUNG 1 gia tri (khong phai gia tri ao
// __QLDVBH__, khong phai danh sach nhieu khu_vuc cach nhau dau phay - frontend chi gui khi
// isSingleKhuVucOnly): doc snapshot rieng cho khu_vuc do (getBacklogDailyForKhuVuc, xem
// generateKhuVucBacklogSnapshots) - PHAI kiem tra quyen qua scopeByKhuVuc TRUOC (Giam sat khong duoc
// xem khu_vuc ngoai pham vi phu trach). Kem "khu_vuc=__QLDVBH__" (CHOT 2026-08-01, chu he thong phat
// hien "Tat ca DVBH" truoc do roi ve so song): cong don snapshot cua TUNG khu_vuc thuc te co chua
// "qldvbh" trong ten (getBacklogDailyForKhuVucGroup) - loc theo scope TRUOC khi cong (Giam sat chi
// duoc cong nhung khu_vuc nam trong khu_vuc_phu_trach cua minh). Tra null neu khong co snapshot y
// nghia (Giam sat chua gan khu_vuc_phu_trach nao, giong /dashboard/daily-report).
// 2026-11-06: boc cachedReport ca 4 nhanh - truoc day TINH SONG moi lan goi (so "da giai trinh tu 08:00" cua tung nhom, hang
// tram truy van moi lan mo trang) va la nguon chinh cua "D1 DB is overloaded" buoi toi 06/11. Tag = domain cases/giai_trinh/settings
// + dau van tay so chot 08:00 cua dung cac scope (daily_snapshot, khong bump domain) + so dong chot 17h30 hom nay + so ngay loai tru
// trong thang (settings_giai_trinh_exclude_ngay ghi khong bump domain) - doi bat ky nguon nao thi tinh lai, con lai dung cache.
async function backlogDailyCached<T>(db: D1Database, bien: string, scopeKeys: string[], compute: () => Promise<T>): Promise<T> {
  const ngay = getVnDateStr();
  const monthStart = `${ngay.slice(0, 7)}-01`;
  const st = await db
    .prepare(
      `SELECT COALESCE(MAX(generated_at), '') AS g, COUNT(*) AS n,
              (SELECT COUNT(*) FROM giai_trinh_daily_log WHERE ngay = ?) AS l,
              (SELECT COUNT(*) || ':' || COALESCE(MAX(rowid), 0) || ':' || COALESCE(SUM(length(khu_vuc)), 0) FROM settings_giai_trinh_exclude_ngay WHERE ngay >= ?) AS x
       FROM daily_snapshot WHERE ngay = ? AND scope_key IN (SELECT value FROM json_each(?))`,
    )
    .bind(ngay, monthStart, ngay, JSON.stringify(scopeKeys))
    .first<{ g: string; n: number; l: number; x: string }>();
  return cachedReport(db, `rpt:cases/backlog-daily|${bien}`, ["cases", "giai_trinh", "settings"], compute, `snap:${st?.g}#${st?.n}|log:${st?.l}|ex:${st?.x}`);
}

// Tach than route thanh ham (2026-11-07) de endpoint gop /man-quan-ly-ton dung chung - null = khu vuc ngoai pham vi (403).
async function docBacklogDaily(c: Context<{ Bindings: Env }>): Promise<unknown | null> {
  const khuVucParam = c.req.query("khu_vuc");
  if (khuVucParam === QLDVBH_FILTER_VALUE) {
    const scope = scopeByKhuVuc(c);
    let list = await layKhuVucQldvbh(c.env.DB);
    if (scope !== null) list = list.filter((kv) => scope.includes(kv));
    list = [...list].sort();
    const data = await backlogDailyCached(c.env.DB, `nhom:${list.join(",")}`, list.map(buildKhuVucFilterScopeKey), () => getBacklogDailyForKhuVucGroup(c.env.DB, list));
    return data;
  }
  const isSingleKhuVuc = !!khuVucParam && khuVucParam !== QLDVBH_FILTER_VALUE && !khuVucParam.includes(",");
  if (isSingleKhuVuc) {
    const scope = scopeByKhuVuc(c);
    if (scope !== null && !scope.includes(khuVucParam)) {
      return null;
    }
    const data = await backlogDailyCached(c.env.DB, `kv:${khuVucParam}`, [buildKhuVucFilterScopeKey(khuVucParam)], () => getBacklogDailyForKhuVuc(c.env.DB, khuVucParam));
    return data;
  }
  // CHOT 2026-10-20 (huong 1): chon NHIEU khu vuc le cung doc dong bang 08:00 - cong snapshot rieng tung khu vuc (giong
  // nhom "Tat ca DVBH" o tren), thay vi roi ve so song (truoc day 2 nguoi cung pham vi thay 2 so khac nhau tuy cach chon).
  // Khu vuc ngoai pham vi xem cua nguoi dung bi bo qua (khong 403), giong nhanh nhom QLDVBH.
  if (khuVucParam && khuVucParam.includes(",")) {
    const scope = scopeByKhuVuc(c);
    const list = [...new Set(khuVucParam.split(",").map((v) => v.trim()).filter(Boolean))].filter((kv) => scope === null || scope.includes(kv)).sort();
    const data = await backlogDailyCached(c.env.DB, `nhom:${list.join(",")}`, list.map(buildKhuVucFilterScopeKey), () => getBacklogDailyForKhuVucGroup(c.env.DB, list));
    return data;
  }
  // Nhanh mac dinh: snapshot theo vai tro (getSnapshotForUser) - khoa = bien the vai tro + khu vuc phu trach (Giam sat).
  const user = c.get("user");
  const variant = roleVariantOf(user.vai_tro);
  const kvList = variant === "giam_sat" ? user.khu_vuc_phu_trach : [];
  const data = await backlogDailyCached(c.env.DB, `vt:${variant}:${[...kvList].sort().join(",")}`, [buildSnapshotScopeKey(variant, kvList)], () => getBacklogDailyWithDelta(c.env.DB, user));
  return data;
}

cases.get("/backlog-daily", async (c) => {
  const data = await docBacklogDaily(c);
  if (data === null) return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  return c.json(data);
});

// GET /api/cases/giai-trinh-daily-trend?days=14 (hoac ?tu_ngay=&den_ngay=) - bang lich su "ty le giai
// trinh trong ngay" theo khu vuc, chot 1 lan/ngay luc 17h30 (xem giai_trinh_daily_log migration 0040
// + cron DAILY_LOG_1730_CRON trong index.ts). Day la du lieu LICH SU (khong the tinh song theo bo
// loc tuy y) - loc theo quyen khu vuc (scopeByKhuVuc) va lua chon khu_vuc chung; khong loc theo cac
// thuoc tinh ca khong duoc luu trong log. "tu_ngay"/"den_ngay" (them 2026-08-28, phuc vu nut "Tai ca thang" cua
// BacklogModule.tsx) - khi truyen CA HAI, uu tien dung khoang ngay tuong minh nay THAY THE "days"
// (khong gioi han 60 ngay nhu "days", vi 1 thang bat ky <=31 ngay la du an toan).
async function docGiaiTrinhTrend(c: Context<{ Bindings: Env }>) {
  // v1.763: lich su chot truoc khi tach khu vuc PH mang ten goc "MM" -> pham vi co khu vuc con thi doc kem (lib/nhomTramPh.ts).
  const scope = await phamViLichSuCoKhuVucGoc(dbGoc(c.env.DB), scopeByKhuVuc(c));
  const scopeClause = khuVucWhereClause(scope, "khu_vuc");
  const area = khuVucAdHocClause("khu_vuc", c.req.query("khu_vuc"));
  const tuNgay = c.req.query("tu_ngay");
  const denNgay = c.req.query("den_ngay");
  const useRange = !!tuNgay && !!denNgay;
  const ngayWhereSql = useRange ? "ngay >= ? AND ngay <= ?" : "ngay >= date('now', '+7 hours', ?)";
  const ngayBinds: unknown[] = useRange ? [tuNgay, denNgay] : [`-${Math.min(60, Math.max(1, Number(c.req.query("days") ?? 14)))} days`];

  // "excludedNgay" - danh sach ngay/khu_vuc bi loai tru khoi luy ke/ty le thang (settings_giai_trinh_
  // exclude_ngay, migration 0046) DO ADMIN THEM TAY - CHUA gom Chu nhat (quy tac cung, frontend tu
  // tinh qua getUTCDay() nhu backend, khong can server gui - xem BacklogModule.tsx isNgayExcluded).
  const [{ results }, { results: exclusionResults }] = await Promise.all([
    c.env.DB.prepare(
      `SELECT ngay, khu_vuc, can_giai_trinh, da_giai_trinh FROM giai_trinh_daily_log
       WHERE ${ngayWhereSql}${scopeClause.sql}${area.sql}
       ORDER BY khu_vuc ASC, ngay DESC`,
    )
      .bind(...ngayBinds, ...scopeClause.binds, ...area.binds)
      .all<{ ngay: string; khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }>(),
    c.env.DB.prepare(`SELECT ngay, khu_vuc, ghi_chu FROM settings_giai_trinh_exclude_ngay WHERE ${ngayWhereSql}`)
      .bind(...ngayBinds)
      .all<{ ngay: string; khu_vuc: string; ghi_chu: string | null }>(),
  ]);

  const byKhuVuc = new Map<string, { ngay: string; can_giai_trinh: number; da_giai_trinh: number }[]>();
  for (const r of results) {
    const arr = byKhuVuc.get(r.khu_vuc) ?? [];
    arr.push({ ngay: r.ngay, can_giai_trinh: r.can_giai_trinh, da_giai_trinh: r.da_giai_trinh });
    byKhuVuc.set(r.khu_vuc, arr);
  }
  const rows = Array.from(byKhuVuc.entries()).map(([khu_vuc, days]) => ({ khu_vuc, days }));
  // "suaTay" (v1.659): cac lan Admin sua tay so da GT trong khoang - bang chung (khong doi ten theo pham vi) loc bang cot pham_vi.
  // dbGoc: bang nay khong co ban sao theo pham vi. Loi doc (vd chua chay migration 0180) -> [] (khong lam hong bang chinh).
  const phamViHauTo = hauToPhamVi({ qg: quocGiaCua(c.env.DB), pv: phamViCua(c.env.DB) });
  let suaTay: { ngay: string; khu_vuc: string; can_giai_trinh: number; da_cu: number; da_moi: number; ly_do: string; nguoi_sua: string; sua_luc: string }[] = [];
  if (useRange) {
    try {
      suaTay = (
        await dbGoc(c.env.DB)
          .prepare(
            `SELECT ngay, khu_vuc, can_giai_trinh, da_cu, da_moi, ly_do, nguoi_sua, sua_luc FROM giai_trinh_daily_log_sua
             WHERE pham_vi = ? AND ngay >= ? AND ngay <= ? ORDER BY id`,
          )
          .bind(phamViHauTo, tuNgay, denNgay)
          .all<(typeof suaTay)[number]>()
      ).results;
    } catch (err) {
      console.error("docGiaiTrinhTrend: doc giai_trinh_daily_log_sua loi", err);
    }
  }
  // Dong "Tất cả khu vực" cua nuoc khac khong ap cho nuoc dang xem (2026-11-25); dong cua nuoc nay tra ve '__ALL__' nhu cu.
  return { rows, excludedNgay: locLoaiTruTheoNuoc(exclusionResults, quocGiaCua(c.env.DB)), suaTay };
}

// PUT /api/cases/giai-trinh-daily-log (Admin, 2026-11-25 v1.659) - sua tay so "da giai trinh" cua 1 o (ngay x khu vuc) trong so chot
// 17h30 cua DUNG pham vi dang xem (than gui qg + pv vi request ghi khong duoc boc pham vi). Than: { ngay, khu_vuc: string[] (moi ma
// goc cua dong da gop - B2B cu/moi), da_giai_trinh, ly_do, qg?, pv? }. Chi sua da_giai_trinh trong [0, can_giai_trinh]; can giu nguyen.
// Ghi nhat ky giai_trinh_daily_log_sua cung batch. Bump "giai_trinh" de cache "Bao cao ton theo khu vuc" (luy ke thang) tinh lai.
// Pham vi khac (vd NSKX / Khong NSKX khi sua o "Tat ca") KHONG tu doi theo.
cases.put("/giai-trinh-daily-log", requireRole("Admin"), async (c) => {
  const body = await c.req.json<{ ngay?: string; khu_vuc?: string[]; da_giai_trinh?: number; ly_do?: string; qg?: string; pv?: string }>();
  const ngay = (body.ngay ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay)) return c.json({ error: "INVALID_NGAY", message: "Ngày không hợp lệ" }, 400);
  const dsKv = [...new Set((body.khu_vuc ?? []).map((k) => String(k).trim()).filter(Boolean))].slice(0, 20);
  if (!dsKv.length) return c.json({ error: "MISSING_KHU_VUC", message: "Thiếu khu vực" }, 400);
  const daMoi = Number(body.da_giai_trinh);
  if (!Number.isInteger(daMoi) || daMoi < 0) return c.json({ error: "INVALID_SO", message: "Số đã giải trình phải là số nguyên ≥ 0" }, 400);
  const lyDo = (body.ly_do ?? "").trim();
  if (!lyDo) return c.json({ error: "MISSING_LY_DO", message: "Cần nhập lý do sửa" }, 400);
  const user = c.get("user");
  const goc = dbGoc(c.env.DB);
  const qg = await chonQuocGia(goc, user.pham_vi_quoc_gia, body.qg);
  const pham = { qg, pv: docPhamVi(body.pv) };
  const db = bocPhamVi(goc, pham);
  const { results } = await db
    .prepare(`SELECT khu_vuc, can_giai_trinh, da_giai_trinh FROM giai_trinh_daily_log WHERE ngay = ? AND khu_vuc IN (SELECT value FROM json_each(?))`)
    .bind(ngay, JSON.stringify(dsKv))
    .all<{ khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }>();
  if (results.length === 0) return c.json({ error: "NOT_FOUND", message: "Ngày này chưa có số chốt của khu vực" }, 404);
  if (results.length > 1) return c.json({ error: "NHIEU_DONG", message: "Khu vực có nhiều dòng chốt trong ngày (mã cũ/mới) - chưa sửa được ở đây" }, 409);
  const dong = results[0];
  if (daMoi > dong.can_giai_trinh) return c.json({ error: "VUOT_CAN", message: `Không được lớn hơn số cần giải trình (${dong.can_giai_trinh})` }, 400);
  if (daMoi === dong.da_giai_trinh) return c.json({ ok: true, khongDoi: true });
  await db.batch([
    db.prepare("UPDATE giai_trinh_daily_log SET da_giai_trinh = ? WHERE ngay = ? AND khu_vuc = ?").bind(daMoi, ngay, dong.khu_vuc),
    goc
      .prepare(
        `INSERT INTO giai_trinh_daily_log_sua (pham_vi, ngay, khu_vuc, can_giai_trinh, da_cu, da_moi, ly_do, nguoi_sua, sua_luc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(hauToPhamVi(pham), ngay, dong.khu_vuc, dong.can_giai_trinh, dong.da_giai_trinh, daMoi, lyDo, user.email, nowVN()),
  ]);
  await bumpVersions(goc, ["giai_trinh"]);
  return c.json({ ok: true, khu_vuc: dong.khu_vuc, da_cu: dong.da_giai_trinh, da_moi: daMoi, can: dong.can_giai_trinh });
});

// Each case contributes its last explanation WITHIN the requested month, including closed cases.
// Drive by idx_giai_trinh_ngay; correlated lookup uses idx_giai_trinh_case_ngay.
cases.get("/giai-trinh-ly-do-thang", async (c) => {
  const thang = c.req.query("thang") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(thang)) return c.json({ error: "INVALID_MONTH" }, 400);
  const scope = scopeByKhuVuc(c);
  const areaParam = c.req.query("khu_vuc");
  const key = buildReportKey("cases/giai-trinh-ly-do-thang-v3", { thang, khu_vuc: areaParam }, scope);
  return c.json(await cachedReport(c.env.DB, key, ["cases", "giai_trinh"], async () => {
    return computeExplanationReasons(c.env.DB, thang, scope, areaParam);
  }).then(async (kq) => {
    // Gom theo MA tram/KTV, hien ten moi nhat (lib/ktvTen.ts, 2026-11-17).
    const bang = await layBangTenKtv(c.env.DB);
    return { ...kq, rows: gopDongTheoKtv(kq.rows as Record<string, unknown>[], bang, ["tram"], ["khu_vuc", "ly_do"]) };
  }));
});

cases.get("/giai-trinh-daily-trend", async (c) => c.json(await docGiaiTrinhTrend(c)));

// GET /api/cases/giai-trinh-tam-tinh?khu_vuc= (2026-11-17, v1.622) - nut "Kiem tra hom nay" cua bang "Ty le giai trinh theo ngay":
// SO TAM TINH cua ngay hom nay truoc khi cron 17:30 chot vao giai_trinh_daily_log. DUNG CHUNG computeTonDailyEntries voi
// chotGiaiTrinhDailyLog (snapshot 08:00 "khac|all" cua pham vi/quoc gia dang xem + ca da giai trinh tu luc do) nen so khop
// voi so se chot (tru cac giai trinh phat sinh sau luc bam). KHONG ghi gi vao D1 (khong log chot, khong precomputed_cache).
// Chi chay khi nguoi dung bam (frontend enabled:false) - ~1 dong snapshot + so dong giai_trinh tu 08:00 hom nay. Cache trong
// isolate 60 giay theo (quoc gia, pham vi NSKX, ngay) de bam lien tuc / nhieu nguoi cung luc khong doc lai; quyen khu vuc +
// bo loc khu_vuc ap TRONG BO NHO sau cache.
const tamTinhGiaiTrinhCache = new Map<string, { het: number; ngay: string; tinhLuc: string; rows: { khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }[] } | null>();
cases.get("/giai-trinh-tam-tinh", async (c) => {
  const db = c.env.DB;
  const khoa = `${quocGiaCua(db) ?? "*"}|${phamViCua(db)}|${nowVN().slice(0, 10)}`;
  let kq = tamTinhGiaiTrinhCache.get(khoa);
  if (!kq || kq.het < Date.now()) {
    const computed = await computeTonDailyEntries(db);
    kq = computed
      ? {
          het: Date.now() + 60_000,
          ngay: computed.ngay,
          tinhLuc: nowVN(),
          rows: computed.entries.map(([khu_vuc, bucket], i) => ({ khu_vuc, can_giai_trinh: bucket.count, da_giai_trinh: computed.resolvedList[i] })),
        }
      : null;
    if (kq) tamTinhGiaiTrinhCache.set(khoa, kq);
  }
  if (!kq) return c.json({ error: "SNAPSHOT_NOT_READY", message: "Chưa có báo cáo 08:00 hôm nay nên chưa tạm tính được." }, 409);
  const scope = scopeByKhuVuc(c);
  const khop = khuVucNameMatcher(c.req.query("khu_vuc"));
  const rows = kq.rows.filter((r) => (scope === null || scope.includes(r.khu_vuc)) && khop(r.khu_vuc));
  return c.json({ ngay: kq.ngay, tinh_luc: kq.tinhLuc, rows });
});

// GET /api/cases/giai-trinh-chi-tiet-ngay?ngay=YYYY-MM-DD&ds_khu_vuc=a,b (2026-12-05) - bam 1 o ngay cua bang "Tỷ lệ giải trình theo ngày":
// giai thich TUNG CA trong danh sach "can giai trinh" (baseline 08:00) cua ngay do. Nguon danh sach ID: giai_trinh_ds_id_ngay (luu luc chot
// 17h30, migration 0186) -> neu chua co thi daily_snapshot "khac|all" cua ngay do (chi giu 7 ngay; ngay da qua thi ghi bu vao 0186).
// Danh gia moi ca theo log giai_trinh SAU moc 08:00: lan dau <= luc chot 17h30 = "dung_han"; sau 17h30 = "muon"; khong co = "chua".
// Ds khu vuc: ma goc (da gop B2B cu/moi), rong = moi khu vuc trong quyen. Khong cache (chi chay khi bam, doc theo PK + idx giai_trinh).
cases.get("/giai-trinh-chi-tiet-ngay", async (c) => {
  const ngay = (c.req.query("ngay") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay)) return c.json({ error: "INVALID_NGAY", message: "Ngày không hợp lệ" }, 400);
  const db = c.env.DB;
  const goc = dbGoc(db);
  const pv = hauToPhamVi({ qg: quocGiaCua(db), pv: phamViCua(db) });
  const homNay = getVnDateStr();
  const scope = await phamViLichSuCoKhuVucGoc(goc, scopeByKhuVuc(c)); // v1.763: ngay cu truoc khi tach PH mang ten "MM"
  const dsYeuCau = new Set((c.req.query("ds_khu_vuc") ?? "").split(",").map((s) => s.trim()).filter(Boolean));
  const khop = (kv: string) => (scope === null || scope.includes(kv)) && (dsYeuCau.size === 0 || dsYeuCau.has(kv));

  type DongDs = { khu_vuc: string; ids: string[]; moc_luc: string; chot_luc: string };
  let nguon: "chot" | "snapshot" | "tam_tinh" = "chot";
  let ds: DongDs[] = [];
  try {
    const { results } = await goc
      .prepare("SELECT khu_vuc, ids, moc_luc, chot_luc FROM giai_trinh_ds_id_ngay WHERE pham_vi = ? AND ngay = ?")
      .bind(pv, ngay)
      .all<{ khu_vuc: string; ids: string; moc_luc: string; chot_luc: string }>();
    ds = results.map((r) => ({ khu_vuc: r.khu_vuc, ids: JSON.parse(r.ids) as string[], moc_luc: r.moc_luc, chot_luc: r.chot_luc }));
  } catch (err) {
    console.error("giai-trinh-chi-tiet-ngay: doc giai_trinh_ds_id_ngay loi", err);
  }
  if (ds.length === 0) {
    const snap = await db
      .prepare("SELECT generated_at, payload FROM daily_snapshot WHERE ngay = ? AND scope_key = ?")
      .bind(ngay, buildSnapshotScopeKey("khac", []))
      .first<{ generated_at: string; payload: string }>();
    const theoKv = snap ? ((JSON.parse(snap.payload) as { tonCanGiaiTrinhByKhuVuc?: Record<string, { ids: string[] }> }).tonCanGiaiTrinhByKhuVuc ?? {}) : {};
    if (!snap || Object.keys(theoKv).length === 0) {
      return c.json({ ngay, nguon: null, khongCoDs: true, moc_luc: null, chot_luc: null, soChot: [], rows: [] });
    }
    const chotLuc = `${ngay} 17:30:00`;
    ds = Object.entries(theoKv).map(([khu_vuc, b]) => ({ khu_vuc, ids: [...new Set(b.ids.map(String))], moc_luc: snap.generated_at, chot_luc: chotLuc }));
    nguon = ngay === homNay ? "tam_tinh" : "snapshot";
    // Ngay da qua ma chua co dong 0186 (vd truoc khi co tinh nang): ghi bu de con xem duoc sau khi daily_snapshot bi xoa (7 ngay).
    if (ngay < homNay) {
      try {
        const stmts = ds.map((d) =>
          goc
            .prepare(
              `INSERT INTO giai_trinh_ds_id_ngay (pham_vi, ngay, khu_vuc, ids, moc_luc, chot_luc, nguon) VALUES (?, ?, ?, ?, ?, ?, 'snapshot')
               ON CONFLICT(pham_vi, ngay, khu_vuc) DO NOTHING`,
            )
            .bind(pv, ngay, d.khu_vuc, JSON.stringify(d.ids), d.moc_luc, d.chot_luc),
        );
        for (let i = 0; i < stmts.length; i += 50) await goc.batch(stmts.slice(i, i + 50));
      } catch (err) {
        console.error("giai-trinh-chi-tiet-ngay: ghi bu giai_trinh_ds_id_ngay loi", err);
      }
    }
  }
  ds = ds.filter((d) => khop(d.khu_vuc));

  // So chot (giai_trinh_daily_log cua pham vi dang xem) de doi chieu voi so tinh lai tu log.
  const { results: soChot } = await db
    .prepare("SELECT khu_vuc, can_giai_trinh, da_giai_trinh FROM giai_trinh_daily_log WHERE ngay = ?")
    .bind(ngay)
    .all<{ khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }>();

  const kvCuaCa = new Map<string, string>();
  for (const d of ds) for (const id of d.ids) if (!kvCuaCa.has(id)) kvCuaCa.set(id, d.khu_vuc);
  const ids = [...kvCuaCa.keys()];
  const mocLuc = ds.reduce((m, d) => (m === "" || d.moc_luc < m ? d.moc_luc : m), "");
  const chotLuc = ds.reduce((m, d) => (d.chot_luc > m ? d.chot_luc : m), "");
  if (ids.length === 0) {
    return c.json({ ngay, nguon, khongCoDs: false, moc_luc: mocLuc || null, chot_luc: chotLuc || null, soChot: soChot.filter((r) => khop(r.khu_vuc)), rows: [] });
  }

  // Log giai trinh sau moc 08:00 (toi da 31 ngay sau) + thong tin ca. idx_giai_trinh_case_ngay -> doc theo tung case_id.
  const json = JSON.stringify(ids);
  const [{ results: logs }, { results: caRows }, bangKtv] = await Promise.all([
    db
      .prepare(
        `SELECT CAST(g.case_id AS TEXT) AS case_id, g.ngay_giai_trinh, g.nguoi_giai_trinh, u.ten AS ten_nguoi, g.ly_do_cham, g.noi_dung
         FROM giai_trinh g LEFT JOIN users u ON u.email = g.nguoi_giai_trinh
         WHERE g.case_id IN (SELECT value FROM json_each(?)) AND g.ngay_giai_trinh > ? AND g.ngay_giai_trinh < date(?, '+32 days')
         ORDER BY g.ngay_giai_trinh ASC`,
      )
      .bind(json, mocLuc, ngay)
      .all<{ case_id: string; ngay_giai_trinh: string; nguoi_giai_trinh: string; ten_nguoi: string | null; ly_do_cham: string | null; noi_dung: string | null }>(),
    db
      .prepare(
        `SELECT CAST(id AS TEXT) AS id, khach_hang, ${ktvHienThiSql("")} AS ky_thuat_vien, hang, nhom_san_pham, tien_do_hoan_thanh, thoi_gian_cskh_tiep_nhan
         FROM case_dvbh WHERE id IN (SELECT value FROM json_each(?))`,
      )
      .bind(json)
      .all<{ id: string; khach_hang: string | null; ky_thuat_vien: string | null; hang: string | null; nhom_san_pham: string | null; tien_do_hoan_thanh: string | null; thoi_gian_cskh_tiep_nhan: string | null }>(),
    layBangTenKtv(db),
  ]);
  const caTheoId = new Map(caRows.map((r) => [r.id, r]));
  const logTheoCa = new Map<string, typeof logs>();
  for (const l of logs) {
    const arr = logTheoCa.get(l.case_id) ?? [];
    arr.push(l);
    logTheoCa.set(l.case_id, arr);
  }
  const chotCuaKv = new Map(ds.map((d) => [d.khu_vuc, d]));
  const rows = ids.map((id) => {
    const kv = kvCuaCa.get(id)!;
    const moc = chotCuaKv.get(kv)!;
    const ca = caTheoId.get(id);
    const ls = (logTheoCa.get(id) ?? []).filter((l) => l.ngay_giai_trinh > moc.moc_luc);
    const dau = ls[0];
    const trongNgay = ls.filter((l) => l.ngay_giai_trinh <= moc.chot_luc).length;
    const danhGia = !dau ? "chua" : dau.ngay_giai_trinh <= moc.chot_luc ? "dung_han" : "muon";
    return {
      case_id: id,
      khu_vuc: kv,
      khach_hang: ca?.khach_hang ?? null,
      ktv: ca ? tenKtvChuan(bangKtv, ca.ky_thuat_vien) : null,
      hang: ca?.hang ?? null,
      nhom_san_pham: ca?.nhom_san_pham ?? null,
      tien_do: ca?.tien_do_hoan_thanh ?? null,
      tiep_nhan: ca?.thoi_gian_cskh_tiep_nhan ?? null,
      danh_gia: danhGia,
      gt_luc: dau?.ngay_giai_trinh ?? null,
      gt_nguoi: dau ? dau.ten_nguoi || dau.nguoi_giai_trinh : null,
      gt_email: dau?.nguoi_giai_trinh ?? null,
      gt_ly_do: dau?.ly_do_cham ?? null,
      gt_noi_dung: dau?.noi_dung ?? null,
      so_lan_trong_ngay: trongNgay,
      lich_su: ls.slice(0, 10).map((l) => ({ luc: l.ngay_giai_trinh, nguoi: l.ten_nguoi || l.nguoi_giai_trinh, ly_do: l.ly_do_cham, noi_dung: l.noi_dung })),
    };
  });
  return c.json({ ngay, nguon, khongCoDs: false, moc_luc: mocLuc, chot_luc: chotLuc, soChot: soChot.filter((r) => khop(r.khu_vuc)), rows });
});

// GET /api/cases/man-quan-ly-ton?khu_vuc=&xu_huong=1&days=14 (2026-11-07) - man "Quan ly ton" KEO 1 LAN: gop 4 API truoc day goi
// rieng (backlog-stats, counts, backlog-daily, giai-trinh-daily-trend) vao 1 request -> 1 lan xac thuc/doc user thay vi 4, va moi
// lan doc cache cua ca 4 phan gom chung 1 db.batch (chayGomDoc) thay vi moi phan 1 luot xep hang doi D1. Noi dung tung phan GIONG
// HET route le (cung ham, cung khoa cache); route le giu nguyen cho client cu / noi khac. "Theo nhom" (dim) va "ton theo moc" (chon
// ngay) VAN goi rieng vi la bo loc tuong tac - doi 1 o loc khong phai tai lai ca man.
cases.get("/man-quan-ly-ton", async (c) =>
  chayGomDoc(async () => {
    const scope = scopeByKhuVuc(c);
    const params = readReportFilterParams(c);
    const [stats, counts, backlogDaily, giaiTrinhTrend] = await Promise.all([
      computeBacklogStats(c.env.DB, params, scope),
      cachedReport(c.env.DB, buildReportKey("cases/counts", params, scope), ["cases", "giai_trinh", "settings"], () => computeCasesCounts(c.env.DB, params, scope)),
      docBacklogDaily(c),
      c.req.query("xu_huong") === "1" ? docGiaiTrinhTrend(c) : Promise.resolve(null),
    ]);
    return c.json({ stats, counts, backlogDaily, giaiTrinhTrend });
  }),
);

// Bo loc khu_vuc chung cua module Quan ly ton ("" = tat ca, QLDVBH_FILTER_VALUE = nhom qldvbh, con lai
// = danh sach phan tach dau phay) ap len TEN khu_vuc trong du lieu da dong bang (khong phai WHERE tren
// cot) - dung chung cho ton-trend va ton-ktv.
function khuVucNameMatcher(khuVucFilter: string | undefined): (name: string) => boolean {
  if (!khuVucFilter) return () => true;
  if (khuVucFilter === QLDVBH_FILTER_VALUE) return (name) => name.includes("qldvbh");
  const values = khuVucFilter
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  return (name) => values.includes(name);
}

// GET /api/cases/ton-trend?tu_ngay=&den_ngay=&khu_vuc= - "So ca ton theo moc thoi gian" (Quan ly ton,
// cuoi tab Bao cao). Doc THANG tu daily_snapshot (khong tinh song NEED_* qua case_dvbh) - moi ngay 1
// dong chot san luc 08:00 (xem lib/dailySnapshot.ts generateDailySnapshot), da co san backlogTongTon/
// backlogTren3/5/7/14 (tong ca scope) VA khuVucReportRows (breakdown tung khu_vuc) trong payload JSON.
// Dung json_extract() de chi lay dung field can, khong keo ca payload (nho hang chuc field ID-list
// khac) ve Worker. Phan quyen: DUNG scope_key theo vai_tro nguoi xem (giong getSnapshotForUser) - Giam
// sat CHI thay dong da chot rieng cho khu_vuc_phu_trach cua ho, khong phai tinh lai; vai tro con lai
// (Admin/Viewer/TBP DVBH/QC/TBP CSKH) deu doc "khac|all"/"qc|all" (toan he thong), dung quy uoc scope
// cua snapshot dong bang, KHONG phai scopeByKhuVuc() song. "khu_vuc" (them 2026-08-22, dong bo voi bo
// loc khu_vuc chung cua ca module - xem khuVucFilter o BacklogModule.tsx) khong doi scope_key/quyen
// xem, chi cong don lai tu khuVucReportRows da co san (Giam sat truyen khu_vuc ngoai pham vi cua ho
// don gian se khop 0 dong, vi kv_rows cua ho von da chi chua khu_vuc_phu_trach).
cases.get("/ton-trend", async (c) => {
  const user = c.get("user");
  const roleVariant = roleVariantOf(user.vai_tro);
  const khuVucList = roleVariant === "giam_sat" ? user.khu_vuc_phu_trach : [];
  if (roleVariant === "giam_sat" && khuVucList.length === 0) return c.json({ rows: [] });
  const scopeKey = buildSnapshotScopeKey(roleVariant, khuVucList);
  // v1.766: ngay truoc khi tach khu vuc PH duoc chot duoi khoa danh sach cu (co "MM") -> doc kem, ngay nao co khoa moi thi uu tien khoa moi.
  const dsCu = roleVariant === "giam_sat" ? await danhSachKhuVucTruocKhiTach(dbGoc(c.env.DB), khuVucList) : null;
  const scopeKeys = dsCu ? [scopeKey, buildSnapshotScopeKey(roleVariant, dsCu)] : [scopeKey];

  const tuNgay = c.req.query("tu_ngay");
  const denNgay = c.req.query("den_ngay");
  const khuVucFilter = c.req.query("khu_vuc");
  let whereSql = `scope_key IN (${scopeKeys.map(() => "?").join(", ")})`;
  const binds: unknown[] = [...scopeKeys];
  if (tuNgay) {
    whereSql += " AND ngay >= ?";
    binds.push(tuNgay);
  }
  if (denNgay) {
    whereSql += " AND ngay <= ?";
    binds.push(denNgay);
  }

  const { results } = await c.env.DB.prepare(
    `SELECT ngay,
       json_extract(payload, '$.backlogTongTon.count') as tong,
       json_extract(payload, '$.backlogTren3') as tren_3,
       json_extract(payload, '$.backlogTren5') as tren_5,
       json_extract(payload, '$.backlogTren7') as tren_7,
       json_extract(payload, '$.backlogTren14') as tren_14,
       json_extract(payload, '$.khuVucReportRows') as kv_rows,
       scope_key
     FROM daily_snapshot
     WHERE ${whereSql}
     ORDER BY ngay ASC`,
  )
    .bind(...binds)
    .all<{ ngay: string; tong: number; tren_3: number; tren_5: number; tren_7: number; tren_14: number; kv_rows: string | null; scope_key: string }>();
  if (scopeKeys.length > 1) {
    // 1 dong / ngay: co khoa moi thi bo dong khoa cu cung ngay.
    const coMoi = new Set(results.filter((r) => r.scope_key === scopeKey).map((r) => r.ngay));
    for (let i = results.length - 1; i >= 0; i--) if (results[i].scope_key !== scopeKey && coMoi.has(results[i].ngay)) results.splice(i, 1);
  }

  // "khu_vuc" (them 2026-08-22, ad-hoc giong khuVucAdHocClause nhung tinh tren khuVucReportRows da co
  // san trong JSON thay vi WHERE tren cot, vi day la du lieu dong bang - xem chu thich BacklogBuckets.
  // khuVucReportRows o dailySnapshot.ts) - khong loc thi giu nguyen 5 cot tong da dong bang (backlogTongTon/
  // Tren3/5/7/14 - luon khop voi tong TAT CA khu_vuc trong kv_rows vi cung tinh tren 1 tap case).
  const matchesKhuVuc = khuVucNameMatcher(khuVucFilter);

  const rows = results.map((r) => {
    if (!khuVucFilter) {
      return { ngay: r.ngay, tong: r.tong ?? 0, tren_3: r.tren_3 ?? 0, tren_5: r.tren_5 ?? 0, tren_7: r.tren_7 ?? 0, tren_14: r.tren_14 ?? 0 };
    }
    const kvRows: Record<string, { tong_ton?: number; tren_3?: number; tren_5?: number; tren_7?: number; tren_14?: number }> = r.kv_rows
      ? JSON.parse(r.kv_rows)
      : {};
    const acc = { tong: 0, tren_3: 0, tren_5: 0, tren_7: 0, tren_14: 0 };
    for (const [name, v] of Object.entries(kvRows)) {
      if (!matchesKhuVuc(name)) continue;
      acc.tong += v.tong_ton ?? 0;
      acc.tren_3 += v.tren_3 ?? 0;
      acc.tren_5 += v.tren_5 ?? 0;
      acc.tren_7 += v.tren_7 ?? 0;
      acc.tren_14 += v.tren_14 ?? 0;
    }
    return { ngay: r.ngay, ...acc };
  });

  return c.json({ rows });
});

// GET /api/cases/ton-ktv?thang=YYYY-MM&khu_vuc=&tuoi_tu=&tuoi_den= - "So ca ton theo KTV" (Quan ly ton
// > Bao cao, ngay duoi "So ca ton theo moc thoi gian"). Doc THANG tu ton_ktv_daily (chot chet 08:00,
// xem lib/tonKtvSnapshot.ts) - ~31 dong/lan xem, khong tinh song, khong can cachedReport. Pham vi xem
// giong ton-trend: Giam sat chi thay khu_vuc_phu_trach, vai tro con lai thay toan he thong. tuoi_tu/
// tuoi_den = khoang tuoi ton BAO GOM 2 dau (bo trong = khong gioi han).
cases.get("/ton-ktv", async (c) => {
  const user = c.get("user");
  const isGiamSat = roleVariantOf(user.vai_tro) === "giam_sat";
  // Giam sat chua duoc phan khu vuc -> phamVi rong -> khong khop dong nao (giong ton-trend tra rows rong).
  // v1.766: lich su chot truoc khi tach khu vuc PH mang ten goc "MM" (lib/nhomTramPh.ts).
  const phamVi = isGiamSat ? await phamViLichSuCoKhuVucGoc(dbGoc(c.env.DB), user.khu_vuc_phu_trach) : null;

  const thang = c.req.query("thang") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(thang)) return c.json({ error: "INVALID_THANG", message: "Tháng không hợp lệ (YYYY-MM)." }, 400);
  const parseTuoi = (v: string | undefined) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : null);

  const matchesFilter = khuVucNameMatcher(c.req.query("khu_vuc") || undefined);
  const matchesKhuVuc = phamVi ? (kv: string) => phamVi.includes(kv) && matchesFilter(kv) : matchesFilter;
  const bangTenKtv = await layBangTenKtv(c.env.DB);
  return c.json(await getTonKtvMonth(c.env.DB, thang, matchesKhuVuc, parseTuoi(c.req.query("tuoi_tu")), parseTuoi(c.req.query("tuoi_den")), (k) => tenKtvChuan(bangTenKtv, k)));
});

// GET /api/cases/ton-theo-nhan?ngay=YYYY-MM-DD&khu_vuc= (v1.783) - "Tồn theo nhãn KRF / B2B (chốt 08:00)": doc mt_ton_ngay (ghi luc chot 08:00,
// lib/chotTon.ts ghiTonTheoNhan) - CUNG bang voi khoi "ton" cua cong App Muc tieu -> web va API ra 1 so. Chi co so VN. Bo trong ngay = ngay chot
// moi nhat. Giam sat / Viewer chi thay khu vuc trong pham vi (scopeByKhuVuc).
cases.get("/ton-theo-nhan", async (c) => {
  const qg = quocGiaCua(c.env.DB);
  const db = dbGoc(c.env.DB);
  const { results: dsNgay } = await db
    .prepare("SELECT ngay, MAX(chot_luc) AS chot_luc FROM mt_ton_ngay WHERE quoc_gia = 'VN' GROUP BY ngay ORDER BY ngay DESC LIMIT 120")
    .all<{ ngay: string; chot_luc: string }>();
  const hoi = c.req.query("ngay") ?? "";
  if (hoi && !/^\d{4}-\d{2}-\d{2}$/.test(hoi)) return c.json({ error: "INVALID_NGAY" }, 400);
  const ngay = hoi || dsNgay[0]?.ngay || null;
  const chiVn = qg !== null && qg !== "VN";
  if (!ngay || chiVn) return c.json({ ngay, chot_luc: null, ngayCoDuLieu: dsNgay.map((r) => r.ngay), chiCoVn: chiVn, rows: [] });
  const scope = scopeByKhuVuc(c);
  const khop = khuVucNameMatcher(c.req.query("khu_vuc") || undefined);
  const { results } = await db
    .prepare("SELECT khu_vuc, nhan, dang_mo, ton_7_ngay, ton_cap_ceo, chot_luc FROM mt_ton_ngay WHERE ngay = ? AND quoc_gia = 'VN'")
    .bind(ngay)
    .all<{ khu_vuc: string; nhan: string; dang_mo: number; ton_7_ngay: number; ton_cap_ceo: number; chot_luc: string }>();
  const rows = results.filter((r) => (scope === null || scope.includes(r.khu_vuc)) && khop(r.khu_vuc));
  return c.json({
    ngay,
    chot_luc: results[0]?.chot_luc ?? null,
    ngayCoDuLieu: dsNgay.map((r) => r.ngay),
    chiCoVn: false,
    rows: rows.map(({ chot_luc: _b, ...r }) => r),
  });
});

// GET /api/cases/canh-bao-ton?khu_vuc= - 8 so dem "Canh bao ton danh cho QL" cua snapshot dong bang
// 08:00 hom nay (xem lib/canhBaoTon.ts) - mac dinh toan he thong, khong loc theo khu_vuc_phu_trach cua
// nguoi xem (day van la bao cao escalation cap quan ly). CHOT 2026-08-20: them "khu_vuc" (bo loc dang
// chon tren UI, KHAC scope theo vai_tro) - loc lai tap id da dong bang bang filterBucketsByKhuVuc()
// thay vi tinh lai NEED_* song, dam bao khop tuyet doi voi danh sach click-through (GET /cases ben
// duoi, nhanh isCanhBaoTonFrozen, cung ap dung DUNG 1 khuVucAdHocClause nay). Dung cho 8 o so tren the
// tong quan, bam vao 1 o dieu huong sang GET /cases?tab=canh-bao-ton&category=<key>&snapshot_0800=true.
cases.get("/canh-bao-ton", async (c) => {
  const khuVucFilter = c.req.query("khu_vuc") || undefined;
  const [snap, trend] = await Promise.all([getCanhBaoTonSnapshot(c.env), getCanhBaoTonTrendDeltas(c.env.DB, khuVucFilter)]);
  const buckets = await filterBucketsByKhuVuc(c.env.DB, snap.buckets, khuVucFilter);
  const counts = Object.fromEntries(Object.entries(buckets).map(([key, bucket]) => [key, bucket.count]));
  // CHOT 2026-08-20 (item 4): 3 con so phu "hom nay" (da GT/da ket thuc/hien tai con) moi o metric -
  // tinh tren DUNG buckets DA loc khu_vuc o tren, dam bao dong bo voi counts.
  const progress = await computeCanhBaoTonProgressToday(c.env, buckets);
  // Bucket nguon ngoai D1 (luong doi tra) chua lay duoc luc chot -> UI hien "chưa lấy được" thay vi so 0.
  const loi = Object.fromEntries(Object.entries(snap.buckets).filter(([, b]) => b.loi).map(([k, b]) => [k, b.loi]));
  // "NSKX tồn ≥1 ngày" (v1.722): so da chot 12h00 / 17h30 hom nay (lib/nskxTon.ts) - loc theo bo loc khu vuc qua theo_kv.
  const nskxChot = await docChotNskxHomNay(c.env.DB, khuVucFilter ? khuVucNameMatcher(khuVucFilter) : null);
  return c.json({ generatedAt: snap.generatedAt, counts, trend, progress, loi, nskxChot });
});

// GET /api/cases/canh-bao-ton-daily-trend?days=14&khu_vuc= - bang lich su theo ngay cua "Canh bao ton
// danh cho QL" (canh_bao_ton_daily_log, migration 0076), mirror y het /giai-trinh-daily-trend o tren -
// chot 1 lan/ngay luc 08:00 (cung DAILY_SNAPSHOT_CRON), du lieu LICH SU (khong tinh song). Loc theo
// CA HAI: pham vi khu_vuc cua nguoi xem (scope) VA bo loc khu_vuc dang chon tren UI (them 2026-08-20,
// khuVucClause - dong bo voi /canh-bao-ton o tren khi nguoi dung chu dong loc theo khu_vuc).
cases.get("/canh-bao-ton-daily-trend", async (c) => {
  const scope = await phamViLichSuCoKhuVucGoc(dbGoc(c.env.DB), scopeByKhuVuc(c)); // v1.766: ngay cu PH mang ten "MM"
  const days = Math.min(60, Math.max(1, Number(c.req.query("days") ?? 14)));
  const scopeClause = khuVucWhereClause(scope, "khu_vuc");
  const khuVucClause = khuVucAdHocClause("khu_vuc", c.req.query("khu_vuc"));

  const { results } = await c.env.DB.prepare(
    `SELECT ngay, khu_vuc, ton_14_ngay, vip_svip_5_ngay, loc_tong_3_ngay, tranh_chap_3_ngay,
            ton_20_ngay, vip_svip_7_ngay, loc_tong_5_ngay, tranh_chap_5_ngay, luong_doi_tra_7_ngay, luong_doi_tra_10_ngay
     FROM canh_bao_ton_daily_log
     WHERE ngay >= date('now', '+7 hours', ?)${scopeClause.sql}${khuVucClause.sql}
     ORDER BY khu_vuc ASC, ngay DESC`,
  )
    .bind(`-${days} days`, ...scopeClause.binds, ...khuVucClause.binds)
    .all<{
      ngay: string;
      khu_vuc: string;
      ton_14_ngay: number;
      vip_svip_5_ngay: number;
      loc_tong_3_ngay: number;
      tranh_chap_3_ngay: number;
      ton_20_ngay: number;
      vip_svip_7_ngay: number;
      loc_tong_5_ngay: number;
      tranh_chap_5_ngay: number;
      luong_doi_tra_7_ngay: number | null;
      luong_doi_tra_10_ngay: number | null;
    }>();

  const byKhuVuc = new Map<string, ((typeof results)[number] & { nskx_1_ngay?: number | null })[]>();
  for (const r of results) {
    const arr = byKhuVuc.get(r.khu_vuc) ?? [];
    arr.push(r);
    byKhuVuc.set(r.khu_vuc, arr);
  }
  // Cot "nskx_1_ngay" (v1.722) lay tu moc '08h00' cua canh_bao_nskx_chot (bang chung theo pham vi) - ghep vao dong (ngay, khu_vuc) san co.
  const khopKv = khuVucNameMatcher(c.req.query("khu_vuc") || undefined);
  const tuNgay = new Date(Date.now() + 7 * 3600_000 - days * 86400_000).toISOString().slice(0, 10);
  for (const n of await lichSuNskx08TheoKv(c.env.DB, tuNgay)) {
    if ((scope !== null && !scope.includes(n.khu_vuc)) || !khopKv(n.khu_vuc)) continue;
    const arr = byKhuVuc.get(n.khu_vuc) ?? [];
    const dong = arr.find((d) => d.ngay === n.ngay);
    if (dong) dong.nskx_1_ngay = n.can;
    else arr.push({ ngay: n.ngay, khu_vuc: n.khu_vuc, nskx_1_ngay: n.can } as (typeof arr)[number]);
    byKhuVuc.set(n.khu_vuc, arr);
  }
  const rows = Array.from(byKhuVuc.entries()).map(([khu_vuc, days]) => ({ khu_vuc, days }));
  return c.json({ rows });
});

// GET /api/cases/tong-hop?khu_vuc=&hang=&trang_thai=&page=&pageSize=&export=
// "Danh sach tong" - toan bo ca da dong trong 3 thang gan nhat (thang hien tai + 2 thang truoc,
// tinh theo lich thang) CONG voi TAT CA ca dang ton (khong gioi han tuoi) - dung de doi chieu du
// lieu / lam bao cao, khac voi Backlog (chi ca dang ton) hay "Ca da dong" (chi 1 thang don).
cases.get("/tong-hop", async (c) => {
  // CHOT 2026-08-01: "Danh sach tong" chi mo cho user co module "danh-sach-tong" trong danh sach
  // duoc xem (xem lib/moduleAccess.ts - Admin luon duoc, con lai theo users.modules/mac dinh vai
  // tro) - khac moi route/khu_vuc khac trong file nay (van scope theo khu_vuc_phu_trach nhu
  // thuong), day la GATE THEM chan ca route (khong chi gioi han du lieu).
  const user = c.get("user");
  if (!hasModule(user, "danh-sach-tong")) {
    return c.json({ error: "FORBIDDEN_ROLE" }, 403);
  }
  const scope = scopeByKhuVuc(c);
  const scopeClause = khuVucWhereClause(scope, "c.khu_vuc");
  const khuVucClause = khuVucAdHocClause("c.khu_vuc", c.req.query("khu_vuc"));
  const hang = c.req.query("hang");
  // Đợt B (v1.719): hãng chọn nhiều (nối "|").
  const hangClause = multiValueAdHocClause("c.hang", hang);
  const trangThai = c.req.query("trang_thai");
  const trangThaiClause = trangThai === "dang-ton" ? " AND c.thoi_gian_hoan_thanh IS NULL" : trangThai === "da-dong" ? " AND c.thoi_gian_hoan_thanh IS NOT NULL" : "";
  // CHOT 2026-08-12: o tim ID/Serial rieng cho tab "Ca dang ton" (giong pattern idClause cua GET "/"
  // trong file nay) - khop CA id lan seri_san_pham.
  const idFilter = (c.req.query("id") ?? "").trim();
  const idClause: { sql: string; binds: unknown[] } = idFilter
    ? { sql: " AND (c.id LIKE ? OR c.seri_san_pham LIKE ?)", binds: [`%${idFilter}%`, `%${idFilter}%`] }
    : { sql: "", binds: [] };

  const whereSql = `WHERE c.archived_at IS NULL
     AND (c.thoi_gian_hoan_thanh IS NULL OR c.thoi_gian_hoan_thanh >= date(datetime('now', '+7 hours'), 'start of month', '-2 months'))
     ${scopeClause.sql}${khuVucClause.sql}${hangClause.sql}${trangThaiClause}${idClause.sql}`;
  const binds = [...scopeClause.binds, ...khuVucClause.binds, ...hangClause.binds, ...idClause.binds];

  const baseQuery = `SELECT c.* FROM case_hieu_luc c ${whereSql} ORDER BY c.id DESC`;

  if (c.req.query("export") === "true") {
    const { results } = await c.env.DB.prepare(`${baseQuery} LIMIT 5000`).bind(...binds).all();
    return c.json({ rows: results });
  }

  const page = Math.max(1, Number(c.req.query("page") ?? 1));
  const pageSize = Math.min(200, Math.max(1, Number(c.req.query("pageSize") ?? 20)));
  const offset = (page - 1) * pageSize;

  const countRow = await c.env.DB.prepare(`SELECT COUNT(*) as total FROM case_hieu_luc c ${whereSql}`)
    .bind(...binds)
    .first<{ total: number }>();
  const { results } = await c.env.DB.prepare(`${baseQuery} LIMIT ? OFFSET ?`)
    .bind(...binds, pageSize, offset)
    .all();

  return c.json({ rows: results, page, pageSize, total: countRow?.total ?? 0 });
});

// GET /api/cases/data-version - MAX(updated_at) cua toan bo ca DA DONG (thoi_gian_hoan_thanh khong
// rong). Dung index rieng (migrations/0018) nen SQLite tra loi bang 1 lan doc index (khong quet
// bang) - gan nhu mien phi, khong can precompute nhu Ca lap. ClosedCasesTab.tsx dung gia tri nay de
// tu bien co can dong bo lai cache IndexedDB tren may hay khong, thay vi nguoi dung phai tu bam
// "Dong bo lai" (xem phan tich "diem 6" trong danh sach viec can lam ve dong bo theo thoi gian
// cap nhat). Chi 1 gia tri toan cuc (khong tach theo thang) vi da du re - GHI_DE/CAP_NHAT_MOC deu
// bump updated_at (xem importProcessor.ts), nen bat ky sua doi nao (ke ca sua 1 ca thang cu) deu
// lam gia tri nay doi, khien FE tu dong tai lai DUNG thang dang xem (khong phai toan bo cac thang
// da cache) - van dung 1 lan doc /cases/da-dong that su cho thang do, khong hon khong kem so voi
// bam nut "Dong bo lai" thu cong truoc day.
cases.get("/data-version", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT MAX(updated_at) as version FROM case_dvbh WHERE thoi_gian_hoan_thanh IS NOT NULL",
  ).first<{ version: string | null }>();
  return c.json({ version: row?.version ?? "" });
});

// GET /api/cases/:id
// GET /api/cases/detail-version - rat nhe (1 SELECT ~9 dong data_versions), FE goi truoc khi dung cache
// chi tiet ca da dong (xem CASE_DETAIL_DOMAINS). PHAI dang ky truoc "/:id".
cases.get("/detail-version", async (c) => c.json({ detailVersion: await getVersionTag(c.env.DB, CASE_DETAIL_DOMAINS) }));

// Log "Dat mua linh kien" cua 1 ca tu he linh-kien-app (xem lib/linhKienTimeline.ts) - FE ghep vao
// tab "Tien trinh chung"/"Mua hang"/"Thieu hang" cua CaseDetail. Cung kiem tra pham vi khu vuc voi
// GET /:id ben duoi (1 PK lookup) truoc khi goi sang he ngoai.
// POST /api/cases/don-lk-gan-nhat/dong-bo (2026-11-14) - nut "Đồng bộ trước khi tải" o Quan ly ton > Danh sach chi tiet:
// chay NGAY 1 luot dong bo "ID đặt hàng gần nhất" theo kieu cron hang gio (chi hoi ca chua co dong / don chua ket thuc /
// doi ma LK - khong hoi lai toan bo). Dung chung cho moi nguoi: lan chay gan nhat (cron hoac nut) < 3 phut thi bo qua, tra
// lai ket qua lan do - nhieu nguoi cung bam khong nhan len so lan goi linh-kien-app.
cases.post("/don-lk-gan-nhat/dong-bo", async (c) => {
  const db = dbGoc(c.env.DB);
  const gan = await db
    .prepare(
      `SELECT gia_tri, updated_at FROM cai_dat_he_thong WHERE khoa = 'don_lk_gan_nhat_dong_bo'
         AND datetime(updated_at) > datetime('now', '+7 hours', '-3 minutes')`,
    )
    .first<{ gia_tri: string; updated_at: string }>();
  if (gan) return c.json({ bo_qua: true, luc: gan.updated_at, ket_qua: JSON.parse(gan.gia_tri) });
  const kq = await dongBoDonLkGanNhat(c.env, {});
  return c.json({ bo_qua: false, luc: nowVN(), ket_qua: kq });
});

cases.get("/:id/linh-kien-timeline", async (c) => {
  const id = c.req.param("id");
  const caseRow = await c.env.DB.prepare("SELECT khu_vuc FROM case_dvbh WHERE id = ?").bind(id).first<{ khu_vuc: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);
  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }
  // Mo chi tiet ca -> lam moi "ID đặt hàng gần nhất" cua ca nay (chi khi ca la ung vien: dang ton + thieu LK; chi ghi khi doi).
  c.executionCtx.waitUntil(
    dongBoDonLkGanNhat(c.env, { caseIds: [id] }).catch((err) => console.error("[don-lk-gan-nhat] lam moi 1 ca loi:", err)),
  );
  return c.json(await fetchLinhKienTimeline(c.env, id));
});

// GET /:id/don-lk-goi-y?ma_lk=<ma> (2026-11-30, v1.681) - o chon ma don cua giai trinh thieu LK: don cua ca (DDH- app Dat LK + DH- app
// Bao hanh doi tra) + don CHUA XONG cung ma LK cua chinh KTV dang xu ly ca (ma KTV trong ngoac cua "KTV trien khai", khong co thi
// "Ky thuat vien"). Tach rieng khoi /linh-kien-timeline + /sua-chua-timeline de don ca khac KHONG lan vao tab / buoc 7-8 cua chi tiet ca.
cases.get("/:id/don-lk-goi-y", async (c) => {
  const id = c.req.param("id");
  const caseRow = await c.env.DB.prepare("SELECT khu_vuc, ktv_trien_khai, ky_thuat_vien FROM case_dvbh WHERE id = ?")
    .bind(id)
    .first<{ khu_vuc: string | null; ktv_trien_khai: string | null; ky_thuat_vien: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);
  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }
  const maKtv = (v: string | null) => v?.match(/^\s*\(([^()]+)\)/)?.[1]?.trim() ?? null;
  const ktv = maKtv(caseRow.ktv_trien_khai) ?? maKtv(caseRow.ky_thuat_vien);
  const maLk = (c.req.query("ma_lk") ?? "").trim().slice(0, 64);
  const goiY = ktv && maLk ? { ktv: [ktv], maLk } : null;
  const [lk, sc] = await Promise.all([fetchLinhKienTimeline(c.env, id, [], goiY), fetchSuaChuaTimeline(c.env, id, [], goiY)]);
  return c.json({ ktv, lk, sc });
});

// Luong "Gui bao hanh linh kien" (he suachua, lib/suaChuaTimeline.ts, 2026-11-06) - CaseDetail tab "Gui BH" +
// "Tien trinh chung". Cung pham vi khu vuc nhu chi tiet ca.
cases.get("/:id/sua-chua-timeline", async (c) => {
  const id = c.req.param("id");
  const caseRow = await c.env.DB.prepare("SELECT khu_vuc FROM case_dvbh WHERE id = ?").bind(id).first<{ khu_vuc: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);
  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }
  return c.json(await fetchSuaChuaTimeline(c.env, id));
});

// Popup "ID Lada" (migration 0153): nhat ky don Lada tra TRUC TIEP API ETX theo order_id (khong luu D1). Chi tra duoc
// don da lien ket voi DUNG ca nay (can ma_doi_tac luu trong case_lada) - cung pham vi khu vuc nhu chi tiet ca.
cases.get("/:id/lada/:orderId", async (c) => {
  const id = c.req.param("id");
  const orderId = c.req.param("orderId");
  const row = await c.env.DB.prepare(
    "SELECT c.khu_vuc, l.ma_doi_tac FROM case_lada l JOIN case_dvbh c ON c.id = l.case_id WHERE l.order_id = ? AND l.case_id = ?",
  )
    .bind(orderId, id)
    .first<{ khu_vuc: string | null; ma_doi_tac: string }>();
  if (!row) return c.json({ error: "NOT_FOUND" }, 404);
  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(row.khu_vuc))) return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  const kq = await fetchLadaDon(c.env, row.ma_doi_tac, orderId);
  if (!kq.ok) return c.json({ error: "LADA_API_FAILED", message: kq.error }, 502);
  return c.json({ dong: kq.dong });
});

// Luong mail doi tra (he theodoidoimay) - cung pham vi khu vuc nhu chi tiet ca.
cases.get("/:id/mail-timeline", async (c) => {
  const id = c.req.param("id");
  const caseRow = await c.env.DB.prepare("SELECT khu_vuc FROM case_dvbh WHERE id = ?").bind(id).first<{ khu_vuc: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);
  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }
  return c.json(await fetchMailTimeline(c.env, id));
});

// Thao tac tren luong doi tra (he theodoidoimay): ket thuc / mo lai luong, nhap ma ca moi (ca doi may cho KH)
// thu cong khi he thong khong tu tim duoc. Cung quyen GHI tranh chap (canWriteTranhChap). He do ghi nhat ky
// ten + email nguoi thao tac; luong da ket thuc thi he do ngung truy van DVBH cho ca nay.
cases.post("/:id/doi-tra/:action", async (c) => {
  const id = c.req.param("id");
  const action = c.req.param("action") as DoiTraAction;
  if (!["ket-thuc", "mo-lai", "ca-moi"].includes(action)) return c.json({ error: "INVALID_ACTION" }, 400);
  const caseRow = await c.env.DB.prepare("SELECT khu_vuc FROM case_dvbh WHERE id = ?").bind(id).first<{ khu_vuc: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);
  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  if (!canWriteTranhChap(c, caseRow.khu_vuc)) return c.json({ error: "FORBIDDEN_ROLE" }, 403);
  const body = await c.req.json<{ ghi_chu?: string; ca_moi_id?: string | null }>().catch(() => ({}) as { ghi_chu?: string; ca_moi_id?: string | null });
  const user = c.get("user");
  const kq = await postDoiTraAction(c.env, action, {
    case_id: id,
    nguoi: user.ten || user.email,
    email: user.email,
    ghi_chu: String(body.ghi_chu ?? "").slice(0, 500),
    ...(action === "ca-moi" ? { ca_moi_id: body.ca_moi_id === undefined ? null : body.ca_moi_id } : {}),
  });
  if (!kq.ok) return c.json({ error: kq.error }, kq.status >= 400 && kq.status < 600 ? (kq.status as 400) : 502);
  return c.json({ ok: true });
});

// GET /api/cases/huy-bo/ids - TOAN BO id ca da huy bo (moi user). Client dung de loc chunk R2 "Ca da
// dong" (chunk chup du lieu luc import, ca huy SAU do van con trong chunk - khong ghi lai R2 khi huy).
// Doc qua idx_case_huy_bo_at (partial "IS NOT NULL" tu migration 0152) - chi quet dung so ca da huy (~3,5 nghin). Truoc 0152
// planner quet CA bang (~146k dong, ~1 giay/lan) vi thong ke cu. KHONG them INDEXED BY: proxy quoc gia boc case_dvbh thanh subquery
// khong co "IS NOT NULL" -> partial index thanh "no query solution".
cases.get("/huy-bo/ids", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT id FROM case_dvbh WHERE huy_bo_at IS NOT NULL").all<{ id: string }>();
  return c.json({ ids: results.map((r) => r.id) });
});

// GET /api/cases/huy-bo?id= - danh sach "Ca da huy bo" (chi Admin, CHOT 2026-10-11) - noi DUY NHAT con
// liet ke ca huy bo (moi danh sach/bao cao khac doc view case_hieu_luc). Bam 1 dong mo chi tiet ca de
// "Bo huy".
cases.get("/huy-bo", requireRole("Admin"), async (c) => {
  const idFilter = (c.req.query("id") ?? "").trim();
  const { results } = await c.env.DB.prepare(
    `SELECT id, khach_hang, khu_vuc, ${ktvHienThiSql("")} AS ky_thuat_vien, tien_do_hoan_thanh, thoi_gian_hoan_thanh, huy_bo_at, huy_bo_by, huy_bo_ly_do
     FROM case_dvbh WHERE huy_bo_at IS NOT NULL${idFilter ? " AND (id LIKE ? OR seri_san_pham LIKE ?)" : ""}
     ORDER BY huy_bo_at DESC LIMIT 2000`,
  )
    .bind(...(idFilter ? [`%${idFilter}%`, `%${idFilter}%`] : []))
    .all();
  return c.json({ rows: results });
});

cases.get("/:id", async (c) => {
  const id = c.req.param("id");
  if (!id) return c.json({ error: "INVALID_ID" }, 400);

  // Doc tag TRUOC du lieu: neu co ghi xen giua, tag cu hon du lieu -> lan mo sau tu tai lai (an toan).
  const detailVersion = await getVersionTag(c.env.DB, CASE_DETAIL_DOMAINS);
  // SUA 2026-11-10 (ra soat tai du lieu): 11 cau doc theo case_id gop vao 1 db.batch = 1 luot D1 thay vi 11 luot rieng (Promise.all) -
  // D1 chay tung cau 1, moi luot xep hang rieng sau cac cau bao cao nang -> mo ca cham khi D1 dang ban. Ca bi chan quyen (403) van doc
  // ca lo (vai dong theo index), khong tra ve gi ngoai loi.
  const db = c.env.DB;
  const lo = (sql: string) => db.prepare(sql).bind(id);
  const [ketQuaLo, caLap] = await Promise.all([
    db.batch([
      lo("SELECT * FROM case_dvbh WHERE id = ?"),
      // ten_linh_kien_thieu (2026-11-07): ten LK tu danh muc linh_kien (PK seek, 1 dong/giai trinh co LK) de GT ton hien ca ten.
      lo(
        `SELECT gt.*, lk.ten_linh_kien AS ten_linh_kien_thieu FROM giai_trinh gt
         LEFT JOIN linh_kien lk ON lk.ma_linh_kien = gt.linh_kien_thieu
         WHERE gt.case_id = ? ORDER BY gt.ngay_giai_trinh DESC`,
      ),
      lo("SELECT * FROM ket_qua_goi WHERE case_id = ? ORDER BY ngay_gio_thuc_hien DESC"),
      lo("SELECT * FROM vi_pham WHERE case_id = ? ORDER BY ngay_ghi_nhan DESC"),
      // Giai trinh vi pham (migration 0108) - KTV qua he ngoai hoac Giam sat nhap tay thay, xem
      // routes/viPham.ts POST /:id/giai-trinh + routes/partnerApi.ts POST /sync/giai-trinh-vi-pham.
      lo("SELECT * FROM vi_pham_giai_trinh WHERE case_id = ? ORDER BY created_at DESC"),
      // Nhat ky day tin sang he "vipham" (migration 0109, xem lib/viPhamBenNgoai.ts) - FE dung de tick
      // "da day sang app vi pham" tren tung loi (chi can biet lan day "nghi_ngo_moi" - lan dau bao co -
      // co thanh cong hay khong, cac lan cap nhat sau khong anh huong toi viec KTV co thay ca hay chua).
      lo("SELECT vi_pham_id, ok FROM vi_pham_push_log WHERE case_id = ? AND loai_su_kien = 'nghi_ngo_moi' ORDER BY created_at DESC"),
      // Danh gia nap gas (xem migration 0025 + backend/src/routes/napGas.ts) - moi ca chi co 1 dong
      // (case_id la PRIMARY KEY), null neu chua tung duoc chot.
      lo("SELECT * FROM nap_gas_danh_gia WHERE case_id = ?"),
      // "Bien ban hop" (migration 0080) - nhat ky ghi chu cuoc hop, moi nhat truoc.
      lo("SELECT * FROM bien_ban_hop WHERE case_id = ? ORDER BY id DESC"),
      // Don bao hanh tu Odoo (migration 0122) - FE noi voi case.linh_kien_loi theo ma_linh_kien.
      lo("SELECT * FROM don_bao_hanh_odoo WHERE case_id = ? ORDER BY odoo_id"),
      // Log "chuyen sang Ton TBP / Ton CEO" (migration 0151) - CHI de nam van de, KHONG phai giai trinh: tra ve field rieng,
      // FE hien xen trong tab "GT ton" nhung khong gop vao giaiTrinh (moi tinh toan phia FE doc giaiTrinh).
      lo("SELECT id, cap, ngay, chi_tieu, created_at FROM canh_bao_ton_chuyen_cap_log WHERE case_id = ? ORDER BY id DESC"),
      // ID Lada lien quan (migration 0153, ghi luc dong bo ETX) - 1 ca co the co nhieu don Lada, moi nhat truoc.
      lo("SELECT * FROM case_lada WHERE case_id = ? ORDER BY ngay_khoi_tao DESC, order_id DESC"),
      // Truong import o bang mo rong (migration 0173, vd trang_thai_odoo) - tron vao "case" ben duoi nhu cot cua ca.
      lo("SELECT * FROM case_dvbh_mo_rong WHERE case_id = ?"),
    ]),
    getCaLapDetection(db, id),
  ]);
  const [caseKq, giaiTrinhLog, ketQuaGoi, viPham, viPhamGiaiTrinh, viPhamPushLog, napGas, bienBanHop, donBaoHanhOdoo, chuyenCapLog, lada, moRongKq] = ketQuaLo;
  const caseGoc = (caseKq.results[0] as Record<string, unknown> | undefined) ?? null;
  const { case_id: _moRongId, hash_mo_rong: _moRongHash, updated_at: _moRongAt, ...moRong } = (moRongKq.results[0] as Record<string, unknown> | undefined) ?? {};
  const caseRow = caseGoc ? (await ganKtvHienThi(db, [{ ...caseGoc, ...moRong }]))[0] : null;
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);

  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }

  return c.json({
    case: caseRow,
    giaiTrinh: giaiTrinhLog.results,
    ketQuaGoi: ketQuaGoi.results,
    viPham: viPham.results,
    viPhamGiaiTrinh: viPhamGiaiTrinh.results,
    viPhamPushLog: viPhamPushLog.results,
    caLap,
    napGasDanhGia: napGas.results[0] ?? null,
    bienBanHop: bienBanHop.results,
    donBaoHanhOdoo: donBaoHanhOdoo.results,
    chuyenCapLog: chuyenCapLog.results,
    lada: lada.results,
    detailVersion,
  });
});

// v1.785 (migration 0198): "Ngay can giai trinh" cua 1 ca - ngay ca nam trong danh sach can giai trinh cua so chot sang (gt_can_ngay,
// ghi o lib/chotTon.ts ghiGtCanNgay) + ly do vi sao ngay do khong giai trinh (neu nguoi dung da ghi). Luong giai trinh theo ngay (tab
// "GT tồn") ve ngay co trong danh sach ma khong co giai trinh SAU chot_luc = vong trang X do.
const VAI_TRO_GHI_GT = ["Giam sat", "TBP DVBH", "Admin"] as const;
cases.get("/:id/gt-can-ngay", async (c) => {
  const id = c.req.param("id");
  const ca = await c.env.DB.prepare("SELECT id FROM case_dvbh WHERE id = ?").bind(id).first<{ id: string }>();
  if (!ca) return c.json({ ngay: [], canGhi: false });
  const { results } = await c.env.DB.prepare(
    "SELECT ngay, chot_luc, ly_do_khong_gt, nguoi_ghi, ghi_luc FROM gt_can_ngay WHERE case_id = ? ORDER BY ngay",
  )
    .bind(id)
    .all();
  // Ngay dau tien he thong co du lieu (truoc ngay nay luong ngay khong biet ngay nao bat buoc) - MIN theo index, 1 dong doc.
  const tu = await c.env.DB.prepare("SELECT MIN(ngay) AS tu FROM gt_can_ngay").first<{ tu: string | null }>();
  const vt = c.get("user").vai_tro;
  return c.json({ ngay: results, tuNgay: tu?.tu ?? null, canGhi: !!vt && (VAI_TRO_GHI_GT as readonly string[]).includes(vt) });
});

// PUT /api/cases/:id/gt-can-ngay/:ngay { ly_do } - ghi (hoac xoa khi rong) ly do khong giai trinh cua 1 ngay can giai trinh. Chi ghi duoc
// ngay CO trong gt_can_ngay; cung quyen + pham vi khu vuc nhu them giai trinh. Khong tinh la da giai trinh (chi la log).
cases.put("/:id/gt-can-ngay/:ngay", requireRole(...VAI_TRO_GHI_GT), async (c) => {
  const id = c.req.param("id");
  const ngay = c.req.param("ngay") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay)) return c.json({ error: "INVALID_NGAY" }, 400);
  const ca = await c.env.DB.prepare("SELECT id, khu_vuc FROM case_dvbh WHERE id = ?").bind(id).first<{ id: string; khu_vuc: string | null }>();
  if (!ca) return c.json({ error: "NOT_FOUND" }, 404);
  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(ca.khu_vuc))) return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  const body = await c.req.json<{ ly_do?: string }>().catch(() => ({}) as { ly_do?: string });
  const lyDo = (body.ly_do ?? "").trim().slice(0, 1000);
  const user = c.get("user");
  const r = await c.env.DB.prepare("UPDATE gt_can_ngay SET ly_do_khong_gt = ?, nguoi_ghi = ?, ghi_luc = ? WHERE case_id = ? AND ngay = ?")
    .bind(lyDo || null, lyDo ? user.email : null, lyDo ? nowVN() : null, id, ngay)
    .run();
  if (!r.meta.changes) return c.json({ error: "KHONG_PHAI_NGAY_CAN_GT", message: "Ngày này ca không nằm trong danh sách cần giải trình." }, 400);
  return c.json({ ok: true });
});

// POST /api/cases/:id/bien-ban-hop - append-only nhat ky ghi chu cuoc hop (migration 0080). Bat ky
// nguoi dung da dang nhap + co quyen xem ca nay deu ghi duoc (khong gioi han requireRole nhu
// giai-trinh - day la ghi chu noi bo, khong phai quy trinh nghiep vu can duyet). "nguoi_ghi" lay tu
// session (c.get("user").email), KHONG cho client tu goi de tranh gia mao.
cases.post("/:id/bien-ban-hop", async (c) => {
  const id = c.req.param("id");
  if (!id) return c.json({ error: "INVALID_ID" }, 400);

  const caseRow = await c.env.DB.prepare("SELECT id, khu_vuc FROM case_dvbh WHERE id = ?").bind(id).first<{ id: string; khu_vuc: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);

  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }

  const body = await c.req.json<{ noi_dung?: string }>().catch(() => ({}) as { noi_dung?: string });
  const noiDung = (body.noi_dung ?? "").trim();
  if (!noiDung) return c.json({ error: "MISSING_NOI_DUNG" }, 400);

  const user = c.get("user");
  const row = await c.env.DB.prepare("INSERT INTO bien_ban_hop (case_id, noi_dung, nguoi_ghi) VALUES (?, ?, ?) RETURNING *")
    .bind(id, noiDung, user.email)
    .first();

  return c.json({ row });
});

// POST /api/cases/:id/giai-trinh - append-only, khong bao gio UPDATE/DELETE. "KSNB Doi tac" DA BO
// KHOI danh sach vai tro duoc phep (chot 2026-07-24): vai tro nay truoc chi duoc giai trinh ca dang
// TON thuoc tranh chap, nhung tranh chap gio CHI con tinh tren ca DA DONG (xem TRANH_CHAP_ELIGIBLE
// trong tranhChap.ts) - ma route nay CHOT 2026-08-12 da mo cho ca ca DA DONG LAU (xem duoi, bo han
// che "trong vong 1 ngay" cu), nen 2 dieu kien "dang ton" + "thuoc tranh chap" van co the cung dung 1
// luc, nhung quyen rieng cua KSNB Doi tac van chua duoc cap lai o day (ngoai pham vi yeu cau nay) -
// vai tro nay van GIU quyen xem (chi doc) module Quan ly tranh chap.
//
// CHOT 2026-08-12: bo han che "chi giai trinh duoc ca da dong trong vong 1 ngay ke tu luc hoan thanh"
// (truoc day tra loi CASE_ALREADY_DONE neu qua han) - theo yeu cau chu he thong, giam sat can giai
// trinh duoc CA CAC CA DA DONG TU LAU (vd de bo sung ly do cham cho KPI/bao cao cu). Khong con kiem
// tra thoi_gian_hoan_thanh o day nua - moi ca (mo hoac da dong, bat ke da dong bao lau) deu nhan giai
// trinh, mien nguoi dung co quyen (requireRole) + dung pham vi khu_vuc (scope check ben duoi).
cases.post("/:id/giai-trinh", requireRole("Giam sat", "TBP DVBH", "Admin"), async (c) => {
  const id = c.req.param("id");
  if (!id) return c.json({ error: "INVALID_ID" }, 400);

  const caseRow = await c.env.DB.prepare("SELECT id, khu_vuc, thoi_gian_hoan_thanh FROM case_dvbh WHERE id = ?")
    .bind(id)
    .first<{ id: string; khu_vuc: string | null; thoi_gian_hoan_thanh: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);

  const user = c.get("user");

  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }

  const body = await c.req.json<{
    ly_do_cham: string;
    noi_dung?: string;
    linh_kien_thieu?: string | null;
    ngay_du_kien_hoan_thanh?: string | null;
    ngay_yeu_cau_co_hang?: string | null;
    ma_xuat_hang_lien_quan?: string | null;
  }>();

  if (!body.ly_do_cham) return c.json({ error: "MISSING_LY_DO_CHAM" }, 400);
  if (!body.noi_dung || !body.noi_dung.trim()) return c.json({ error: "MISSING_NOI_DUNG" }, 400);
  if (!body.ngay_du_kien_hoan_thanh) return c.json({ error: "MISSING_NGAY_DU_KIEN" }, 400);

  const lyDo = await c.env.DB.prepare("SELECT ten_ly_do, thuoc_thieu_linh_kien FROM settings_ly_do WHERE ten_ly_do = ? AND bat_tat = 1")
    .bind(body.ly_do_cham)
    .first<{ ten_ly_do: string; thuoc_thieu_linh_kien: number }>();
  if (!lyDo) return c.json({ error: "INVALID_LY_DO_CHAM" }, 400);

  // Ly do thuoc nhom "thieu linh kien" bat buoc ke ca 3 truong con (linh kien / ngay yeu cau co
  // hang / ma xuat hang) - khac cac ly do khac chi bat buoc 3 truong chung o tren.
  if (lyDo.thuoc_thieu_linh_kien) {
    if (!body.linh_kien_thieu) return c.json({ error: "MISSING_LINH_KIEN_THIEU" }, 400);
    if (!body.ngay_yeu_cau_co_hang) return c.json({ error: "MISSING_NGAY_YEU_CAU_CO_HANG" }, 400);
    if (!body.ma_xuat_hang_lien_quan) return c.json({ error: "MISSING_MA_XUAT_HANG" }, 400);
    // 2026-11-28 (chu he thong): bat buoc ma don cua LK thieu. Mo rong 2026-11-30: chon tu danh sach don cua ca HOAC nhap tay
    // ma khac (don KTV dat / gui chung voi ca khac) - 2 nguon: DDH- (app Dat linh kien) va DH- (don gui BH, app Bao hanh doi tra,
    // LK thieu do cho phong BH tra cho KTV). Server kiem ma CO TON TAI tren app tuong ung (case-timeline + ma_don) va CHUA nhan hang
    // (KTV / he thong tu xac nhan / kho ket thuc) -> chan. App ngoai khong tra loi duoc -> chi kiem dung dang (khong chan GS vi loi he ngoai).
    const maDon = body.ma_xuat_hang_lien_quan.trim().toUpperCase();
    if (!MA_DON_LK_DUNG.test(maDon)) {
      return c.json({ error: "INVALID_MA_DDH", message: "Mã đơn phải có dạng DDH-xxxxxx (đơn Đặt linh kiện) hoặc DH-xxxxxx (đơn gửi bảo hành)." }, 400);
    }
    body.ma_xuat_hang_lien_quan = maDon;
    const ngay = (luc: string | null) => (luc ? " " + luc.slice(0, 10) : "");
    if (maDon.startsWith("DDH-")) {
      const tl = await fetchLinhKienTimeline(c.env, id, [maDon]);
      if (tl.ok) {
        const don = tl.orders.find((o) => o.order_id.toUpperCase() === maDon);
        if (!don) return c.json({ error: "DON_KHONG_TON_TAI", message: `Không tìm thấy đơn ${maDon} trên app Đặt linh kiện.` }, 400);
        if (don.loai_don === "tra_hang") return c.json({ error: "DON_TRA_HANG", message: `Đơn ${maDon} là đơn trả hàng, không phải đơn đặt linh kiện.` }, 400);
        const nhan = donLkNhanHang(don);
        if (nhan) {
          const ai = nhan.boi === "he_thong" ? "Hệ thống tự xác nhận đã nhận" : nhan.boi === "kho" ? "Kho đã kết thúc / trừ kho" : "KTV đã nhận hàng";
          return c.json({ error: "DDH_DA_NHAN_HANG", message: `Đơn ${maDon} đã nhận hàng (${ai}${ngay(nhan.luc)}) — chọn đơn còn thiếu khác.` }, 400);
        }
      }
    } else {
      const sc = await fetchSuaChuaTimeline(c.env, id, [maDon]);
      if (sc.ok) {
        const don = (sc.don as { id: string }[]).find((d) => String(d.id).toUpperCase() === maDon);
        if (!don) return c.json({ error: "DON_KHONG_TON_TAI", message: `Không tìm thấy đơn ${maDon} trên app Bảo hành đổi trả.` }, 400);
        const nhan = donBhNhanHang(don);
        if (nhan) {
          const ai = nhan.boi === "he_thong" ? "Hệ thống tự xác nhận KTV đã nhận" : "KTV đã nhận linh kiện trả";
          return c.json({ error: "DDH_DA_NHAN_HANG", message: `Đơn ${maDon} đã trả linh kiện cho KTV (${ai}${ngay(nhan.luc)}) — chọn đơn còn thiếu khác.` }, 400);
        }
      }
    }
  }

  const giaiTrinhId = crypto.randomUUID();

  await c.env.DB.prepare(
    `INSERT INTO giai_trinh (id, case_id, ly_do_cham, noi_dung, linh_kien_thieu, ngay_du_kien_hoan_thanh,
       ngay_yeu_cau_co_hang, ma_xuat_hang_lien_quan, nguoi_giai_trinh, ngay_giai_trinh)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      giaiTrinhId,
      id,
      body.ly_do_cham,
      body.noi_dung ?? null,
      lyDo.thuoc_thieu_linh_kien ? body.linh_kien_thieu ?? null : null,
      body.ngay_du_kien_hoan_thanh ?? null,
      body.ngay_yeu_cau_co_hang ?? null,
      body.ma_xuat_hang_lien_quan ?? null,
      user.email,
      nowVN(),
    )
    .run();

  // Bump domain "giai_trinh" (xem lib/dataVersions.ts) - cac endpoint bao cao phu thuoc giai_trinh
  // (vd /cases/counts, /cases/backlog-stats) se tinh lai o lan doc tiep theo. v1.743: CHO bump xong roi moi tra (truoc waitUntil) -
  // frontend hoi lai "Tong can giai trinh" ngay sau de bat popup chuc mung (lib/hieuUngChucMung.ts), bump cham thi doc so cu.
  await bumpVersions(c.env.DB, ["giai_trinh"]);

  return c.json({ id: giaiTrinhId }, 201);
});

// POST /api/cases/:id/huy - Admin danh dau 1 ca "huy bo" (khong can xu ly): an khoi moi hang doi
// can xu ly (backlog/khao sat/ca lap/nap gas...) + loai KPI, nhung van xem duoc o CaseDetail va
// "Danh sach tong". Ghi vao 3 cot huy_bo_* (migration 0037) - nam NGOAI BUSINESS_FIELDS nen khong
// bao gio bi importProcessor.ts ghi de, song sot qua moi lan import CRM. Co the dao nguoc (POST
// /bo-huy ben duoi).
cases.post("/:id/huy", requireRole("Admin"), async (c) => {
  const id = c.req.param("id");
  if (!id) return c.json({ error: "INVALID_ID" }, 400);

  const caseRow = await c.env.DB.prepare("SELECT id, seri_san_pham FROM case_dvbh WHERE id = ?").bind(id).first<{ seri_san_pham: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);

  const body = await c.req.json<{ ly_do?: string }>().catch(() => ({ ly_do: undefined }));
  const user = c.get("user");

  await c.env.DB.prepare("UPDATE case_dvbh SET huy_bo_at = ?, huy_bo_by = ?, huy_bo_ly_do = ? WHERE id = ?")
    .bind(nowVN(), user.email, body.ly_do || null, id)
    .run();

  // Bump "cases" - huy ca anh huong KPI/backlog/khao sat/ca lap (khac assigned_to o survey.ts von
  // co y bo qua bump vi khong anh huong bao cao nao).
  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["cases"]));
  // Ca lap: ca huy roi khoi chuoi lap cua serial (eligibleClause) - huy khong doi updated_at nen luoi an toan cron khong thay,
  // tinh lai ngay serial nay (2026-11-11; truoc day cho lan tinh lai toan bo tinh co chay sau do).
  c.executionCtx.waitUntil(refreshCaLapPrecompute(c.env.DB, [caseRow.seri_san_pham ?? ""]));

  return c.json({ ok: true });
});

// POST /api/cases/:id/bo-huy - dao nguoc /huy, tra ca ve trang thai binh thuong.
cases.post("/:id/bo-huy", requireRole("Admin"), async (c) => {
  const id = c.req.param("id");
  if (!id) return c.json({ error: "INVALID_ID" }, 400);

  const caseRow = await c.env.DB.prepare("SELECT id, seri_san_pham FROM case_dvbh WHERE id = ?").bind(id).first<{ seri_san_pham: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);

  await c.env.DB.prepare("UPDATE case_dvbh SET huy_bo_at = NULL, huy_bo_by = NULL, huy_bo_ly_do = NULL WHERE id = ?")
    .bind(id)
    .run();

  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["cases"]));
  c.executionCtx.waitUntil(refreshCaLapPrecompute(c.env.DB, [caseRow.seri_san_pham ?? ""])); // xem /:id/huy

  return c.json({ ok: true });
});

// PATCH /api/cases/:id/khu-vuc {khu_vuc} - Admin sua tay khu vuc DUNG cua 1 ca (CHOT 2026-10-11: chi
// ca nay, khong lan sang ca khac cua cung KTV). Luu gia tri CRM truoc do vao khu_vuc_crm (chi lan dau
// sua - sua lan 2 van giu gia tri CRM goc). Import CRM sau nay khong ghi de (xem migration 0133 +
// importProcessor buildFullOverwrite). Bump "cases": khu_vuc doi -> moi bao cao/scope theo khu vuc doi.
// Luu y: chunk R2 "Ca da dong" cua ngay hoan thanh ca nay giu khu_vuc cu toi lan import ke tiep ghi lai
// ngay do (khong them diem ghi R2 moi - xem quy tac R2 trong CLAUDE.md).
cases.patch("/:id/khu-vuc", requireRole("Admin"), async (c) => {
  const id = c.req.param("id")!;
  const body = await c.req.json<{ khu_vuc?: string }>().catch(() => ({}) as { khu_vuc?: string });
  const khuVuc = body.khu_vuc?.trim();
  if (!khuVuc) return c.json({ error: "INVALID_KHU_VUC" }, 400);
  const user = c.get("user");
  const result = await c.env.DB.prepare(
    `UPDATE case_dvbh SET khu_vuc_crm = CASE WHEN khu_vuc_sua_at IS NULL THEN khu_vuc ELSE khu_vuc_crm END,
       khu_vuc = ?, khu_vuc_sua_by = ?, khu_vuc_sua_at = ? WHERE id = ?`,
  )
    .bind(khuVuc, user.email, nowVN(), id)
    .run();
  if (!result.meta.changes) return c.json({ error: "NOT_FOUND" }, 404);
  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["cases"]));
  return c.json({ ok: true });
});

// DELETE /api/cases/:id/khu-vuc - "Khoi phuc theo CRM": tra khu_vuc ve gia tri CRM moi nhat da luu.
cases.delete("/:id/khu-vuc", requireRole("Admin"), async (c) => {
  const id = c.req.param("id")!;
  const result = await c.env.DB.prepare(
    `UPDATE case_dvbh SET khu_vuc = khu_vuc_crm, khu_vuc_crm = NULL, khu_vuc_sua_by = NULL, khu_vuc_sua_at = NULL
     WHERE id = ? AND khu_vuc_sua_at IS NOT NULL`,
  )
    .bind(id)
    .run();
  if (!result.meta.changes) return c.json({ error: "KHONG_CO_SUA_TAY" }, 404);
  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["cases"]));
  return c.json({ ok: true });
});

// GET /api/cases/huy-bulk/template - file CSV mau (id, ly_do) cho import huy ca hang loat.
cases.get("/huy-bulk/template", requireRole("Admin"), (c) => {
  return csvTemplateResponse(c, "id,ly_do\n1234567,Ca trung du lieu CRM\n", "mau_huy_ca_hang_loat.csv");
});

interface HuyBulkRow {
  id?: string;
  ly_do?: string;
}
interface HuyBulkSummary {
  thanhCong: number;
  loi: number;
  errors: string[];
}

async function processBulkHuy(db: D1Database, rows: HuyBulkRow[], nguoiHuy: string, commit: boolean): Promise<HuyBulkSummary> {
  const summary: HuyBulkSummary = { thanhCong: 0, loi: 0, errors: [] };

  // File Excel/CSV nguoi dung tai len: SheetJS co the tra ve cell toan chu so (vd id "1014874")
  // dang kieu number chu khong phai string - ep String() truoc .trim() (giong processBulkAssign
  // trong survey.ts) de tranh loi.
  const idsRaw = rows.map((r) => String(r.id ?? "").trim());
  const existingIds = await findExistingCaseIds(db, idsRaw);

  const validRows: { id: string; lyDo: string | null }[] = [];
  const seen = new Set<string>();
  rows.forEach((row, i) => {
    const id = String(row.id ?? "").trim();
    if (!id) return; // dong trong (thuong do file co dong cuoi rong) - bo qua tham lang
    if (!existingIds.has(id)) {
      summary.loi++;
      summary.errors.push(`Dòng ${i + 2}: không tìm thấy case_id "${id}"`);
      return;
    }
    if (seen.has(id)) return; // trung id trong cung file - chi xu ly 1 lan, khong tinh loi
    seen.add(id);
    validRows.push({ id, lyDo: row.ly_do ? String(row.ly_do).trim() || null : null });
  });

  summary.thanhCong = validRows.length;

  if (commit && validRows.length > 0) {
    const now = nowVN();
    const statements = validRows.map(({ id, lyDo }) =>
      db.prepare("UPDATE case_dvbh SET huy_bo_at = ?, huy_bo_by = ?, huy_bo_ly_do = ? WHERE id = ?").bind(now, nguoiHuy, lyDo, id),
    );
    await runBatched(db, statements);
    // Ca lap: tinh lai serial cua cac ca vua huy (xem POST /:id/huy).
    const { results: seri } = await db
      .prepare("SELECT DISTINCT seri_san_pham AS s FROM case_dvbh WHERE id IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify(validRows.map((r) => r.id)))
      .all<{ s: string | null }>();
    await refreshCaLapPrecompute(db, seri.map((r) => r.s ?? ""));
  }

  return summary;
}

// POST /api/cases/huy-bulk/preview
cases.post("/huy-bulk/preview", requireRole("Admin"), async (c) => {
  const body = await c.req.json<{ rows: HuyBulkRow[] }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  const user = c.get("user");
  const summary = await processBulkHuy(c.env.DB, body.rows, user.email, false);
  return c.json(summary);
});

// POST /api/cases/huy-bulk/commit
cases.post("/huy-bulk/commit", requireRole("Admin"), async (c) => {
  const body = await c.req.json<{ rows: HuyBulkRow[]; filename?: string }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  const user = c.get("user");
  const summary = await processBulkHuy(c.env.DB, body.rows, user.email, true);

  if (summary.thanhCong > 0) {
    c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["cases"]));
    c.executionCtx.waitUntil(
      logImportHistory(c.env.DB, {
        loai: "huy_ca_bulk",
        tenFile: body.filename ?? "huy_ca.csv",
        nguoiImport: user.email,
        thanhCong: summary.thanhCong,
        loi: summary.loi,
      }),
    );
  }

  return c.json(summary);
});

export default cases;
