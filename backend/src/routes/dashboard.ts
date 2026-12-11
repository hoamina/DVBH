import { Hono } from "hono";
import { phamViLichSuCoKhuVucGoc } from "../lib/nhomTramPh";
import { layBangTenKtv, gopDongTheoKtv, tenKtvChuan } from "../lib/ktvTen";
import { ktvHienThiSql } from "../lib/ktvHienThi";
import type { Context } from "hono";
import type { Env } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";
import { scopeByKhuVuc, khuVucWhereClause } from "../middleware/scopeByKhuVuc";
import { getDailyReportWithDelta, getSnapshotForUserAnToan, isDefaultReportParams } from "../lib/dailySnapshot";
import { type DashboardFilterParams, computeDashboardKpis, PIVOT_DIMS, computeDashboardPivot, computeBaoCaoNganh, BAO_CAO_NGANH_KEY } from "../lib/dashboardCompute";
import { DIM_NGANH_HANG } from "../lib/backlogAgeSnapshot";
import { getOrCompute, docCacheTinhSan, docCacheKemHan, nhanLamMoiTrongNgay, ghiCache, DASHBOARD_MONTHS_CACHE_KEY, DASHBOARD_SYNC_STATUS_CACHE_KEY, DASHBOARD_FILTERS_CACHE_KEY, DASHBOARD_FILTERS_BY_KV_CACHE_KEY, DASHBOARD_FILTERS_CAN_TINH_KEY } from "../lib/precomputedCache";
import { bocPhamVi, dbGoc, phamViTheoNuoc, type PhamViDb } from "../lib/phamVi";
import { dsQuocGiaKichHoat } from "../lib/quocGia";
import { cachedReport, buildReportKey, chayGomDoc } from "../lib/reportCache";
import { KHU_VUC_AN_KHOI_BAO_CAO } from "../lib/filterParams";
import { computeHaiLongReport, HAI_LONG_REPORT_KEY } from "../lib/haiLongReport";

const dashboard = new Hono<{ Bindings: Env }>();
dashboard.use("*", verifySessionMiddleware, loadUser);
dashboard.use("*", async (c, next) => {
  const from = c.req.query("tu_ngay"), to = c.req.query("den_ngay");
  if (from || to) {
    const valid = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
    const days = (Date.parse(to ?? "") - Date.parse(from ?? "")) / 86400000;
    if (!valid(from) || !valid(to) || days <= 0 || days > 7) return c.json({ error: "INVALID_DATE_RANGE" }, 400);
  }
  await next();
});


export interface DashboardFiltersPayload {
  khuVuc: (string | null)[];
  hang: (string | null)[];
  tinh: (string | null)[];
  doiTac: (string | null)[];
  nhomSanPham: (string | null)[];
  nhomKh: (string | null)[];
  nganh: (string | null)[];
  kyThuatVien: (string | null)[];
  // Tinh -> danh sach quan/huyen cua tinh do (dung cho filter cascade tinh->huyen o Bao cao khao
  // sat theo khu vuc) - khac 7 distinct-list phia tren (deu la 1 cot don), day la nhom theo 2 cot.
  tinhHuyen: Record<string, string[]>;
}

// TOI UU 2026-10-28 (web cham - d1 insights: "SELECT DISTINCT nganh ... khu_vuc IN (?, ?)" 4,9s/lan, 141k dong): truoc day
// MOI to hop khu_vuc_phu_trach (moi Giam sat) co 1 dong cache rieng, bi xoa sau MOI lan import -> nguoi dau tien cua tung
// pham vi kich hoat 9 cau SELECT DISTINCT quet toan bang (~5s) -> trang treo. Gio tinh 1 LAN "gia tri theo khu_vuc" cho ca he
// thong (9 cau GROUP BY khu_vuc, col - cung so lan quet nhu ban cu, chay ngay sau import o importRoute.ts), roi ghep danh
// sach toan he thong / theo pham vi TRONG BO NHO tu do - khong quet D1 lan nao nua cho tung pham vi.
const FILTER_COLS = ["khu_vuc", "hang", "tinh", "doi_tac", "nhom_san_pham", "nhom_kh", "nganh", "ky_thuat_vien"] as const;
type FilterCol = (typeof FILTER_COLS)[number];
const KV_NULL = ""; // khoa cho dong khu_vuc NULL

export interface DashboardFiltersByKhuVuc {
  cols: Record<FilterCol, Record<string, string[]>>;
  tinhHuyen: Record<string, [string, string][]>;
}

