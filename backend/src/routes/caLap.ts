import { ghepDuCotCa } from "../lib/ghepCotCa";
import { Hono } from "hono";
import { dbGoc } from "../lib/phamVi";
import type { Env } from "../types";
import { CA_LAP_LOAI_KEYS, HINH_THUC_XU_LY_KEYS } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";
import { requireRole } from "../middleware/requireRole";
import { scopeByKhuVuc, khuVucWhereClause } from "../middleware/scopeByKhuVuc";
import { khuVucAdHocClause, khuVucReportExclusionClause } from "../lib/filterParams";
import { nextSequentialId } from "../lib/idCounter";
import { runBatched } from "../lib/backfillImportProcessor";
import { csvTemplateResponse } from "../lib/csvTemplate";
import { eligibleClause } from "../lib/caLapEligible";
import { refreshCaLapPrecompute, CA_LAP_SNAPSHOT_HASH_KEY } from "../lib/caLapRefresh";
import { bumpVersions } from "../lib/dataVersions";
import { cachedReport, buildReportKey } from "../lib/reportCache";
import { ktvHienThiSql, ganKtvHienThi } from "../lib/ktvHienThi";
import { nowVN } from "../lib/vnTime";

const caLap = new Hono<{ Bindings: Env }>();
caLap.use("*", verifySessionMiddleware, loadUser);

// Export de notifications.ts dung lai cho badge sidebar (dem "can danh gia"/"cho QC" cua Ca lap).
export const NGUONG_NGAY_LAP = 45;

// GET /api/ca-lap/version - hash cua danh sach "ca lap" da tinh san (KHONG gom trang thai giai
// trinh, xem comment lib/caLapRefresh.ts) - client dung de quyet dinh co can tai lai bao cao
// khong (giong co che da co san cho settings_ly_do/linh_kien, xem contentHash.ts). Neu chua co
// hash nao (truoc lan refresh dau tien) thi tinh luon 1 lan o day de khong tra rong.
caLap.get("/version", async (c) => {
  const existing = await c.env.DB.prepare("SELECT hash FROM content_versions WHERE ten_bang = ?")
    .bind(CA_LAP_SNAPSHOT_HASH_KEY)
    .first<{ hash: string }>();
  if (existing) return c.json({ hash: existing.hash });

  // dbGoc: refresh ghi cot ca_lap_* dung chung cho MOI pham vi - khong duoc chay tren D1 da boc pham vi (lib/phamVi.ts).
  const { hash } = await refreshCaLapPrecompute(dbGoc(c.env.DB));
  return c.json({ hash });
});

/** "2026-06" -> { start: "2026-06-01", end: "2026-07-01" } - copy y het monthBounds() cua cases.ts
 * (khong gio o ca 2 dau, xem comment goc o do ve bug so sanh chuoi ngay-thuan-vs-co-gio). */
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

/**
 * Phat hien "ca lap" (cung serial voi ca hoan thanh gan nhat truoc do). TRUOC DAY tinh truc tiep
 * bang LAG() window function quet TOAN BO lich su case_dvbh (~15.6 nghin dong) MOI LAN goi - qua
 * ton kem vi duoc goi lai o nhieu noi (badge thong bao poll moi 5 phut, banner Dashboard, module
 * Ca lap) va lam rows-read D1 vuot han muc free tier (xem phan tich chi phi D1 2026-07-22).
 *
 * GIO DAY: ket qua LAG() duoc TINH SAN dinh ky qua Cron Trigger (lib/caLapRefresh.ts, xem
 * backend/src/index.ts scheduled()), luu vao 2 cot case_dvbh.ca_lap_prior_id/ca_lap_prior_ht. Doc
 * "lap" chi con la 1 truy van WHERE don gian tren index rieng (idx_case_ca_lap_prior_ht,
 * migrations/0017) - chi cham ~816 dong (so ca THAT SU co "lap") thay vi quet ~15.6 nghin dong moi
 * lan, giam ~19 lan chi phi. Danh doi: du lieu co the cham hon toi da 1 chu ky refresh (vd 20 phut)
 * so voi thoi diem import/cap nhat that - chap nhan duoc cho 1 bao cao noi bo.
 */
// Than CTE (khong co tu khoa "WITH" dau) - dung khi can ghep vao GIUA 1 khoi WITH khac (khuVucQuery/
// ktvQuery ben duoi co WITH rieng cua chung, khong the long them 1 "WITH" thu 2 o giua danh sach CTE).
// SUA 2026-11-11: INDEXED BY doi sang idx_case_lap_ht (migration 0159, partial index ca lap THEO NGAY HOAN THANH) - loc thang
// ngay trong index (~1-2k dong) thay vi doc het ~18,7k ca lap moi thang qua idx_case_ca_lap_prior_ht. Phai apply 0159 TRUOC deploy.
// (Lich su:) INDEXED BY bat buoc planner dung partial index 0017 (~816 dong "lap"): khi cau ngoai co them dieu
// kien thoi_gian_hoan_thanh >= ?/< ?, SQLite lam phang CTE roi hay chon NHAM idx_case_hoan_thanh_
// not_null theo range - quet ~17.9 nghin ca da dong moi lan goi thay vi 816 dong (do thuc te bang
// d1 insights 2026-07-23, xac nhan bang EXPLAIN QUERY PLAN). Neu index nay bi xoa, cau lenh se BAO
// LOI ngay (fail-fast) thay vi am tham quet cham - dung quen apply migration 0017 truoc khi deploy.
// SUA 2026-11-16: KHONG dung "SELECT *" trong CTE nua - migration 0170 dua case_dvbh len 99 cot, "*" + 3 cot tinh = 102 > gioi han
// 100 cot/ket qua cua D1 -> MOI cau dung "lap" bao "too many columns in result set" (chot 08:00 Quan ly ton loi tu 15/11, module Ca
// lap, badge). Chi lay dung cac cot cac cau doc qua "lap." dang dung; can them cot thi them vao day (danh sach dung ghepDuCotCa).
// v1.736: ky_thuat_vien cua CTE = KTV hien thi "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts) - bao cao ca lap theo KTV tach theo KTV cap 2.
const LAP_COT_CTE = `id, khu_vuc, doi_tac, quoc_gia, ${ktvHienThiSql("")} AS ky_thuat_vien, seri_san_pham, tinh, nhom_kh, thoi_gian_hoan_thanh, huy_bo_at`;
const CA_LAP_CTE_BODY = `
  lap AS (
    SELECT ${LAP_COT_CTE}, ca_lap_prior_id AS prior_id, ca_lap_prior_ht AS prior_ht,
      (julianday(thoi_gian_hoan_thanh) - julianday(ca_lap_prior_ht)) AS gap_days
    FROM case_dvbh INDEXED BY idx_case_lap_ht
    WHERE ca_lap_prior_ht IS NOT NULL AND huy_bo_at IS NULL
  )
`;
// Ban standalone (co "WITH" dau) - dung khi day la khoi WITH duy nhat cua cau truy van. Export de
// notifications.ts dung lai cho badge sidebar.
export const CA_LAP_CTE = `WITH ${CA_LAP_CTE_BODY}`;

// SUA 2026-10-29: D1 gioi han 100 COT / ket qua - "lap.*" (82 cot case_dvbh + 3 cot tinh cua CTE) + 10 cot giai trinh lap = 95, sat
// gioi han (Quan ly ton da vo dung loi nay o v1.500 khi case_dvbh len 82 cot). Cac cau tra DANH SACH chi lay id + cot rieng cua ca lap,
// roi ghepDuCotCa() lay du cot case_dvbh theo khoa chinh (1 bind json_each) - them cot vao case_dvbh khong lam vo danh sach nua.
const LAP_COT_RIENG = "lap.id AS id, lap.prior_id, lap.prior_ht, lap.gap_days";


const GT_LAP_COLUMNS = `
  gl.id as gt_id, gl.chot_danh_gia_lap, gl.chot_hinh_thuc_xu_ly, gl.dien_giai_lap,
  gl.nguoi_giai_trinh, gl.ngay_giai_trinh, gl.qc_chot, gl.qc_ghi_chu, gl.nguoi_qc, gl.ngay_qc
`;

// GET /api/ca-lap/danh-sach?khu_vuc=&thang=&trang_thai=&page=&pageSize=&export=
caLap.get("/danh-sach", async (c) => {
  const scope = scopeByKhuVuc(c);
  const scopeClauseBase = khuVucWhereClause(scope, "lap.khu_vuc");
  const exclusion = khuVucReportExclusionClause("lap.khu_vuc");
  const scopeClause = { sql: scopeClauseBase.sql + exclusion.sql, binds: [...scopeClauseBase.binds, ...exclusion.binds] };
  const khuVucClause = khuVucAdHocClause("lap.khu_vuc", c.req.query("khu_vuc"));
  const thang = c.req.query("thang") || new Date().toISOString().slice(0, 7);
  const { start, end } = monthBounds(thang);
  const trangThai = c.req.query("trang_thai");
  const isExport = c.req.query("export") === "true";

  let trangThaiClause = "";
  if (trangThai === "qua-han-lap") trangThaiClause = ` AND lap.gap_days > ${NGUONG_NGAY_LAP}`;
  else if (trangThai === "can-danh-gia") trangThaiClause = ` AND lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.chot_danh_gia_lap IS NULL`;
  else if (trangThai === "cho-qc") trangThaiClause = ` AND lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.chot_danh_gia_lap IS NOT NULL AND gl.qc_chot IS NULL`;
  else if (trangThai === "da-chot") trangThaiClause = ` AND lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.qc_chot IS NOT NULL`;
  // v1.739: "Tất cả" (khong truyen trang_thai) = chi ca lap <=45 ngay - ca "Qua han lap" chi xuat khi chon dung tab do.
  else trangThaiClause = ` AND lap.gap_days <= ${NGUONG_NGAY_LAP}`;

  const whereSql = `WHERE lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClause.sql}${khuVucClause.sql}${trangThaiClause}`;
  const binds: unknown[] = [start, end, ...scopeClause.binds, ...khuVucClause.binds];

  const kpiQuery = `${CA_LAP_CTE}
    SELECT
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} THEN 1 ELSE 0 END) as tong_lap,
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.qc_chot IS NOT NULL THEN 1 ELSE 0 END) as da_chot,
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.chot_danh_gia_lap IS NOT NULL AND gl.qc_chot IS NULL THEN 1 ELSE 0 END) as cho_qc,
      SUM(CASE WHEN lap.gap_days > ${NGUONG_NGAY_LAP} THEN 1 ELSE 0 END) as qua_han_lap
    FROM lap LEFT JOIN giai_trinh_lap gl ON gl.case_id = lap.id
    WHERE lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClause.sql}${khuVucClause.sql}`;

  const countQuery = `${CA_LAP_CTE}
    SELECT COUNT(*) as total FROM lap LEFT JOIN giai_trinh_lap gl ON gl.case_id = lap.id ${whereSql}`;

  const rowsQueryBase = `${CA_LAP_CTE}
    SELECT ${LAP_COT_RIENG}, ${GT_LAP_COLUMNS}
    FROM lap LEFT JOIN giai_trinh_lap gl ON gl.case_id = lap.id
    ${whereSql}
    ORDER BY (CASE WHEN lap.nhom_kh LIKE '%VIP%' THEN 0 ELSE 1 END), lap.thoi_gian_hoan_thanh DESC`;

  if (isExport) {
    const { results } = await c.env.DB.prepare(`${rowsQueryBase} LIMIT 5000`).bind(...binds).all<Record<string, unknown>>();
    const lapRows = (await ghepDuCotCa(c.env.DB, results)).map((r) => ({ ...r, loai_dong: "Ca lặp" }) as Record<string, unknown>);

    // Kem theo "ca goc" (case bi lap lai, tham chieu qua prior_id) thanh DONG RIENG trong file xuat -
    // CHOT 2026-09-10 theo yeu cau nguoi dung: chi bo sung ca goc khi ca goc CUNG HOAN THANH TRONG
    // THANG dang xem (start/end da tinh o tren) - neu ca goc hoan thanh o thang khac thi KHONG tai
    // kem (nguoi dung se thay no khi tai file cua dung thang do). WHERE id IN (...) tra thang qua
    // PRIMARY KEY (case_dvbh.id) - index seek, KHONG quet bang, chi phi ti le voi so cap dang co
    // trong trang xuat (xem CLAUDE.md "D1 read-budget discipline").
    const priorIds = [...new Set(lapRows.filter((r) => r.prior_id).map((r) => String(r.prior_id)))];

    // FIX 2026-10-09 (QC bao "loi tai file"): truoc day gom priorIds thanh 1 "IN (?, ?, ...)" - D1 gioi han 100 bind
    // param/cau lenh, ma 1 thang co ~3-4 nghin ca goc (tai khoan xem toan quoc) -> loi "too many SQL variables" -> 500,
    // nut Xuat Excel im lang. Gio lay ca goc bang SUBQUERY tren chinh CTE "lap" + whereSql (1 cau, bind co dinh, khong
    // ton them query/invocation). Doi lai quet lai partial index lap them 1 lan - chap nhan duoc vi chi khi bam xuat.
    let originRows: Record<string, unknown>[] = [];
    if (priorIds.length > 0) {
      const scopeClauseOrigin = khuVucWhereClause(scope, "o.khu_vuc");
      const exclusionOrigin = khuVucReportExclusionClause("o.khu_vuc");
      const { results: originResults } = await c.env.DB.prepare(
        `${CA_LAP_CTE}
        SELECT o.* FROM case_hieu_luc o
        WHERE o.id IN (SELECT lap.prior_id FROM lap LEFT JOIN giai_trinh_lap gl ON gl.case_id = lap.id ${whereSql})
          AND o.thoi_gian_hoan_thanh >= ? AND o.thoi_gian_hoan_thanh < ?${scopeClauseOrigin.sql}${exclusionOrigin.sql}`,
      )
        .bind(...binds, start, end, ...scopeClauseOrigin.binds, ...exclusionOrigin.binds)
        .all();
      originRows = await ganKtvHienThi(c.env.DB, originResults as Record<string, unknown>[]);
    }

    // FIX v1.738 (bao "tai file bi lap ID, danh sach ca trung sai"): 1 serial lap >= 3 lan trong thang (A -> B -> C) thi B vua la
    // "Ca lap" (truoc la A) vua la "Ca goc" cua C -> truoc day ra 2 DONG cung ID; dong ca goc lai xep theo ngay rieng nen tach xa ca lap
    // cua no. Gio: MOI ID 1 dong (ca vua lap vua goc -> loai_dong "Ca lặp + Ca gốc"), xep theo CHUOI SERIAL: VIP truoc, chuoi co ca
    // hoan thanh moi nhat len tren, trong chuoi theo thoi gian tang dan (ca goc -> lap lan 1 -> lap lan 2...).
    const idLap = new Set(lapRows.map((r) => String(r.id)));
    const idGoc = new Set(priorIds);
    for (const r of lapRows) if (idGoc.has(String(r.id))) r.loai_dong = "Ca lặp + Ca gốc";
    const gocRieng = originRows.filter((r) => !idLap.has(String(r.id))).map((r) => ({ ...r, loai_dong: "Ca gốc" }) as Record<string, unknown>);
    const tatCa = [...lapRows, ...gocRieng];
    const khoaSerial = (r: Record<string, unknown>) => String(r.seri_san_pham ?? "").trim().toUpperCase();
    const moiNhatTheoSerial = new Map<string, string>();
    const vipTheoSerial = new Map<string, boolean>();
    for (const r of tatCa) {
      const k = khoaSerial(r);
      const ht = String(r.thoi_gian_hoan_thanh ?? "");
      if (ht > (moiNhatTheoSerial.get(k) ?? "")) moiNhatTheoSerial.set(k, ht);
      if (String(r.nhom_kh ?? "").includes("VIP")) vipTheoSerial.set(k, true);
    }
    const combined = tatCa.sort((a, b) => {
      const ka = khoaSerial(a);
      const kb = khoaSerial(b);
      const aVip = vipTheoSerial.get(ka) ? 0 : 1;
      const bVip = vipTheoSerial.get(kb) ? 0 : 1;
      if (aVip !== bVip) return aVip - bVip;
      if (ka !== kb) {
        const d = (moiNhatTheoSerial.get(kb) ?? "").localeCompare(moiNhatTheoSerial.get(ka) ?? "");
        return d !== 0 ? d : ka.localeCompare(kb);
      }
      return String(a.thoi_gian_hoan_thanh ?? "").localeCompare(String(b.thoi_gian_hoan_thanh ?? "")) || String(a.id).localeCompare(String(b.id));
    });

    return c.json({ rows: combined, thang });
  }

  const page = Math.max(1, Number(c.req.query("page") ?? 1));
  const pageSize = Math.min(200, Math.max(1, Number(c.req.query("pageSize") ?? 20)));
  const offset = (page - 1) * pageSize;

  const [kpiRow, countRow, rowsResult] = await Promise.all([
    c.env.DB.prepare(kpiQuery).bind(start, end, ...scopeClause.binds, ...khuVucClause.binds).first<Record<string, number>>(),
    c.env.DB.prepare(countQuery).bind(...binds).first<{ total: number }>(),
    c.env.DB.prepare(`${rowsQueryBase} LIMIT ? OFFSET ?`).bind(...binds, pageSize, offset).all<Record<string, unknown>>(),
  ]);

  return c.json({
    rows: await ghepDuCotCa(c.env.DB, rowsResult.results),
    page,
    pageSize,
    total: countRow?.total ?? 0,
    thang,
    kpi: {
      tongLap: kpiRow?.tong_lap ?? 0,
      daChot: kpiRow?.da_chot ?? 0,
      choQc: kpiRow?.cho_qc ?? 0,
      quaHanLap: kpiRow?.qua_han_lap ?? 0,
    },
  });
});