export async function computeDashboardFiltersByKhuVuc(db: D1Database): Promise<DashboardFiltersByKhuVuc> {
  // ky_thuat_vien (v1.736): danh sach KTV = ten hien thi "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts) - khop bo loc server.
  // Loi 2026-12-07 (v1.740): Giam sat mo Tong quat / Quan ly ton bi INTERNAL_ERROR / 0 du lieu - v1.736 doi khoa cache sang "-v2"
  // (cache trong) + 9 cau quet ca bang chay SONG SONG (Promise.all) kem bieu thuc KTV cap 2 tinh tung dong -> D1 qua tai / qua gio,
  // compute nem loi nen khong bao gio ghi duoc cache, moi luot Giam sat lai quet lai. Sua: chay TUAN TU (nhu chot ton) + KTV gom
  // cap tho (khu_vuc, ky_thuat_vien, ktv_trien_khai) truoc roi moi tinh ten hien thi tren tap da gom (it dong hon nhieu).
  const byKv = (cot: string) => {
    const sql =
      cot === "ky_thuat_vien"
        ? `SELECT kv, v FROM (SELECT t.kv AS kv, ${ktvHienThiSql("t.")} AS v FROM (SELECT COALESCE(khu_vuc, '') AS kv, ky_thuat_vien, ktv_trien_khai
             FROM case_hieu_luc WHERE ky_thuat_vien IS NOT NULL OR ktv_trien_khai IS NOT NULL GROUP BY 1, 2, 3) t) WHERE v IS NOT NULL GROUP BY kv, v`
        : `SELECT COALESCE(khu_vuc, '') AS kv, ${cot} AS v FROM case_hieu_luc WHERE ${cot} IS NOT NULL GROUP BY khu_vuc, 2`;
    return db.prepare(sql).all<{ kv: string; v: string }>();
  };
  const results: D1Result<unknown>[] = [];
  for (const col of FILTER_COLS) results.push(await byKv(col));
  results.push(
    await db
      .prepare(`SELECT COALESCE(khu_vuc, '') AS kv, tinh, quan_huyen FROM case_hieu_luc WHERE tinh IS NOT NULL AND quan_huyen IS NOT NULL GROUP BY khu_vuc, tinh, quan_huyen`)
      .all<{ kv: string; tinh: string; quan_huyen: string }>(),
  );
  const cols = {} as DashboardFiltersByKhuVuc["cols"];
  FILTER_COLS.forEach((col, i) => {
    const m: Record<string, string[]> = {};
    for (const r of (results[i] as D1Result<{ kv: string; v: string }>).results) (m[r.kv] ??= []).push(r.v);
    cols[col] = m;
  });
  const tinhHuyen: Record<string, [string, string][]> = {};
  for (const r of (results[FILTER_COLS.length] as D1Result<{ kv: string; tinh: string; quan_huyen: string }>).results) {
    (tinhHuyen[r.kv] ??= []).push([r.tinh, r.quan_huyen]);
  }
  return { cols, tinhHuyen };
}

/** Ghep danh sach dropdown tu bang theo khu_vuc - scope null = toan he thong (gom ca dong khu_vuc NULL), mang = chi cac khu
 * vuc do (giong ban cu "khu_vuc IN (...)" - khu_vuc NULL khong thuoc pham vi nao). Sap xep giong ORDER BY (so sanh chuoi). */
export function deriveDashboardFilters(idx: DashboardFiltersByKhuVuc, scope: string[] | null): DashboardFiltersPayload {
  const kvs = (m: Record<string, unknown>) => (scope === null ? Object.keys(m) : scope.filter((k) => k in m));
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const uniq = (col: FilterCol) => {
    const m = idx.cols[col] ?? {};
    const set = new Set<string>();
    for (const k of kvs(m)) for (const v of m[k]) set.add(v);
    return [...set].sort(cmp);
  };
  const pairs = new Map<string, Set<string>>();
  for (const k of kvs(idx.tinhHuyen)) for (const [t, h] of idx.tinhHuyen[k]) (pairs.get(t) ?? pairs.set(t, new Set()).get(t)!).add(h);
  const tinhHuyen: Record<string, string[]> = {};
  for (const t of [...pairs.keys()].sort(cmp)) tinhHuyen[t] = [...pairs.get(t)!].sort(cmp);
  return {
    khuVuc: uniq("khu_vuc"),
    hang: uniq("hang"),
    tinh: uniq("tinh"),
    doiTac: uniq("doi_tac"),
    nhomSanPham: uniq("nhom_san_pham"),
    nhomKh: uniq("nhom_kh"),
    nganh: uniq("nganh"),
    kyThuatVien: uniq("ky_thuat_vien"),
    tinhHuyen,
  };
}