// GET /api/ca-lap/danh-sach/list?khu_vuc=&thang= - phan ON DINH cua danh sach (cot case_dvbh +
// prior_id/prior_ht/gap_days), KHONG gom trang thai xu ly (giai_trinh_lap) - dung cho FE cache
// theo hash cua /version (xem frontend/src/lib/staticListCache.ts), chi doi khi import kich hoat
// refreshCaLapPrecompute() (hoac cron an toan hang gio), KHONG doi khi ai do chi giai trinh/chot QC.
// Tra ve TOAN BO (khong phan trang) vi tong so ca lap con nho (~vai tram), loc trang thai + phan
// trang se lam o FE sau khi gop voi /status.
caLap.get("/danh-sach/list", async (c) => {
  const scope = scopeByKhuVuc(c);
  const scopeClauseBase = khuVucWhereClause(scope, "lap.khu_vuc");
  const exclusion = khuVucReportExclusionClause("lap.khu_vuc");
  const scopeClause = { sql: scopeClauseBase.sql + exclusion.sql, binds: [...scopeClauseBase.binds, ...exclusion.binds] };
  const khuVucClause = khuVucAdHocClause("lap.khu_vuc", c.req.query("khu_vuc"));
  const thang = c.req.query("thang") || new Date().toISOString().slice(0, 7);
  const { start, end } = monthBounds(thang);

  const { results } = await c.env.DB.prepare(
    `${CA_LAP_CTE}
     SELECT ${LAP_COT_RIENG} FROM lap
     WHERE lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClause.sql}${khuVucClause.sql}
     ORDER BY lap.thoi_gian_hoan_thanh DESC`,
  )
    .bind(start, end, ...scopeClause.binds, ...khuVucClause.binds)
    .all<Record<string, unknown>>();

  return c.json({ rows: await ghepDuCotCa(c.env.DB, results), thang });
});

// GET /api/ca-lap/danh-sach/status?khu_vuc=&thang= - phan DONG (giai_trinh_lap) cua danh sach -
// LUON tai moi (khong cache), nhung re vi giai_trinh_lap chi co dong voi ca THAT SU da duoc
// GS/QC dong gia/chot (nho hon nhieu so voi tong so ca lap). FE gop voi ket qua /list theo case_id.
caLap.get("/danh-sach/status", async (c) => {
  const scope = scopeByKhuVuc(c);
  const scopeClauseBase = khuVucWhereClause(scope, "c.khu_vuc");
  const exclusion = khuVucReportExclusionClause("c.khu_vuc");
  const scopeClause = { sql: scopeClauseBase.sql + exclusion.sql, binds: [...scopeClauseBase.binds, ...exclusion.binds] };
  const khuVucClause = khuVucAdHocClause("c.khu_vuc", c.req.query("khu_vuc"));
  const thang = c.req.query("thang") || new Date().toISOString().slice(0, 7);
  const { start, end } = monthBounds(thang);

  const { results } = await c.env.DB.prepare(
    // 2026-11-11: planner tu chon idx_case_lap_ht (migration 0159, ca lap theo ngay hoan thanh) -> ~4,3k dong/thang thay vi quet
    // ~29k ca da dong cua thang (do tren DB that; ep CROSS JOIN tu giai_trinh_lap lai ton hon: ~6k).
    `SELECT gl.*
     FROM giai_trinh_lap gl
     JOIN case_hieu_luc c ON c.id = gl.case_id
     WHERE c.ca_lap_prior_ht IS NOT NULL
       AND c.thoi_gian_hoan_thanh >= ? AND c.thoi_gian_hoan_thanh < ?${scopeClause.sql}${khuVucClause.sql}`,
  )
    .bind(start, end, ...scopeClause.binds, ...khuVucClause.binds)
    .all();

  return c.json({ rows: results });
});

const LOI_LAP_LOAI = ["Lap do nghiep vu KTV", "Lap do tay nghe KTV"];

export interface CaLapTongQuanParams {
  khu_vuc?: string;
  thang?: string;
  // Index signature bat buoc de truyen truc tiep vao buildReportKey() (Record<string, string |
  // undefined>) - xem lib/reportCache.ts.
  [key: string]: string | undefined;
}

interface CaLapQueryContext {
  scopeClause: { sql: string; binds: string[] };
  scopeClauseLap: { sql: string; binds: string[] };
  khuVucClause: { sql: string; binds: unknown[] };
  khuVucClauseLap: { sql: string; binds: unknown[] };
  thang: string;
  rasoatBinds: unknown[];
  lapBinds: unknown[];
}

// Cac tham so dan xuat tu params/scope (WHERE clause + binds) dung CHUNG cho ca Block A va Block B
// (R9.3, xem YEU_CAU_BAO_CAO_TINH_SAN.md) - tinh 1 lan duy nhat de tranh 2 khoi bi lech tham so.
function buildCaLapQueryContext(params: CaLapTongQuanParams, scope: string[] | null): CaLapQueryContext {
  const scopeClauseBase = khuVucWhereClause(scope, "khu_vuc");
  const scopeClauseLapBase = khuVucWhereClause(scope, "lap.khu_vuc");
  const exclusion = khuVucReportExclusionClause("khu_vuc");
  const exclusionLap = khuVucReportExclusionClause("lap.khu_vuc");
  const scopeClause = { sql: scopeClauseBase.sql + exclusion.sql, binds: [...scopeClauseBase.binds, ...exclusion.binds] };
  const scopeClauseLap = { sql: scopeClauseLapBase.sql + exclusionLap.sql, binds: [...scopeClauseLapBase.binds, ...exclusionLap.binds] };
  const khuVucFilter = params.khu_vuc;
  const khuVucClause = khuVucAdHocClause("khu_vuc", khuVucFilter);
  const khuVucClauseLap = khuVucAdHocClause("lap.khu_vuc", khuVucFilter);
  const thang = params.thang || new Date().toISOString().slice(0, 7);
  const { start, end } = monthBounds(thang);
  const rasoatBinds = [start, end, ...scopeClause.binds, ...khuVucClause.binds];
  const lapBinds = [start, end, ...scopeClauseLap.binds, ...khuVucClauseLap.binds];
  return { scopeClause, scopeClauseLap, khuVucClause, khuVucClauseLap, thang, rasoatBinds, lapBinds };
}

interface KhuVucRowA {
  nhom: string;
  raSoat: number;
  valid_serial: number;
  serial_sai: number;
  ty_le_serial_sai: number;
  lap_n: number;
  serial_lap: number;
}
interface KhuVucRowB {
  nhom: string;
  da_giai_trinh: number;
  loi_chot: number;
  gs_chua: number;
  qc_chua: number;
}
interface KtvRowA {
  nhom: string;
  raSoat: number;
  lap_n: number;
}
interface KtvRowB {
  nhom: string;
  da_giai_trinh: number;
  loi_chot: number;
}