/*
 * Tinh lai bang bo loc cho GOC + MOI ban sao pham vi bang 1 LUOT quet (v1.750, 2026-12-07). 9 cau van chay TUAN TU tren bang goc
 * nhung GROUP BY them (quoc_gia, co NSKX) -> tu ket qua ghep trong bo nho ra bang theo khu_vuc cua tung pham vi (nskx, khong_nskx,
 * vn, vn_nskx, ..., ph, id...) dung dieu kien view case_hieu_luc_<hau to> (lib/phamVi.ts dieuKienPhamVi). Truoc day moi pham vi
 * phai tu quet 9 cau khi nguoi dung mo man (luot gianh quyen) -> 9 x so pham vi luot quet. Chi goi tu cron (lamMoiBoLocNeuCan).
 * Tra ve so pham vi da ghi (ke ca goc).
 */
export async function tinhLaiBoLocMoiPhamVi(db: D1Database): Promise<number> {
  const goc = dbGoc(db);
  const NHOM = "quoc_gia AS qg, (COALESCE(doi_tac, '') IN ('NSKX', '[NSKX]')) AS nskx, COALESCE(khu_vuc, '') AS kv";
  type Dong = { qg: string | null; nskx: number; kv: string; v: string };
  const dsCot: Dong[][] = [];
  for (const cot of FILTER_COLS) {
    const sql =
      cot === "ky_thuat_vien"
        ? `SELECT qg, nskx, kv, v FROM (SELECT t.qg AS qg, t.nskx AS nskx, t.kv AS kv, ${ktvHienThiSql("t.")} AS v FROM (SELECT ${NHOM},
             ky_thuat_vien, ktv_trien_khai FROM case_hieu_luc WHERE ky_thuat_vien IS NOT NULL OR ktv_trien_khai IS NOT NULL
             GROUP BY 1, 2, 3, 4, 5) t) WHERE v IS NOT NULL GROUP BY 1, 2, 3, 4`
        : `SELECT ${NHOM}, ${cot} AS v FROM case_hieu_luc WHERE ${cot} IS NOT NULL GROUP BY 1, 2, 3, 4`;
    dsCot.push((await goc.prepare(sql).all<Dong>()).results);
    // v1.762: nghi 3 s giua cac cau quet ca bang - D1 gioi han tai nguyen moi khung 10 giay; 10 cau lien nhau (17:00 08/12) lam
    // "D1 DB is overloaded" cho ca cron lan nguoi dung. Cron duoc chay toi 15 phut nen du cho.
    await new Promise((r) => setTimeout(r, 3000));
  }
  const dsTinhHuyen = (
    await goc
      .prepare(`SELECT ${NHOM}, tinh, quan_huyen FROM case_hieu_luc WHERE tinh IS NOT NULL AND quan_huyen IS NOT NULL GROUP BY 1, 2, 3, 4, 5`)
      .all<{ qg: string | null; nskx: number; kv: string; tinh: string; quan_huyen: string }>()
  ).results;

  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const dsPhamVi: (PhamViDb | null)[] = [null, ...phamViTheoNuoc(await dsQuocGiaKichHoat(goc))];
  for (const s of dsPhamVi) {
    const khop = (r: { qg: string | null; nskx: number }) =>
      s === null || ((s.qg === null || r.qg === s.qg) && (s.pv === "tat_ca" || (s.pv === "nskx") === (r.nskx === 1)));
    const cols = {} as DashboardFiltersByKhuVuc["cols"];
    FILTER_COLS.forEach((col, i) => {
      const m = new Map<string, Set<string>>();
      for (const r of dsCot[i]) if (khop(r)) (m.get(r.kv) ?? m.set(r.kv, new Set()).get(r.kv)!).add(r.v);
      cols[col] = Object.fromEntries([...m].map(([k, set]) => [k, [...set].sort(cmp)]));
    });
    const th = new Map<string, Map<string, [string, string]>>();
    for (const r of dsTinhHuyen) {
      if (!khop(r)) continue;
      (th.get(r.kv) ?? th.set(r.kv, new Map()).get(r.kv)!).set(`${r.tinh}\u0000${r.quan_huyen}`, [r.tinh, r.quan_huyen]);
    }
    const tinhHuyen = Object.fromEntries([...th].map(([k, m]) => [k, [...m.values()]]));
    const idx: DashboardFiltersByKhuVuc = { cols, tinhHuyen };
    const d = s === null ? goc : bocPhamVi(goc, s);
    await ghiCache(d, DASHBOARD_FILTERS_BY_KV_CACHE_KEY, idx);
    await ghiCache(d, DASHBOARD_FILTERS_CACHE_KEY, deriveDashboardFilters(idx, null));
  }
  return dsPhamVi.length;
}