// Block A (R9.3): CHI doc case_dvbh/blacklist_serial + CTE `lap` (khong JOIN giai_trinh_lap) - cac
// cot nay khong bao gio doi khi co giai trinh lap moi, nen cache rieng theo domain
// ["cases","blacklist"] de KHONG bi tinh lai moi lan co giai trinh/QC moi (chi tinh lai khi import
// hoac blacklist doi).
async function computeCaLapBlockA(db: D1Database, ctx: CaLapQueryContext) {
  const { scopeClause, scopeClauseLap, khuVucClause, khuVucClauseLap, rasoatBinds, lapBinds } = ctx;

  const raSoatQuery = `SELECT COUNT(*) as n FROM case_hieu_luc WHERE thoi_gian_hoan_thanh >= ? AND thoi_gian_hoan_thanh < ?${eligibleClause("", true)}${scopeClause.sql}${khuVucClause.sql}`;
  const validQuery = `SELECT COUNT(*) as n FROM case_hieu_luc
    WHERE thoi_gian_hoan_thanh >= ? AND thoi_gian_hoan_thanh < ?
      AND seri_san_pham IS NOT NULL AND length(seri_san_pham) > 4
      AND NOT EXISTS (SELECT 1 FROM blacklist_serial b WHERE b.seri_san_pham = UPPER(TRIM(case_hieu_luc.seri_san_pham)) AND b.bat_tat = 1)
      ${eligibleClause("", true)}${scopeClause.sql}${khuVucClause.sql}`;

  // Tach tu lapKpiQuery goc: 4 cot nay chi doc CTE `lap` (case_dvbh), khong doc gl.* nen khong can
  // JOIN giai_trinh_lap.
  const lapKpiQueryA = `${CA_LAP_CTE}
    SELECT
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} THEN 1 ELSE 0 END) as tong_lap,
      COUNT(DISTINCT CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} THEN lap.seri_san_pham END) as serial_lap,
      SUM(CASE WHEN lap.gap_days > ${NGUONG_NGAY_LAP} THEN 1 ELSE 0 END) as qua_han_lap,
      COUNT(DISTINCT CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} THEN lap.ky_thuat_vien END) as ktv_lien_quan
    FROM lap
    WHERE lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}`;

  // lapByKvA: chi lap_n/serial_lap (khong JOIN gl) - con_dong/da_giai_trinh/loi_chot/gs_chua/qc_chua
  // chuyen sang Block B, merge lai theo "nhom" o computeCaLapTongQuan. Bo ORDER BY con_dong (chua co
  // o day) - sap xep cuoi cung lam sau khi merge.
  const khuVucQueryA = `
    WITH raSoatByKv AS (
      SELECT khu_vuc, COUNT(*) as raSoat
      FROM case_hieu_luc
      WHERE thoi_gian_hoan_thanh >= ? AND thoi_gian_hoan_thanh < ?${eligibleClause("", true)}${scopeClause.sql}${khuVucClause.sql}
      GROUP BY khu_vuc
    ),
    validByKv AS (
      SELECT khu_vuc, COUNT(*) as validSerial
      FROM case_hieu_luc
      WHERE thoi_gian_hoan_thanh >= ? AND thoi_gian_hoan_thanh < ?
        AND seri_san_pham IS NOT NULL AND length(seri_san_pham) > 4
        AND NOT EXISTS (SELECT 1 FROM blacklist_serial b WHERE b.seri_san_pham = UPPER(TRIM(case_hieu_luc.seri_san_pham)) AND b.bat_tat = 1)
        ${eligibleClause("", true)}${scopeClause.sql}${khuVucClause.sql}
      GROUP BY khu_vuc
    ),
    ${CA_LAP_CTE_BODY},
    lapByKvA AS (
      SELECT lap.khu_vuc,
        SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} THEN 1 ELSE 0 END) as lap_n,
        COUNT(DISTINCT CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} THEN lap.seri_san_pham END) as serial_lap
      FROM lap
      WHERE lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}
      GROUP BY lap.khu_vuc
    )
    SELECT r.khu_vuc as nhom, r.raSoat,
      COALESCE(v.validSerial,0) as valid_serial,
      (r.raSoat - COALESCE(v.validSerial,0)) as serial_sai,
      ROUND(CASE WHEN r.raSoat > 0 THEN CAST((r.raSoat - COALESCE(v.validSerial,0)) AS REAL) * 100 / r.raSoat ELSE 0 END, 1) as ty_le_serial_sai,
      COALESCE(l.lap_n,0) as lap_n,
      COALESCE(l.serial_lap,0) as serial_lap
    FROM raSoatByKv r
    LEFT JOIN validByKv v ON v.khu_vuc = r.khu_vuc
    LEFT JOIN lapByKvA l ON l.khu_vuc = r.khu_vuc`;

  // lapByKtvA: chi lap_n (khong JOIN gl) - da_giai_trinh/loi_chot chuyen sang Block B. Top 15 +
  // ORDER BY lap_n van quyet dinh o day (Block A), Block B chi bo sung 2 cot con lai.
  const ktvQueryA = `
    WITH raSoatByKtv AS (
      SELECT ${ktvHienThiSql("")} AS ky_thuat_vien, COUNT(*) as raSoat
      FROM case_hieu_luc
      WHERE thoi_gian_hoan_thanh >= ? AND thoi_gian_hoan_thanh < ?${eligibleClause("", true)}${scopeClause.sql}${khuVucClause.sql}
      GROUP BY 1
    ),
    ${CA_LAP_CTE_BODY},
    lapByKtvA AS (
      SELECT lap.ky_thuat_vien,
        SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} THEN 1 ELSE 0 END) as lap_n
      FROM lap
      WHERE lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}
      GROUP BY lap.ky_thuat_vien
    )
    SELECT l.ky_thuat_vien as nhom, COALESCE(r.raSoat,0) as raSoat, l.lap_n
    FROM lapByKtvA l LEFT JOIN raSoatByKtv r ON r.ky_thuat_vien = l.ky_thuat_vien
    WHERE l.ky_thuat_vien IS NOT NULL AND l.lap_n > 0
    ORDER BY l.lap_n DESC LIMIT 15`;

  const trendQuery = `${CA_LAP_CTE}
    SELECT date(lap.thoi_gian_hoan_thanh) as ngay, COUNT(*) as so_ca
    FROM lap
    WHERE lap.gap_days <= ${NGUONG_NGAY_LAP} AND lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}
    GROUP BY ngay ORDER BY ngay ASC`;

  const topKtvQuery = `${CA_LAP_CTE}
    SELECT lap.ky_thuat_vien as nhom, COUNT(*) as so_ca
    FROM lap
    WHERE lap.gap_days <= ${NGUONG_NGAY_LAP} AND lap.ky_thuat_vien IS NOT NULL AND lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}
    GROUP BY lap.ky_thuat_vien ORDER BY so_ca DESC LIMIT 8`;

  const topTinhQuery = `${CA_LAP_CTE}
    SELECT lap.tinh as nhom, COUNT(*) as so_ca
    FROM lap
    WHERE lap.gap_days <= ${NGUONG_NGAY_LAP} AND lap.tinh IS NOT NULL AND lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}
    GROUP BY lap.tinh ORDER BY so_ca DESC LIMIT 8`;

  const [raSoatRow, validRow, lapKpiRow, khuVucRes, ktvRes, trendRes, topKtvRes, topTinhRes] = await Promise.all([
    db.prepare(raSoatQuery).bind(...rasoatBinds).first<{ n: number }>(),
    db.prepare(validQuery).bind(...rasoatBinds).first<{ n: number }>(),
    db.prepare(lapKpiQueryA).bind(...lapBinds).first<Record<string, number>>(),
    db.prepare(khuVucQueryA).bind(...rasoatBinds, ...rasoatBinds, ...lapBinds).all<KhuVucRowA>(),
    db.prepare(ktvQueryA).bind(...rasoatBinds, ...lapBinds).all<KtvRowA>(),
    db.prepare(trendQuery).bind(...lapBinds).all(),
    db.prepare(topKtvQuery).bind(...lapBinds).all(),
    db.prepare(topTinhQuery).bind(...lapBinds).all(),
  ]);

  return {
    tongCanRaSoat: raSoatRow?.n ?? 0,
    tongSerialChuan: validRow?.n ?? 0,
    tongLap: lapKpiRow?.tong_lap ?? 0,
    serialLapCount: lapKpiRow?.serial_lap ?? 0,
    quaHanLap: lapKpiRow?.qua_han_lap ?? 0,
    ktvLienQuan: lapKpiRow?.ktv_lien_quan ?? 0,
    khuVuc: khuVucRes.results,
    ktv: ktvRes.results,
    trend: trendRes.results,
    topKtv: topKtvRes.results,
    topTinh: topTinhRes.results,
  };
}