/** Cron moi gio 8h-18h VN (index.ts DAILY_SNAPSHOT_CRON): co dau "can tinh lai" (import vua ghi ca) HOAC bang goc chua co ban hop le
 * -> tinh lai bo loc moi pham vi (1 luot quet). Khong co gi doi -> 1 cau doc theo khoa chinh roi thoi. */
export async function lamMoiBoLocNeuCan(db: D1Database): Promise<"bo-qua" | number> {
  const goc = dbGoc(db);
  const r = await goc
    .prepare(
      `SELECT (SELECT updated_at FROM precomputed_cache WHERE key = ?1) AS dau,
              (SELECT 1 FROM precomputed_cache WHERE key = ?2 AND payload <> 'null' AND updated_at > datetime('now', '-40 years')) AS co`,
    )
    .bind(DASHBOARD_FILTERS_CAN_TINH_KEY, DASHBOARD_FILTERS_BY_KV_CACHE_KEY)
    .first<{ dau: string | null; co: number | null }>();
  if (!r?.dau && r?.co === 1) return "bo-qua";
  const n = await tinhLaiBoLocMoiPhamVi(goc);
  // Chi xoa dau da doc luc dau - import ghi dau MOI trong luc dang tinh thi giu lai cho lan cron sau.
  if (r?.dau) await goc.prepare("DELETE FROM precomputed_cache WHERE key = ? AND updated_at <= ?").bind(DASHBOARD_FILTERS_CAN_TINH_KEY, r.dau).run();
  return n;
}

export async function computeDashboardFilters(
  db: D1Database,
  scope: string[] | null,
  nen?: (p: Promise<unknown>) => void,
): Promise<DashboardFiltersPayload> {
  // v1.753: chi doc ban cron da tinh san (lib/precomputedCache.ts docCacheTinhSan) - khong tu quet trong request.
  void nen;
  const idx = await docCacheTinhSan(db, DASHBOARD_FILTERS_BY_KV_CACHE_KEY, { cols: {}, tinhHuyen: {} } as unknown as DashboardFiltersByKhuVuc);
  return deriveDashboardFilters(idx, scope);
}

// GET /api/dashboard/filters - danh sach gia tri duy nhat cua tung dim (cho dropdown loc), theo pham
// vi user - dung chung cho moi bo loc REPORT_DIMS (BacklogModule bao cao ton can giai trinh, v.v.)
// Doc qua precomputed_cache (xem lib/precomputedCache.ts) - gia tri chi thay doi khi import ghi
// case_dvbh nen khong can tinh lai moi request; key tach theo pham vi khu_vuc cua user (Giam sat
// bi gioi han co key rieng, xem scopedFiltersCacheKey) de khong lo du lieu giua cac pham vi khac nhau.
dashboard.get("/filters", async (c) => {
  const scope = scopeByKhuVuc(c);
  // v1.742: phep tinh lai cache chay qua waitUntil - nguoi dung dong trang giua chung van ghi xong (lib/precomputedCache.ts).
  const nen = (p: Promise<unknown>) => c.executionCtx.waitUntil(p);
  // Toan he thong: 1 dong cache san. Theo pham vi: ghep trong bo nho tu bang theo khu_vuc (khong quet D1, khong cache rieng).
  let payload =
    scope === null
      ? ((await docCacheTinhSan<DashboardFiltersPayload | null>(c.env.DB, DASHBOARD_FILTERS_CACHE_KEY, null)) ?? (await computeDashboardFilters(c.env.DB, null, nen)))
      : await computeDashboardFilters(c.env.DB, scope, nen);
  // Dropdown KTV: 1 dong / ma, ten moi nhat (lib/ktvTen.ts) - loc theo KTV khop moi ten cua cung ma (ktvLocClause).
  const bang = await layBangTenKtv(c.env.DB);
  const kyThuatVien = [...new Set(payload.kyThuatVien.map((v) => tenKtvChuan(bang, v)))].sort((a, b) => ((a ?? "") < (b ?? "") ? -1 : (a ?? "") > (b ?? "") ? 1 : 0));
  payload = { ...payload, kyThuatVien };
  // CHOT 2026-08-01: dropdown loc khu_vuc dung CHUNG cho MOI module (Tong quat/Doanh thu/Quan ly
  // ton/Ca lap/Nap gas/Khao sat/Tranh chap/Thieu linh kien) khong duoc hien 2 khu_vuc "an khoi bao
  // cao" - CHI "Danh sach tong" (route /cases/tong-hop, khong ap dung khuVucReportExclusionClause)
  // moi can thay day du, nen truyen "?full_khu_vuc=true" de bo qua loc nay.
  if (c.req.query("full_khu_vuc") === "true") return c.json(payload);
  return c.json({ ...payload, khuVuc: payload.khuVuc.filter((kv) => kv === null || !(KHU_VUC_AN_KHOI_BAO_CAO as string[]).includes(kv)) });
});