// Block B (R9.3): cac cot PHAI JOIN giai_trinh_lap (tien do xu ly - "da giai trinh"/"loi lap da
// chot"/trang thai GS-QC...) - cache rieng theo domain ["cases","giai_trinh_lap","blacklist"], tinh
// lai moi khi co giai trinh lap moi (dung y muc dich chinh cua cac con so nay).
async function computeCaLapBlockB(db: D1Database, ctx: CaLapQueryContext) {
  const { scopeClauseLap, khuVucClauseLap, lapBinds } = ctx;

  const lapKpiQueryB = `${CA_LAP_CTE}
    SELECT
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.chot_danh_gia_lap IS NOT NULL THEN 1 ELSE 0 END) as da_giai_trinh,
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.chot_danh_gia_lap IS NULL THEN 1 ELSE 0 END) as gs_chua,
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.qc_chot IS NULL THEN 1 ELSE 0 END) as qc_chua,
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND COALESCE(gl.qc_chot, gl.chot_danh_gia_lap) IN ('${LOI_LAP_LOAI[0]}','${LOI_LAP_LOAI[1]}') THEN 1 ELSE 0 END) as loi_lap_da_chot
    FROM lap LEFT JOIN giai_trinh_lap gl ON gl.case_id = lap.id
    WHERE lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}`;

  // lapByKvB: da_giai_trinh/loi_chot/gs_chua/qc_chua theo khu_vuc (JOIN gl). con_dong KHONG tinh o
  // day nua vi can lap_n cua Block A - tinh lai o buoc merge JS (giu dung cong thuc goc lap_n -
  // da_giai_trinh).
  const khuVucQueryB = `
    WITH ${CA_LAP_CTE_BODY},
    lapByKvB AS (
      SELECT lap.khu_vuc,
        SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.chot_danh_gia_lap IS NOT NULL THEN 1 ELSE 0 END) as da_giai_trinh,
        SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND COALESCE(gl.qc_chot, gl.chot_danh_gia_lap) IN ('${LOI_LAP_LOAI[0]}','${LOI_LAP_LOAI[1]}') THEN 1 ELSE 0 END) as loi_chot,
        SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.chot_danh_gia_lap IS NULL THEN 1 ELSE 0 END) as gs_chua,
        SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.qc_chot IS NULL THEN 1 ELSE 0 END) as qc_chua
      FROM lap LEFT JOIN giai_trinh_lap gl ON gl.case_id = lap.id
      WHERE lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}
      GROUP BY lap.khu_vuc
    )
    SELECT khu_vuc as nhom, da_giai_trinh, loi_chot, gs_chua, qc_chua FROM lapByKvB`;

  const ktvQueryB = `${CA_LAP_CTE}
    SELECT lap.ky_thuat_vien as nhom,
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND gl.chot_danh_gia_lap IS NOT NULL THEN 1 ELSE 0 END) as da_giai_trinh,
      SUM(CASE WHEN lap.gap_days <= ${NGUONG_NGAY_LAP} AND COALESCE(gl.qc_chot, gl.chot_danh_gia_lap) IN ('${LOI_LAP_LOAI[0]}','${LOI_LAP_LOAI[1]}') THEN 1 ELSE 0 END) as loi_chot
    FROM lap LEFT JOIN giai_trinh_lap gl ON gl.case_id = lap.id
    WHERE lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}
    GROUP BY lap.ky_thuat_vien`;

  const trangThaiQuery = `${CA_LAP_CTE}
    SELECT
      CASE WHEN gl.qc_chot IS NOT NULL THEN 'da-chot' WHEN gl.chot_danh_gia_lap IS NOT NULL THEN 'cho-qc' ELSE 'can-danh-gia' END as trang_thai,
      COUNT(*) as so_ca
    FROM lap LEFT JOIN giai_trinh_lap gl ON gl.case_id = lap.id
    WHERE lap.gap_days <= ${NGUONG_NGAY_LAP} AND lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}
    GROUP BY trang_thai`;

  const loaiChotQuery = `${CA_LAP_CTE}
    SELECT COALESCE(gl.qc_chot, gl.chot_danh_gia_lap) as loai, COUNT(*) as so_ca
    FROM lap LEFT JOIN giai_trinh_lap gl ON gl.case_id = lap.id
    WHERE lap.gap_days <= ${NGUONG_NGAY_LAP} AND COALESCE(gl.qc_chot, gl.chot_danh_gia_lap) IS NOT NULL
      AND lap.thoi_gian_hoan_thanh >= ? AND lap.thoi_gian_hoan_thanh < ?${scopeClauseLap.sql}${khuVucClauseLap.sql}
    GROUP BY loai ORDER BY so_ca DESC`;

  const [lapKpiRow, khuVucRes, ktvRes, trangThaiRes, loaiChotRes] = await Promise.all([
    db.prepare(lapKpiQueryB).bind(...lapBinds).first<Record<string, number>>(),
    db.prepare(khuVucQueryB).bind(...lapBinds).all<KhuVucRowB>(),
    db.prepare(ktvQueryB).bind(...lapBinds).all<KtvRowB>(),
    db.prepare(trangThaiQuery).bind(...lapBinds).all(),
    db.prepare(loaiChotQuery).bind(...lapBinds).all(),
  ]);

  return {
    daGiaiTrinh: lapKpiRow?.da_giai_trinh ?? 0,
    gsChua: lapKpiRow?.gs_chua ?? 0,
    qcChua: lapKpiRow?.qc_chua ?? 0,
    loiLapDaChot: lapKpiRow?.loi_lap_da_chot ?? 0,
    khuVuc: khuVucRes.results,
    ktv: ktvRes.results,
    trangThai: trangThaiRes.results,
    loaiChot: loaiChotRes.results,
  };
}

// Tach rieng TOAN BO phan tinh toan cua /tong-quan thanh 1 ham - dung chung cho ca compute-on-miss
// (cachedReport ben duoi) va warm-up sau import (R7, xem YEU_CAU_BAO_CAO_TINH_SAN.md). "Loai chot
// hieu luc" luon uu tien QC (COALESCE(qc_chot, chot_danh_gia_lap)) dung y het logic goc "c._loai =
// qc || giamsat || null".
//
// R9.3: truoc day 1 ham goi 10 query song song trong CUNG 1 cachedReport domain gop ["cases",
// "giai_trinh_lap","blacklist"] - nghia la moi lan co giai trinh lap moi, CA cac cot thuan import
// (raSoat/valid/tong_lap...) cung bi tinh lai du gia tri khong doi. GIO DAY tach 2 khoi cache doc
// lap (Block A domain ["cases","blacklist"], Block B domain ["cases","giai_trinh_lap","blacklist"])
// roi merge ket qua theo khoa "nhom" (khu_vuc/ky_thuat_vien) bang Map trong JS - 1 khu_vuc/ky_thuat_vien
// chi xuat hien o 1 trong 2 block van duoc giu dong, cac cot con thieu mac dinh 0 (giong het gia tri
// COALESCE(...,0) cua cau SQL goc).
export async function computeCaLapTongQuan(db: D1Database, params: CaLapTongQuanParams, scope: string[] | null) {
  const ctx = buildCaLapQueryContext(params, scope);
  const keyA = buildReportKey("ca-lap/tong-quan-a-v2", params, scope);
  const keyB = buildReportKey("ca-lap/tong-quan-b-v2", params, scope);

  const [blockA, blockB] = await Promise.all([
    // "settings" them 2026-08-29: Block A doc eligibleClause() (raSoatQuery/validQuery/khuVucQueryA/
    // ktvQueryA) - eligibleClause gio co dieu kien NOT EXISTS tren settings_loai_yeu_cau_bo_qua_lap
    // (migration 0103), doi khi Admin them/bat/tat 1 dong trong danh muc do (bump domain "settings",
    // xem routes/settings.ts POST/PATCH /loai-yeu-cau-bo-qua-lap).
    cachedReport(db, keyA, ["cases", "blacklist", "settings"], () => computeCaLapBlockA(db, ctx)),
    cachedReport(db, keyB, ["cases", "giai_trinh_lap", "blacklist"], () => computeCaLapBlockB(db, ctx)),
  ]);

  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const { tongCanRaSoat, tongSerialChuan, tongLap, serialLapCount, quaHanLap, ktvLienQuan } = blockA;
  const { daGiaiTrinh, gsChua, qcChua, loiLapDaChot } = blockB;

  // Merge khuVuc[]: Block A (raSoat/valid_serial/lap_n/serial_lap) LEFT-union Block B (da_giai_trinh/
  // loi_chot/gs_chua/qc_chua) theo "nhom" = khu_vuc. con_dong tinh lai o day = lap_n (Block A) -
  // da_giai_trinh (Block B), dung y het cong thuc SQL goc "COALESCE(l.lap_n,0) - COALESCE(l.da_giai_trinh,0)".
  const khuVucAMap = new Map<string, KhuVucRowA>((blockA.khuVuc as KhuVucRowA[]).map((r) => [r.nhom, r]));
  const khuVucBMap = new Map<string, KhuVucRowB>((blockB.khuVuc as KhuVucRowB[]).map((r) => [r.nhom, r]));
  const khuVucKeys = new Set<string>([...khuVucAMap.keys(), ...khuVucBMap.keys()]);
  const khuVuc = [...khuVucKeys]
    .map((nhom) => {
      const a = khuVucAMap.get(nhom);
      const b = khuVucBMap.get(nhom);
      const lapN = a?.lap_n ?? 0;
      const daGiaiTrinhKv = b?.da_giai_trinh ?? 0;
      return {
        nhom,
        raSoat: a?.raSoat ?? 0,
        valid_serial: a?.valid_serial ?? 0,
        serial_sai: a?.serial_sai ?? 0,
        ty_le_serial_sai: a?.ty_le_serial_sai ?? 0,
        lap_n: lapN,
        serial_lap: a?.serial_lap ?? 0,
        con_dong: lapN - daGiaiTrinhKv,
        da_giai_trinh: daGiaiTrinhKv,
        loi_chot: b?.loi_chot ?? 0,
        gs_chua: b?.gs_chua ?? 0,
        qc_chua: b?.qc_chua ?? 0,
      };
    })
    .sort((x, y) => y.con_dong - x.con_dong || y.lap_n - x.lap_n);

  // Merge ktvTable[]: thanh phan + thu tu (top 15 theo lap_n) do Block A quyet dinh (giong het
  // WHERE l.lap_n > 0 ORDER BY l.lap_n DESC LIMIT 15 cua cau goc) - Block B chi bo sung
  // da_giai_trinh/loi_chot cho dung ky_thuat_vien do (mac dinh 0 neu vi ly do nao khong co dong
  // tuong ung o Block B).
  const ktvBMap = new Map<string, KtvRowB>((blockB.ktv as KtvRowB[]).map((r) => [r.nhom, r]));
  const ktvTable = (blockA.ktv as KtvRowA[]).map((row) => {
    const b = ktvBMap.get(row.nhom);
    return {
      nhom: row.nhom,
      raSoat: row.raSoat,
      lap_n: row.lap_n,
      da_giai_trinh: b?.da_giai_trinh ?? 0,
      loi_chot: b?.loi_chot ?? 0,
    };
  });

  return {
    thang: ctx.thang,
    kpi: {
      tongCanRaSoat,
      tongSerialChuan,
      // "Serial sai" = rong + do dai <=4 + dang bi blacklist (bat_tat=1) - phan bu chinh xac cua
      // tongSerialChuan trong cung tap "can ra soat", dung lai 2 con so da tinh o tren thay vi
      // viet them 1 truy van rieng.
      tySerialSai: pct(tongCanRaSoat - tongSerialChuan, tongCanRaSoat),
      tongLap,
      serialLapCount,
      quaHanLap,
      daGiaiTrinh,
      chuaGiaiTrinh: tongLap - daGiaiTrinh,
      ktvLienQuan,
      loiLapDaChot,
      tyLeLoiLap: pct(loiLapDaChot, tongCanRaSoat),
      gsRate: pct(tongLap - gsChua, tongLap),
      qcRate: pct(tongLap - qcChua, tongLap),
    },
    khuVuc,
    ktvTable,
    charts: {
      trend: blockA.trend,
      trangThai: blockB.trangThai,
      topKtv: blockA.topKtv,
      loaiChot: blockB.loaiChot,
      topTinh: blockA.topTinh,
    },
  };
}

// GET /api/ca-lap/tong-quan?khu_vuc=&thang= - KPI + bao cao theo khu vuc/KTV + du lieu bieu do,
// tuong duong tab "Bao cao tong quan" cua cong cu Radar Lap cu. computeCaLapTongQuan() tu quan ly 2
// cache doc lap ben trong (Block A domain "cases"/"blacklist", Block B them "giai_trinh_lap" - xem
// R9.3) nen route KHONG boc them 1 lop cachedReport nua o day (se lam vo hieu hoa loi ich tach cache
// neu boc them).
caLap.get("/tong-quan", async (c) => {
  const scope = scopeByKhuVuc(c);
  const params: CaLapTongQuanParams = { khu_vuc: c.req.query("khu_vuc"), thang: c.req.query("thang") };
  const payload = await computeCaLapTongQuan(c.env.DB, params, scope);
  return c.json(payload);
});

/**
 * Dung boi GET /api/cases/:id (cases.ts) de gan them thong tin phat hien lap vao Chi tiet ca -
 * scope thang WHERE c.seri_san_pham = ? (1 partition, re) nen van dung dung CTE tren, chi khac dau
 * vao rat nho so voi quet toan bang.
 */
export async function getCaLapDetection(db: D1Database, caseId: string) {
  // SUA 2026-11-10 (ra soat tai du lieu): 5 cau gop 1 db.batch (1 luot D1) thay vi 1 + 4 luot - serial lay bang subquery theo id.
  const SERI = "(SELECT seri_san_pham FROM case_dvbh WHERE id = ?)";
  const [seriKq, detectionKq, giaiTrinhLapKq, lichSu, blacklistKq] = await db.batch<Record<string, unknown>>([
    db.prepare("SELECT seri_san_pham FROM case_dvbh WHERE id = ?").bind(caseId),
    // CHOT 2026-08-20 (rao soat lag): lookup TRUC TIEP theo PK "id" (bieu thuc gap_days/prior_id/
    // prior_ht giu NGUYEN nhu CA_LAP_CTE) thay vi build ca CTE "lap" (toan bo case co ca_lap_prior_ht
    // IS NOT NULL, ~9k dong va tang dan theo thoi gian) roi moi loc 1 dong - D1 Insights do duoc CTE
    // nay doc ~9.130 rows/lan x ~1.000 lan/ngay = ~9,2 trieu rows/ngay chi de lay 1 dong. Ket qua tra
    // ve giong het (cung dieu kien, cung 4 cot), chi khac duong doc.
    db
      .prepare(
        `SELECT id, ca_lap_prior_id AS prior_id, ca_lap_prior_ht AS prior_ht,
                (julianday(thoi_gian_hoan_thanh) - julianday(ca_lap_prior_ht)) AS gap_days
         FROM case_hieu_luc WHERE id = ? AND ca_lap_prior_ht IS NOT NULL AND huy_bo_at IS NULL`,
      )
      .bind(caseId),
    db.prepare("SELECT * FROM giai_trinh_lap WHERE case_id = ?").bind(caseId),
    // CHOT 2026-08-05: sap xep + tinh khoang cach giua cac ca lap gio dua theo thoi_gian_cskh_tiep_nhan
    // (khong phai thoi_gian_hoan_thanh nhu truoc) - "khoang cach" nghiep vu dung phai la "may lai bi
    // hong lai sau bao lau", tuc tu luc DONG ca truoc den luc MO ca sau, khong phai tu luc DONG ca
    // truoc den luc DONG ca sau (xem cong thuc gapDays o CaseDetail.tsx "Chuoi lich su theo serial").
    // "eligible_for_eval" (CHOT 2026-08-05) - khop CHINH XAC dieu kien hien nut "Xu ly ca lap"/tao
    // duoc detection (ca_lap_prior_ht IS NOT NULL, chua bi huy, gap <= NGUONG_NGAY_LAP) de FE quyet
    // dinh hien nut "Danh gia lap" hay nhan "Khong tinh lap" cho TUNG dong - tranh hien nut roi bam
    // vao moi biet khong danh gia duoc (vd ca da huy - "Hủy ca" an ca khoi MOI hang doi can xu ly,
    // ca lap cung khong ngoai le, xem dialog xac nhan Huy ca).
    // LEFT JOIN giai_trinh_lap de tra kem trang thai danh gia lap DA CHOT (chot_danh_gia_lap/qc_chot)
    // cua TUNG ca trong chuoi (CHOT 2026-08-05) - hien "(GS: ... QC: ...)" canh moc gio dong ca, giup
    // nguoi xem biet nhanh ca nao da duoc xu ly ma khong phai bam vao tung ca de kiem tra.
    db
      .prepare(
        `SELECT c.id, c.thoi_gian_cskh_tiep_nhan, c.thoi_gian_hoan_thanh, ${ktvHienThiSql("c.")} AS ky_thuat_vien, c.tien_do_hoan_thanh, c.cach_thuc_xu_ly, c.link_crm, c.huy_bo_at,
                (c.ca_lap_prior_ht IS NOT NULL AND c.huy_bo_at IS NULL AND (julianday(c.thoi_gian_hoan_thanh) - julianday(c.ca_lap_prior_ht)) <= ${NGUONG_NGAY_LAP}) as eligible_for_eval,
                gl.chot_danh_gia_lap, gl.qc_chot
         FROM case_hieu_luc c LEFT JOIN giai_trinh_lap gl ON gl.case_id = c.id
         WHERE c.seri_san_pham = ${SERI} ORDER BY c.thoi_gian_cskh_tiep_nhan DESC`,
      )
      .bind(caseId),
    // Dung de CaseDetail hien badge "da blacklist" thay vi nut them (tranh nham lan/them trung) -
    // xem eligibleClause() o tren, dinh nghia serial "sai" trong /tong-quan cung dua vao dieu kien nay.
    db.prepare(`SELECT 1 FROM blacklist_serial WHERE seri_san_pham = UPPER(TRIM(${SERI})) AND bat_tat = 1`).bind(caseId),
  ]);
  if (!seriKq.results[0]?.seri_san_pham) return { detection: null, giaiTrinhLap: null, lichSu: [], serialBlacklisted: false };
  const detectionRow = detectionKq.results[0] as { id: string; gap_days: number; prior_id: string; prior_ht: string } | undefined;
  const giaiTrinhLapRow = giaiTrinhLapKq.results[0];
  const blacklistRow = blacklistKq.results[0];

  return {
    detection: detectionRow ? { gapDays: detectionRow.gap_days, priorId: detectionRow.prior_id, priorHt: detectionRow.prior_ht } : null,
    giaiTrinhLap: giaiTrinhLapRow ?? null,
    lichSu: lichSu.results,
    serialBlacklisted: !!blacklistRow,
  };
}