export interface SyncStatusPayload {
  lastSynced: string | null;
}

// Quet MAX(thoi_gian_tai_du_lieu_crm) tren toan bo case_dvbh (khong index tren cot nay) - ton kem.
// CHOT 2026-08-20 (rao soat lag, buoc 2): sau import that su, importRoute.ts KHONG con goi ham nay
// nua - ghi thang thoi diem import (nowVN()) vao cache thay vi quet lai MAX (xem recomputeDashboardCaches).
// Ham nay gio CHI con la duong fallback compute-on-miss cua getOrCompute() ben duoi (GET /sync-status),
// tuc CHI chay 1 lan duy nhat trong doi cache - ngay dau tien co ai doc route nay TRUOC KHI tung co
// import nao chay qua code moi (vd ngay sau khi deploy tinh nang nay, cache con trong) - khong dang ke.
export async function computeSyncStatus(db: D1Database): Promise<SyncStatusPayload> {
  const row = await db.prepare(
    "SELECT MAX(thoi_gian_tai_du_lieu_crm) as last_synced FROM case_dvbh",
  ).first<{ last_synced: string | null }>();
  return { lastSynced: row?.last_synced ?? null };
}

// GET /api/dashboard/sync-status - thoi gian tiep nhan cua ca gan nhat da import, dung lam moc
// "he thong da dong bo den thoi diem nao" - khong loc theo khu_vuc, phan anh trang thai tong the.
// CHOT 2026-08-20 (rao soat lag): TopBar poll route nay 5 phut/lan cho MOI phien dang nhap - D1
// Insights do duoc ~93.564 rows/lan x ~319 lan/ngay = ~29,8 trieu rows/ngay chi de lay 1 moc thoi
// gian. Doc qua precomputed_cache (compute-on-miss + recompute sau import, giong /dashboard/filters)
// thay vi quet song moi lan - gia tri tra ve giong het (van la MAX that, chi tre toi da den lan import
// ke tiep thay vi tuc thi, chap nhan duoc vi ban chat gia tri nay von da la "trang thai dong bo gan
// nhat", khong phai du lieu can chinh xac tuyet doi realtime).
dashboard.get("/sync-status", async (c) => {
  const payload = await getOrCompute(c.env.DB, DASHBOARD_SYNC_STATUS_CACHE_KEY, () => computeSyncStatus(c.env.DB));
  return c.json(payload);
});

export interface DashboardMonthsPayload {
  months: string[];
}