// GET /api/ca-lap/:caseId/detection - ban rut gon cua getCaLapDetection() (chi detection +
// giaiTrinhLap, bo lichSu/serialBlacklisted khong can) - dung boi CaLapEvalModal.tsx de danh gia lap
// cho 1 ca BAT KY trong "Chuoi lich su theo serial" (khong chi ca dang mo o CaseDetail), tranh phai
// tai toan bo GET /cases/:id (nang hon nhieu, gom ca giai_trinh/vi_pham/... khong lien quan).
caLap.get("/:caseId/detection", async (c) => {
  const caseId = c.req.param("caseId");
  const caseRow = await c.env.DB.prepare("SELECT khu_vuc FROM case_dvbh WHERE id = ?").bind(caseId).first<{ khu_vuc: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);
  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }
  const { detection, giaiTrinhLap } = await getCaLapDetection(c.env.DB, caseId);
  return c.json({ detection, giaiTrinhLap });
});

// POST /api/ca-lap/:caseId/gs - Giam sat "Chot lap": ghi nhan Chot danh gia lap (cap 1) CUNG LUC
// voi Hinh thuc xu ly (chot_hinh_thuc_xu_ly optional - frontend luon gui kem vi da gop UI thanh
// 1 nut duy nhat "Chot lap", khong con endpoint /hinh-thuc rieng nua).
caLap.post("/:caseId/gs", requireRole("Giam sat", "Admin"), async (c) => {
  const caseId = c.req.param("caseId");

  // Kiem tra pham vi khu_vuc - dung y het pattern o cases.ts POST /:id/giai-trinh va napGas.ts
  // PATCH /:id/danh-gia (khong duoc bo sot cho endpoint ghi nao cua vai tro Giam sat, neu khong 1
  // Giam sat khu vuc A co the ghi danh gia "ca lap" cho case thuoc khu vuc B chi can biet caseId).
  const caseRow = await c.env.DB.prepare("SELECT khu_vuc FROM case_dvbh WHERE id = ?")
    .bind(caseId)
    .first<{ khu_vuc: string | null }>();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);
  const scope = scopeByKhuVuc(c);
  if (scope !== null && !scope.includes(String(caseRow.khu_vuc))) {
    return c.json({ error: "FORBIDDEN_KHU_VUC" }, 403);
  }



  const body = await c.req.json<{ chot_danh_gia_lap: string; dien_giai_lap?: string; chot_hinh_thuc_xu_ly?: string }>();
  if (!CA_LAP_LOAI_KEYS.includes(body.chot_danh_gia_lap as (typeof CA_LAP_LOAI_KEYS)[number])) {
    return c.json({ error: "INVALID_CHOT_DANH_GIA_LAP" }, 400);
  }
  if (body.chot_hinh_thuc_xu_ly !== undefined && !HINH_THUC_XU_LY_KEYS.includes(body.chot_hinh_thuc_xu_ly as (typeof HINH_THUC_XU_LY_KEYS)[number])) {
    return c.json({ error: "INVALID_HINH_THUC_XU_LY" }, 400);
  }
  const user = c.get("user");
  const id = await nextSequentialId(c.env.DB, "giai_trinh_lap", "CL", 6);
  const row = await c.env.DB.prepare(
    `INSERT INTO giai_trinh_lap (id, case_id, chot_danh_gia_lap, dien_giai_lap, chot_hinh_thuc_xu_ly, nguoi_giai_trinh, ngay_giai_trinh)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now', '+7 hours'))
     ON CONFLICT(case_id) DO UPDATE SET
       chot_danh_gia_lap = excluded.chot_danh_gia_lap,
       dien_giai_lap = excluded.dien_giai_lap,
       chot_hinh_thuc_xu_ly = COALESCE(excluded.chot_hinh_thuc_xu_ly, giai_trinh_lap.chot_hinh_thuc_xu_ly),
       nguoi_giai_trinh = excluded.nguoi_giai_trinh,
       ngay_giai_trinh = excluded.ngay_giai_trinh
     RETURNING *`,
  )
    .bind(id, caseId, body.chot_danh_gia_lap, body.dien_giai_lap ?? null, body.chot_hinh_thuc_xu_ly ?? null, user.email)
    .first();
  // Bump domain "giai_trinh_lap" (xem lib/dataVersions.ts).
  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["giai_trinh_lap"]));
  return c.json(row);
});

// POST /api/ca-lap/:caseId/qc - QC chot cap 2. Dung y het ban goc Radar Lap (Code.gs saveGiaiTrinhQC):
// QC va Giam sat la 2 nguoi danh gia DOC LAP, KHONG bat buoc phai co "Chot danh gia lap" cua Giam
// sat truoc - QC co the tu tao moi dong giai_trinh_lap tu dau (upsert giong het pattern /gs, /hinh-thuc).
caLap.post("/:caseId/qc", requireRole("QC", "Admin"), async (c) => {
  const caseId = c.req.param("caseId");

  // QC khong gioi han khu_vuc (QC nam trong ROLES_XEM_TOAN_BO - "xem nhu Viewer", xem types.ts) nen
  // khong can scope check nhu /gs, nhung VAN can xac nhan case ton tai + la "ca lap" thuc su truoc
  // khi INSERT - giong het pattern eligibility o /gs ben tren. Thieu buoc nay: case_id sai hien nay
  // roi vao FK violation (giai_trinh_lap.case_id REFERENCES case_dvbh) -> loi 500 chung chung thay
  // vi 1 loi nghiep vu ro rang.
  const caseRow = await c.env.DB.prepare("SELECT id FROM case_dvbh WHERE id = ?").bind(caseId).first();
  if (!caseRow) return c.json({ error: "NOT_FOUND" }, 404);


  // CHOT 2026-08-05: QC gio duoc sua lai CA "Hinh thuc xu ly" (truoc chi Giam sat moi dat duoc, QC
  // chi xem) - dung CHUNG 1 cot chot_hinh_thuc_xu_ly voi /gs (QC "chot" la tieng noi cuoi cung, y
  // het cach qc_chot da "de de" len chot_danh_gia_lap o moi noi doc COALESCE(qc_chot,
  // chot_danh_gia_lap)). chot_hinh_thuc_xu_ly optional + COALESCE-giu-nguyen-neu-khong-gui, dung y
  // het pattern /gs - QC khong gui thi khong lam mat gia tri Giam sat da dat.
  const body = await c.req.json<{ qc_chot: string; qc_ghi_chu?: string; chot_hinh_thuc_xu_ly?: string }>();
  if (!CA_LAP_LOAI_KEYS.includes(body.qc_chot as (typeof CA_LAP_LOAI_KEYS)[number])) {
    return c.json({ error: "INVALID_QC_CHOT" }, 400);
  }
  if (body.chot_hinh_thuc_xu_ly !== undefined && !HINH_THUC_XU_LY_KEYS.includes(body.chot_hinh_thuc_xu_ly as (typeof HINH_THUC_XU_LY_KEYS)[number])) {
    return c.json({ error: "INVALID_HINH_THUC_XU_LY" }, 400);
  }
  const user = c.get("user");
  const id = await nextSequentialId(c.env.DB, "giai_trinh_lap", "CL", 6);
  const row = await c.env.DB.prepare(
    `INSERT INTO giai_trinh_lap (id, case_id, qc_chot, qc_ghi_chu, chot_hinh_thuc_xu_ly, nguoi_qc, ngay_qc)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now', '+7 hours'))
     ON CONFLICT(case_id) DO UPDATE SET
       qc_chot = excluded.qc_chot,
       qc_ghi_chu = excluded.qc_ghi_chu,
       chot_hinh_thuc_xu_ly = COALESCE(excluded.chot_hinh_thuc_xu_ly, giai_trinh_lap.chot_hinh_thuc_xu_ly),
       nguoi_qc = excluded.nguoi_qc,
       ngay_qc = excluded.ngay_qc
     RETURNING *`,
  )
    .bind(id, caseId, body.qc_chot, body.qc_ghi_chu ?? null, body.chot_hinh_thuc_xu_ly ?? null, user.email)
    .first();
  // Bump domain "giai_trinh_lap" (xem lib/dataVersions.ts).
  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["giai_trinh_lap"]));
  return c.json(row);
});