// Quet toan bo ca da dong de liet ke cac thang co du lieu (ton kem - xem KE_HOACH_TOI_UU_D1.md
// Giai doan 2). Tach rieng de dung chung cho compute-on-miss va recompute sau import.
export async function computeDashboardMonths(db: D1Database): Promise<DashboardMonthsPayload> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT strftime('%Y-%m', thoi_gian_hoan_thanh) as thang FROM case_hieu_luc
       WHERE thoi_gian_hoan_thanh IS NOT NULL ORDER BY thang DESC`,
    )
    .all<{ thang: string }>();
  return { months: results.map((r) => r.thang) };
}

/** Bo sung thang moi TANG DAN: chi doc ca dong tu dau thang moi nhat da co (index idx_case_hoan_thanh_not_null) - vai nghin dong,
 * khong quet lai toan bo lich su. Danh sach cu rong -> quet day du 1 lan. */
async function lamMoiThangTangDan(db: D1Database, cu: string[]): Promise<DashboardMonthsPayload> {
  if (cu.length === 0) return computeDashboardMonths(db);
  const { results } = await db
    .prepare(
      `SELECT DISTINCT strftime('%Y-%m', thoi_gian_hoan_thanh) as thang FROM case_hieu_luc
       WHERE thoi_gian_hoan_thanh IS NOT NULL AND thoi_gian_hoan_thanh >= ?`,
    )
    .bind(`${cu[0]}-01`)
    .all<{ thang: string }>();
  const ds = new Set([...cu, ...results.map((r) => r.thang).filter(Boolean)]);
  return { months: [...ds].sort().reverse() };
}

// GET /api/dashboard/months - danh sach thang xu ly (theo thoi_gian_hoan_thanh) de loc bao cao.
// Doc qua precomputed_cache (tinh lai sau import). 2026-12-01: tac vu nen sau import khong con ghi xong tu 03/11 -> ban theo
// nuoc ket (PH = [] tu 10/11, o thang chi co "thang hien tai"). Luoi an toan: ban luu cu hon hom nay (gio VN) -> TRA NGAY ban cu,
// 1 request duy nhat / ngay / pham vi (nhanLamMoiTrongNgay chiem quyen bang UPDATE co dieu kien) bo sung thang moi O NEN, doc tang
// dan. KHONG tinh lai dong bo trong request (v1.683 lam vay cho ca /filters -> moi lan tai trang quet 9 luot -> D1 overload, rollback).
dashboard.get("/months", async (c) => {
  const db = c.env.DB;
  const row = await docCacheKemHan<DashboardMonthsPayload>(db, DASHBOARD_MONTHS_CACHE_KEY);
  if (!row) return c.json(await getOrCompute(db, DASHBOARD_MONTHS_CACHE_KEY, () => computeDashboardMonths(db)));
  if (!row.conHan && (await nhanLamMoiTrongNgay(db, DASHBOARD_MONTHS_CACHE_KEY))) {
    c.executionCtx.waitUntil(
      lamMoiThangTangDan(db, row.payload.months)
        .then((v) => ghiCache(db, DASHBOARD_MONTHS_CACHE_KEY, v))
        .catch((e) => console.error("[dashboard/months] lam moi that bai:", e)),
    );
  }
  return c.json(row.payload);
});

// GET /api/dashboard/daily-report - bao cao "dong bang" 08:00 sang VN + delta trong ngay (xem
// lib/dailySnapshot.ts) theo vai tro (Giam sat: loc theo khu vuc phu trach; vai tro khac: so tong
// toan he thong). Doc snapshot da tinh san (cron 08:00 hoac nut "Lam moi bao cao" trong Import data -
// xem POST /api/import/refresh-reports goi generateDailySnapshot()), tu-heal neu chua co.
dashboard.get("/daily-report", async (c) => {
  const report = await getDailyReportWithDelta(c.env.DB, c.get("user"));
  return c.json(report);
});

// GET /api/dashboard/kpis - CHOT 2026-08-01: voi bo loc MAC DINH (khong khu_vuc/hang, thang hien
// tai) doc thang tu "Bao cao ngay 08:00" (dong bang, xem lib/dailySnapshot.ts) thay vi tinh song -
// khop yeu cau "1 lan load DB lam bao cao cho tat ca, dung yen ca ngay tru khi lam moi thu cong".
// Bo loc KHAC mac dinh (nguoi dung tu chon khu_vuc/hang/thang) van tinh song qua reportCache nhu
// truoc (khong the dong bang truoc MOI to hop filter co the co).
// Tach than route thanh ham (2026-11-07) de endpoint gop /man-tong-quat dung chung. "laySnap" = doc so chot 08:00 (endpoint gop
// truyen ham da nho ket qua -> 1 request chi doc so chot 1 lan cho ca kpis + 2 pivot).
type LaySnap = () => ReturnType<typeof getSnapshotForUserAnToan>;
function taoLaySnap(c: Context<{ Bindings: Env }>): LaySnap {
  let p: ReturnType<typeof getSnapshotForUserAnToan> | undefined;
  return () => (p ??= getSnapshotForUserAnToan(c.env.DB, c.get("user"), (x) => c.executionCtx.waitUntil(x)));
}

async function docKpis(c: Context<{ Bindings: Env }>, laySnap: LaySnap) {
  const scope = scopeByKhuVuc(c);
  const params: DashboardFilterParams = {
    khu_vuc: c.req.query("khu_vuc"),
    hang: c.req.query("hang"),
    thang: c.req.query("thang"),
    nhom_san_pham: c.req.query("nhom_san_pham"),
    nganh: c.req.query("nganh"),
    tu_ngay: c.req.query("tu_ngay"),
    den_ngay: c.req.query("den_ngay"),
  };
  if (isDefaultReportParams(params)) {
    const snap = await laySnap();
    // So chot tu 08/11/2026 khong con kpis (lib/chotTon.ts) -> tinh qua cachedReport ben duoi.
    // "tySlaMoi" (SLA moi, 2026-11-20): so chot cu thieu cot nay -> tinh lai.
    if (snap?.payload.kpis && "tySlaMoi" in snap.payload.kpis) return snap.payload.kpis;
  }
  const key = buildReportKey("dashboard/kpis-v2", params, scope);
  return cachedReport(c.env.DB, key, ["cases", "vi_pham", "giai_trinh"], () => computeDashboardKpis(c.env.DB, params, scope));
}

dashboard.get("/kpis", async (c) => c.json(await docKpis(c, taoLaySnap(c))));

// GET /api/dashboard/bao-cao-nganh?tu=YYYY-MM-DD&den=YYYY-MM-DD (den KHONG tinh; ten "tu/den" vi middleware tren chan tu_ngay/den_ngay > 7 ngay) - "Báo cáo đúng hạn theo ngành" (2026-11-20).
// (1) ca dong trong ky gop theo (Ngành, Hãng, Khu vực, nhom KRF) - cachedReport, 1 lan doc / ky / pham vi; (2) ton 08:00 tung ngay theo
// (Ngành, Hãng, Khu vực) tu so chot backlog_age_daily dim "nganh_hang" (doc song) -> "tồn bình quân", loc theo khu vuc phu trach (Giam
// sat) + bo khu vuc an khoi bao cao NGAY O DAY. Bo loc Ngành / Hãng / Khu vực lam o trinh duyet.
dashboard.get("/bao-cao-nganh", async (c) => {
  const tu = c.req.query("tu") ?? "";
  const den = c.req.query("den") ?? "";
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(tu) || !re.test(den) || tu >= den || Date.parse(den) - Date.parse(tu) > 31 * 86400000) return c.json({ error: "INVALID_RANGE" }, 400);
  const scope = scopeByKhuVuc(c);
  const key = buildReportKey(BAO_CAO_NGANH_KEY, { tu_ngay: tu, den_ngay: den }, scope);
  const dong = await cachedReport(c.env.DB, key, ["cases"], () => computeBaoCaoNganh(c.env.DB, tu, den, scope));
  const [a, b] = await c.env.DB.batch([
      c.env.DB.prepare("SELECT gia_tri, SUM(so_ca) AS so_ca FROM backlog_age_daily WHERE dim = ? AND ngay >= ? AND ngay < ? GROUP BY gia_tri").bind(DIM_NGANH_HANG, tu, den),
      c.env.DB.prepare("SELECT COUNT(DISTINCT ngay) AS n FROM backlog_age_daily WHERE dim = ? AND ngay >= ? AND ngay < ?").bind(DIM_NGANH_HANG, tu, den),
  ]);
  const anKhoi = new Set<string>(KHU_VUC_AN_KHOI_BAO_CAO);
  // v1.766: ton 08:00 ngay cu truoc khi tach khu vuc PH mang ten goc "MM" (lib/nhomTramPh.ts).
  const scopeLs = await phamViLichSuCoKhuVucGoc(dbGoc(c.env.DB), scope);
  const phamVi = scopeLs ? new Set(scopeLs) : null;
  const ton = (a.results as { gia_tri: string; so_ca: number }[]).filter((t) => {
    const kv = t.gia_tri.split("\u001f")[2] ?? "";
    return !anKhoi.has(kv) && (!phamVi || phamVi.has(kv));
  });
  const soNgayTon = Number((b.results[0] as { n?: number } | undefined)?.n) || 0;
  return c.json({ ...dong, ton, so_ngay_ton: soNgayTon });
});

// GET /api/dashboard/hai-long?tu=YYYY-MM-DD&den=YYYY-MM-DD (den KHONG tinh, toi da 31 ngay) - tab "Báo cáo hài lòng" (v1.787,
// lib/haiLongReport.ts). Kem xu huong 6 thang gan nhat (tinh tu thang cua "tu" lui 5 thang). Cache theo domain cases + khao sat Odoo.
dashboard.get("/hai-long", async (c) => {
  const tu = c.req.query("tu") ?? "";
  const den = c.req.query("den") ?? "";
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(tu) || !re.test(den) || tu >= den || Date.parse(den) - Date.parse(tu) > 31 * 86400000) return c.json({ error: "INVALID_RANGE" }, 400);
  const [y, m] = tu.split("-").map(Number);
  const thang6Tu = new Date(Date.UTC(y, m - 1 - 5, 1)).toISOString().slice(0, 10);
  const scope = scopeByKhuVuc(c);
  const key = buildReportKey(HAI_LONG_REPORT_KEY, { tu_ngay: tu, den_ngay: den }, scope);
  return c.json(await cachedReport(c.env.DB, key, ["cases", "khao_sat_hai_long_odoo"], () => computeHaiLongReport(c.env.DB, tu, den, thang6Tu, scope)));
});

// GET /api/dashboard/pivot?dim=khu_vuc|tinh|doi_tac|hang|ky_thuat_vien - CHOT 2026-08-01: voi bo loc
// MAC DINH doc CA 5 dim tu "Bao cao ngay 08:00" (dailySnapshot.ts tinh san het, xem
// DailySnapshotPayload.pivotByDim) - cung ly do voi /kpis o tren. Bo loc khac mac dinh van qua
// reportCache song nhu truoc.
// null = dim khong hop le (route tra 400).
async function docPivot(c: Context<{ Bindings: Env }>, dimKey: string, dgLoc: string | undefined, laySnap: LaySnap) {
  const kq = await docPivotTho(c, dimKey, dgLoc, laySnap);
  if (!kq || dimKey !== "ky_thuat_vien") return kq;
  // Gom theo MA KTV, hien ten moi nhat (lib/ktvTen.ts, 2026-11-17) - ap luc doc nen so chot 08:00 cu cung gop dung.
  const bang = await layBangTenKtv(c.env.DB);
  const rows = gopDongTheoKtv(kq.rows as Record<string, unknown>[], bang, c.req.query("theo_tram") ? ["nhom", "tram"] : ["nhom"]);
  rows.sort((a, b) => (Number(b.total) || 0) - (Number(a.total) || 0));
  return { rows };
}

async function docPivotTho(c: Context<{ Bindings: Env }>, dimKey: string, dgLoc: string | undefined, laySnap: LaySnap) {
  if (!PIVOT_DIMS[dimKey]) return null;
  const scope = scopeByKhuVuc(c);
  const params = {
    dimKey,
    theo_tram: c.req.query("theo_tram"),
    khu_vuc: c.req.query("khu_vuc"),
    hang: c.req.query("hang"),
    thang: c.req.query("thang"),
    nhom_san_pham: c.req.query("nhom_san_pham"),
    nganh: c.req.query("nganh"),
    tu_ngay: c.req.query("tu_ngay"),
    den_ngay: c.req.query("den_ngay"),
    // Loc phu "Tinh" (chon nhieu) cua bang pivot khi nhom theo KTV (2026-10-23) - JSON gia tri tho theo che do Dia gioi
    // cu/moi (frontend lib/diaGioi.ts buildDgLoc), ap qua filterParams.ts diaGioiLoc. Co loc -> tinh song (cache theo key).
    dg_loc: dgLoc || undefined,
  };
  if (isDefaultReportParams(params) && !params.dg_loc && !params.theo_tram) {
    const snap = await laySnap();
    const pivotByDim = snap?.payload.pivotByDim;
    if (pivotByDim?.[dimKey]?.every((r) => "sla_168h_moi" in r) && dimKey !== "ky_thuat_vien") return { rows: pivotByDim[dimKey] ?? [] };
  }
  // "v2" (2026-10-22): dim KTV doi sang KTV trien khai - bo envelope cache cu nhom theo tram. "v4" (2026-11-20): them cot SLA moi.
  // "v5" (v1.736): dim KTV = "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts); so chot 08:00 cu khong dung cho dim KTV nua.
  // "v6" (v1.767): them cot SLA <=168h (7x24h) ca SLA cu + moi; so chot thieu cot sla_168h_moi -> tinh lai.
  const key = buildReportKey("dashboard/pivot-v6", params, scope);
  return cachedReport(c.env.DB, key, ["cases"], () => computeDashboardPivot(c.env.DB, params, scope));
}

dashboard.get("/pivot", async (c) => {
  const data = await docPivot(c, c.req.query("dim") ?? "khu_vuc", c.req.query("dg_loc"), taoLaySnap(c));
  if (data === null) return c.json({ error: "INVALID_DIM" }, 400);
  return c.json(data);
});

// GET /api/dashboard/man-tong-quat?khu_vuc=&hang=&thang=&nhom_san_pham=&dim= (2026-11-07) - man "Tong quat" KEO 1 LAN: gop 4 request
// truoc day goi rieng (daily-report, kpis, pivot theo dim dang chon, pivot KTV) -> 1 lan xac thuc/doc user, so chot 08:00 doc 1 lan
// dung chung, moi lan doc cache gom 1 db.batch (chayGomDoc). Noi dung tung phan GIONG HET route le (cung ham, cung khoa cache). Pivot co
// loc phu Tinh (dg_loc) van goi rieng /pivot (bo loc tuong tac).
dashboard.get("/man-tong-quat", async (c) =>
  chayGomDoc(async () => {
    const laySnap = taoLaySnap(c);
    const dimKey = c.req.query("dim") ?? "khu_vuc";
    const [dailyReport, kpis, pivot, pivotKtv] = await Promise.all([
      getDailyReportWithDelta(c.env.DB, c.get("user")),
      docKpis(c, laySnap),
      docPivot(c, dimKey, undefined, laySnap),
      dimKey === "ky_thuat_vien" ? null : docPivot(c, "ky_thuat_vien", undefined, laySnap),
    ]);
    if (pivot === null) return c.json({ error: "INVALID_DIM" }, 400);
    return c.json({ dailyReport, kpis, pivot, pivotKtv: pivotKtv ?? pivot });
  }),
);

export default dashboard;