// ---------- Blacklist serial ----------

// GET /api/ca-lap/blacklist - mo cho moi user da duyet (kiem tra trang thai tren nut them nhanh o CaseDetail)
caLap.get("/blacklist", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT * FROM blacklist_serial ORDER BY ngay_them DESC").all();
  return c.json({ rows: results });
});

caLap.post("/blacklist", requireRole("Giam sat", "QC", "Admin"), async (c) => {
  const body = await c.req.json<{ seri_san_pham: string }>();
  const seri = String(body.seri_san_pham ?? "").trim().toUpperCase();
  if (!seri) return c.json({ error: "MISSING_SERI" }, 400);

  const user = c.get("user");
  const row = await c.env.DB.prepare(
    `INSERT INTO blacklist_serial (seri_san_pham, nguoi_them, ngay_them) VALUES (?, ?, ?)
     ON CONFLICT(seri_san_pham) DO UPDATE SET bat_tat = 1
     RETURNING *`,
  )
    .bind(seri, user.email, nowVN())
    .first();
  // Blacklist la 1 dieu kien loc NGAY TRONG WHERE cua precompute (xem caLapRefresh.ts) - serial vua
  // bi tat/bat se doi ca danh sach "ca lap" that su (khong chi 1 truong trang thai), nen phai tinh
  // lai ngay giong luc import, khong the doi den cron an toan hang gio. LUON FULL recompute (KHONG
  // truyen serial de incremental): blacklist luu serial da CHUAN HOA (trim + toUpperCase) trong khi
  // case_dvbh.seri_san_pham la gia tri THO - so khop IN (...) theo gia tri tho se BO SOT cac case co
  // serial viet thuong/thua khoang trang (dieu kien NOT EXISTS trong CTE so sanh qua UPPER(TRIM(...)),
  // khong the liet ke het bien the tho trong mot menh de IN). Thao tac blacklist hiem nen chi phi
  // full recompute chap nhan duoc.
  c.executionCtx.waitUntil(refreshCaLapPrecompute(c.env.DB));
  // Bump domain "blacklist" (xem lib/dataVersions.ts).
  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["blacklist"]));
  return c.json(row, 201);
});

caLap.patch("/blacklist/:id", requireRole("Giam sat", "QC", "Admin"), async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json<{ bat_tat: boolean }>();
  await c.env.DB.prepare("UPDATE blacklist_serial SET bat_tat = ? WHERE id = ?")
    .bind(body.bat_tat ? 1 : 0, id)
    .run();
  // Full recompute - khong incremental duoc voi serial blacklist da chuan hoa, xem POST /blacklist tren.
  c.executionCtx.waitUntil(refreshCaLapPrecompute(c.env.DB));
  // Bump domain "blacklist" (xem lib/dataVersions.ts).
  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["blacklist"]));
  return c.json({ ok: true });
});

// DELETE /api/ca-lap/blacklist/:id - xoa han 1 dong khoi bang (khac voi PATCH bat_tat=0 chi tam
// tat: dung khi them nham hoac khong can giu lai lich su serial nay nua).
caLap.delete("/blacklist/:id", requireRole("Giam sat", "QC", "Admin"), async (c) => {
  const id = Number(c.req.param("id"));
  await c.env.DB.prepare("DELETE FROM blacklist_serial WHERE id = ?").bind(id).run();
  // Full recompute - khong incremental duoc voi serial blacklist da chuan hoa, xem POST /blacklist tren.
  c.executionCtx.waitUntil(refreshCaLapPrecompute(c.env.DB));
  // Bump domain "blacklist" (xem lib/dataVersions.ts).
  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["blacklist"]));
  return c.json({ ok: true });
});

// ---------- Import hang loat blacklist serial (tai dung component ImportUploader dung chung) ----------

const BLACKLIST_TEMPLATE_CSV = "seri_san_pham\nSN00012345\n";

// GET /api/ca-lap/blacklist/template
caLap.get("/blacklist/template", (c) => csvTemplateResponse(c, BLACKLIST_TEMPLATE_CSV, "mau_import_blacklist_serial.csv"));

interface BlacklistImportRow {
  seri_san_pham?: string | number;
}

async function processBlacklistRows(db: D1Database, rows: BlacklistImportRow[], nguoiThem: string, commit: boolean) {
  const summary = { thanhCong: 0, boQua: 0, errors: [] as string[] };
  const serials: string[] = [];

  // Chuan hoa + loc trung ngay trong file (Map giu dong CUOI cung neu 1 serial xuat hien nhieu lan,
  // khop hanh vi "ghi de" cua ON CONFLICT DO UPDATE khi commit that).
  const bySeri = new Map<string, number>(); // seri chuan hoa -> so thu tu dong (1-based) de bao loi ro rang
  rows.forEach((row, i) => {
    const seri = String(row.seri_san_pham ?? "").trim().toUpperCase();
    if (!seri) {
      summary.boQua++;
      summary.errors.push(`Dong ${i + 1}: bo trong, da bo qua`);
      return;
    }
    bySeri.set(seri, i + 1);
  });

  summary.thanhCong = bySeri.size;
  serials.push(...bySeri.keys());

  if (commit && bySeri.size > 0) {
    const addedAt = nowVN();
    const statements = serials.map((seri) =>
      db
        .prepare(`INSERT INTO blacklist_serial (seri_san_pham, nguoi_them, ngay_them) VALUES (?, ?, ?)
                  ON CONFLICT(seri_san_pham) DO UPDATE SET bat_tat = 1`)
        .bind(seri, nguoiThem, addedAt),
    );
    await runBatched(db, statements);
  }

  return { summary, serials };
}

// POST /api/ca-lap/blacklist/preview
caLap.post("/blacklist/preview", requireRole("Giam sat", "QC", "Admin"), async (c) => {
  const body = await c.req.json<{ rows: BlacklistImportRow[] }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  const user = c.get("user");
  const { summary } = await processBlacklistRows(c.env.DB, body.rows, user.email, false);
  return c.json(summary);
});

// POST /api/ca-lap/blacklist/commit
caLap.post("/blacklist/commit", requireRole("Giam sat", "QC", "Admin"), async (c) => {
  const body = await c.req.json<{ rows: BlacklistImportRow[] }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  const user = c.get("user");
  const { summary } = await processBlacklistRows(c.env.DB, body.rows, user.email, true);
  // Full recompute - khong incremental duoc voi serial blacklist da chuan hoa, xem POST /blacklist tren.
  if (summary.thanhCong > 0) {
    c.executionCtx.waitUntil(refreshCaLapPrecompute(c.env.DB));
    // Bump domain "blacklist" (xem lib/dataVersions.ts).
    c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["blacklist"]));
  }
  return c.json(summary);
});

export default caLap;
