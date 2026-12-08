import { bocPhamVi, dbGoc, laPhamViGoc, phamViTheoNuoc } from "./phamVi";
import { dsQuocGiaKichHoat } from "./quocGia";
/**
 * Cache JSON tinh san cho cac endpoint doc NHIEU nhung du lieu nguon CHI doi khi import ghi
 * case_dvbh (xem KE_HOACH_TOI_UU_D1.md Giai doan 2 - R2: /dashboard/filters, /dashboard/months).
 * Khac voi contentHash.ts (chi luu HASH ngan de client tu quyet dinh co tai lai hay khong),
 * bang precomputed_cache nay luu THANG ket qua JSON da tinh san - server doc thi chi 1 SELECT
 * theo PRIMARY KEY (key) thay vi quet lai bang case_dvbh moi request.
 *
 * Co che: "compute-on-miss" - lan doc dau tien (hoac sau khi bi xoa/chua tung tinh) se chay
 * callback tinh du lieu that su roi luu lai; cac lan doc sau chi doc dong nho co san. Khi co
 * su kien lam du lieu nguon doi that (import GHI_MOI/GHI_DE > 0), goi recompute() de tinh lai
 * VA ghi de ngay (khong doi request tiep theo den moi tinh), giu cache luon "nong" san.
 */

// Key cho GET /api/dashboard/filters (pham vi khong gioi han - Admin/Viewer/TBP DVBH/TBP CSKH,
// xem scopeByKhuVuc()) va GET /api/dashboard/months - dung chung giua routes/dashboard.ts (doc)
// va routes/importRoute.ts (recompute sau import, xem ham recomputeDashboardCaches ben duoi).
export const DASHBOARD_FILTERS_CACHE_KEY = "dashboard-filters";
// Bang "gia tri dropdown theo khu_vuc" (2026-10-28) - nguon cua ca DASHBOARD_FILTERS_CACHE_KEY lan danh sach theo pham vi
// (routes/dashboard.ts deriveDashboardFilters). Ten khong bat dau "dashboard-filters:" -> khong bi invalidateScopedDashboardFilters xoa.
// "-v2" (v1.736): ky_thuat_vien = ten ghep "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts).
export const DASHBOARD_FILTERS_BY_KV_CACHE_KEY = "dashboard-filters-by-kv-v2";
// Dau "import vua ghi ca -> bo loc can tinh lai" (v1.750): import CHI ghi dau nay (1 dong), cron moi gio 8h-18h VN thay dau thi tinh
// lai bang bo loc cho goc + moi ban sao pham vi (routes/dashboard.ts lamMoiBoLocNeuCan). Truoc day tinh ngay trong waitUntil sau import
// -> 9 cau quet vuot 30 s cua waitUntil, bi cat ngang khong bao loi -> tu 03/11 khong lan nao ghi xong.
export const DASHBOARD_FILTERS_CAN_TINH_KEY = "dashboard-filters-can-tinh-lai";
export const DASHBOARD_MONTHS_CACHE_KEY = "dashboard-months";
// Key cho GET /api/dashboard/sync-status (TopBar poll 5 phut/lan, moi phien dang nhap) - xem
// routes/dashboard.ts computeSyncStatus() + routes/importRoute.ts recomputeDashboardCaches().
export const DASHBOARD_SYNC_STATUS_CACHE_KEY = "dashboard-sync-status";

// Prefix rieng cho cac bien the /dashboard/filters bi gioi han theo khu_vuc_phu_trach (vd vai tro
// Giam sat) - moi Giam sat co the phu trach to hop khu_vuc khac nhau nen KHONG dung chung 1 dong
// voi ban khong gioi han. Dat prefix khac ("dashboard-filters:") de invalidateScopedDashboardFilters()
// (goi sau import, xem importRoute.ts) xoa dung cac dong nay ma khong dong den DASHBOARD_FILTERS_CACHE_KEY.
const DASHBOARD_FILTERS_SCOPED_PREFIX = "dashboard-filters:";

/** Key cache cho /dashboard/filters theo pham vi khu_vuc cua user hien tai - null = khong gioi han (dung DASHBOARD_FILTERS_CACHE_KEY dung chung), mang = gioi han (1 dong rieng theo to hop khu_vuc, sap xep de cung 1 to hop luon ra cung 1 key). */
export function scopedFiltersCacheKey(scope: string[] | null): string {
  if (scope === null) return DASHBOARD_FILTERS_CACHE_KEY;
  return `${DASHBOARD_FILTERS_SCOPED_PREFIX}${[...scope].sort().join(",")}`;
}

async function readCache<T>(db: D1Database, key: string): Promise<T | null> {
  const row = await db.prepare("SELECT payload FROM precomputed_cache WHERE key = ?").bind(key).first<{ payload: string }>();
  if (!row) return null;
  return JSON.parse(row.payload) as T;
}

async function writeCache<T>(db: D1Database, key: string, value: T): Promise<void> {
  await db
    .prepare(
      `INSERT INTO precomputed_cache (key, payload, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
    )
    .bind(key, JSON.stringify(value))
    .run();
}

/** Doc cache theo key; neu chua co (lan dau, hoac vua bi xoa) thi tinh bang compute roi luu lai truoc khi tra ve. */
export async function getOrCompute<T>(db: D1Database, key: string, compute: () => Promise<T>): Promise<T> {
  const cached = await readCache<T>(db, key);
  if (cached !== null) return cached;

  const value = await compute();
  await writeCache(db, key, value);
  return value;
}

/** Doc cache kem co "con han" = cap nhat trong hom nay (gio VN; updated_at luu UTC). */
export async function docCacheKemHan<T>(db: D1Database, key: string): Promise<{ payload: T; conHan: boolean } | null> {
  const row = await db
    .prepare("SELECT payload, date(updated_at, '+7 hours') = date('now', '+7 hours') AS con_han FROM precomputed_cache WHERE key = ?")
    .bind(key)
    .first<{ payload: string; con_han: number }>();
  return row ? { payload: JSON.parse(row.payload) as T, conHan: row.con_han === 1 } : null;
}

/** Chiem quyen lam moi 1 key trong hom nay: dat updated_at = bay gio CHI KHI dong con la ngay cu. true = request nay duoc lam
 * (cac request dong thoi khac nhan false) -> toi da 1 lan / ngay / pham vi, ke ca khi lan lam moi that bai. */
export async function nhanLamMoiTrongNgay(db: D1Database, key: string): Promise<boolean> {
  const r = await db
    .prepare(
      "UPDATE precomputed_cache SET updated_at = datetime('now') WHERE key = ? AND date(updated_at, '+7 hours') <> date('now', '+7 hours')",
    )
    .bind(key)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

export const ghiCache = writeCache;

/** Tinh lai VA ghi de cache theo key, bat ke da co hay chua - dung khi biet chac du lieu nguon vua doi (sau import). */
export async function recompute<T>(db: D1Database, key: string, compute: () => Promise<T>): Promise<T> {
  const value = await compute();
  await writeCache(db, key, value);
  await xoaBanPhamVi(
    db,
    KEY_DUNG_BAN_CU.has(key) ? `UPDATE precomputed_cache SET updated_at = ${MOC_DANH_DAU_CU} WHERE key = ?` : "DELETE FROM precomputed_cache WHERE key = ?",
    key,
  );
  return value;
}

/*
 * "Dung ban cu trong luc tinh lai" (v1.741, 2026-12-07 - loi D1 01/12 535 trieu + 07/12 626 trieu dong / ngay): truoc day moi import
 * XOA ban sao theo pham vi (precomputed_cache_vn...) cua bang bo loc -> moi nguoi mo man ngay sau do cung thay cache trong va CUNG quet
 * 9 cau ca bang (200-260 lan / buoi). Nay voi cac key duoi day: import chi DANH DAU CU (updated_at lui 100 nam, payload giu nguyen);
 * luot doc dau tien GIANH QUYEN tinh lai (UPDATE co dieu kien, chi 1 luot thang), cac luot khac tra ngay ban cu. Luot gianh quyen chet
 * giua chung -> sau 3 phut luot khac gianh lai. Tinh loi -> van tra ban cu (khong bao loi cho nguoi dung).
 * updated_at: binh thuong = bay gio; "cu" = bay gio - 100 nam; "dang tinh" = luc gianh - 50 nam.
 */
const KEY_DUNG_BAN_CU = new Set<string>([DASHBOARD_FILTERS_CACHE_KEY, DASHBOARD_FILTERS_BY_KV_CACHE_KEY]);
const MOC_DANH_DAU_CU = "datetime('now', '-100 years')";

/*
 * v1.753 (loi 08/12 15:40-16:00 VN: Giam sat "INTERNAL_ERROR" / Quan ly ton = 0): request cua nguoi dung KHONG BAO GIO tu quet bang
 * bo loc nua - "luot gianh quyen" (getOrComputeDungBanCu) chay 9 cau quet ca bang ngay trong request (31 lan / 20 phut, moi cau toi 6 s)
 * -> D1 chi chay 1 cau 1 luc nen moi truy van khac xep hang qua lau bi tu choi. Bang bo loc chi do CRON tinh (routes/dashboard.ts
 * lamMoiBoLocNeuCan). Doc: ban cua pham vi dang xem -> ban GOC cung khoa -> `rong`. 2 cau doc theo khoa chinh, khong quet.
 */
export async function docCacheTinhSan<T>(db: D1Database, key: string, rong: T): Promise<T> {
  const doc = async (d: D1Database) => {
    const r = await d.prepare("SELECT payload FROM precomputed_cache WHERE key = ?").bind(key).first<{ payload: string }>();
    return r ? (JSON.parse(r.payload) as T | null) : null;
  };
  const v = await doc(db);
  if (v !== null) return v;
  if (!laPhamViGoc(db)) {
    const g = await doc(dbGoc(db));
    if (g !== null) return g;
  }
  return rong;
}

// v1.742 (do D1 sau v1.741 van 16-35 lan / gio): (1) CHUA CO dong (ban sao bi import code cu xoa) truoc day khong gianh quyen -> ai cung
// tinh; nay chen dong giu cho (payload "null", dang tinh) bang INSERT OR IGNORE - chi 1 luot thang. Luot thua khong co ban cu -> doc tam
// ban GOC cung key (precomputed_cache, import tinh lai moi lan; gom moi nuoc nen loc khu vuc van dung, chi vai giay). (2) Phep tinh chay
// qua waitUntil ("nen") -> nguoi dung dong trang giua chung van tinh xong + ghi cache (truoc bi huy -> khong ghi -> lan sau lai tinh).
export async function getOrComputeDungBanCu<T>(
  db: D1Database,
  key: string,
  compute: () => Promise<T>,
  nen?: (p: Promise<unknown>) => void,
  rong?: T,
): Promise<T> {
  const row = await db
    .prepare("SELECT payload, updated_at > datetime('now', '-40 years') AS moi FROM precomputed_cache WHERE key = ?")
    .bind(key)
    .first<{ payload: string; moi: number }>();
  const cu = row ? (JSON.parse(row.payload) as T | null) : null;
  if (row && row.moi === 1 && cu !== null) return cu;
  const gianh = row
    ? await db
        .prepare(
          "UPDATE precomputed_cache SET updated_at = datetime('now', '-50 years') WHERE key = ? AND updated_at < datetime('now', '-50 years', '-180 seconds')",
        )
        .bind(key)
        .run()
    : await db
        .prepare("INSERT OR IGNORE INTO precomputed_cache (key, payload, updated_at) VALUES (?, 'null', datetime('now', '-50 years'))")
        .bind(key)
        .run();
  if (!gianh.meta.changes) {
    if (cu !== null) return cu;
    const goc = await dbGoc(db).prepare("SELECT payload FROM precomputed_cache WHERE key = ?").bind(key).first<{ payload: string }>();
    const g = goc ? (JSON.parse(goc.payload) as T | null) : null;
    if (g !== null) return g;
    // v1.749 (do D1 14h-17h 07/12: 156-274 trieu dong / gio): ban GOC cua khoa nay chua tung duoc ghi (tac vu nen sau import khong chay
    // xong tu 03/11) -> moi luot thua deu compute() -> quet don cuc, luot gianh quyen cung tinh khong xong. Nay luot thua CHO luot dang
    // tinh (toi da 8 s, moi giay 1 cau doc theo khoa chinh), van chua co thi tra "rong" tam thoi - KHONG tu tinh.
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const moi = await db.prepare("SELECT payload FROM precomputed_cache WHERE key = ?").bind(key).first<{ payload: string }>();
      const v = moi ? (JSON.parse(moi.payload) as T | null) : null;
      if (v !== null) return v;
    }
    if (rong !== undefined) return rong;
    return compute();
  }
  const p = (async () => {
    const value = await compute();
    await writeCache(db, key, value);
    return value;
  })();
  nen?.(p.catch(() => undefined));
  try {
    return await p;
  } catch (err) {
    console.error(`[precomputedCache] tinh lai ${key} loi:`, err);
    if (cu !== null) return cu;
    throw err;
  }
}

/** Ban cache cua cac pham vi NSKX / Khong NSKX / theo quoc gia (bang precomputed_cache_<hau to>, lib/phamVi.ts) khong co
 * duong recompute rieng -> khi "Tất cả" bi tinh lai / xoa (biet chac nguon vua doi) thi xoa luon dong tuong ung, lan xem
 * sau tu tinh lai. */
async function xoaBanPhamVi(db: D1Database, sql: string, bind: string): Promise<void> {
  if (!laPhamViGoc(db)) return;
  const dsPhamVi = phamViTheoNuoc(await dsQuocGiaKichHoat(db));
  await db.batch(dsPhamVi.map((s) => bocPhamVi(db, s).prepare(sql).bind(bind)));
}

/**
 * Xoa het cac dong cache /dashboard/filters bi gioi han theo khu_vuc (xem scopedFiltersCacheKey) -
 * KHONG dong den dong DASHBOARD_FILTERS_CACHE_KEY dung chung. Goi sau import (xem importRoute.ts):
 * ta biet chac du lieu nguon vua doi nhung KHONG the liet ke het moi to hop khu_vuc_phu_trach co the
 * co (moi Giam sat 1 to hop khac nhau) de recompute() truc tiep tung dong, nen xoa de lan GET
 * /dashboard/filters tiep theo cua dung nguoi dung do tu compute-on-miss lai voi du lieu moi nhat.
 */
export async function invalidateScopedDashboardFilters(db: D1Database): Promise<void> {
  // "dashboard-filters:" (co dau ':') khong bao gio trung DASHBOARD_FILTERS_CACHE_KEY ("dashboard-filters",
  // khong dau ':') nen khong can dieu kien loai tru rieng.
  await db.prepare("DELETE FROM precomputed_cache WHERE key LIKE ?").bind(`${DASHBOARD_FILTERS_SCOPED_PREFIX}%`).run();
  await xoaBanPhamVi(db, "DELETE FROM precomputed_cache WHERE key LIKE ?", `${DASHBOARD_FILTERS_SCOPED_PREFIX}%`);
}

/**
 * Don rac cache bao cao "rpt:%" (lib/reportCache.ts) qua han 7 ngay + giu toi da 1000 key moi nhat - tren bang GOC VA MOI ban
 * sao theo pham vi (precomputed_cache_<vn|vn_nskx|ph|nskx|...>). Sua 2026-11-20 (v1.646): truoc day chi don bang goc, cac ban
 * sao (nguoi dung xem 1 nuoc tu 11/11 -> gan nhu moi cache nam o _vn) tang mai, precomputed_cache_vn ~25 MB sau 3 tuan.
 */
export async function donRacCacheBaoCao(db: D1Database): Promise<void> {
  const goc = dbGoc(db);
  const sql = [
    "DELETE FROM precomputed_cache WHERE key LIKE 'rpt:%' AND updated_at < datetime('now', '-7 days')",
    `DELETE FROM precomputed_cache WHERE key LIKE 'rpt:%' AND key NOT IN (
       SELECT key FROM (SELECT key FROM precomputed_cache WHERE key LIKE 'rpt:%' ORDER BY updated_at DESC LIMIT 1000))`,
  ];
  const dsDb = [goc, ...phamViTheoNuoc(await dsQuocGiaKichHoat(goc)).map((s) => bocPhamVi(goc, s))];
  // Tuan tu tung pham vi (khong fan-out song song - quy tac D1 queue, CLAUDE.md).
  for (const d of dsDb) await d.batch(sql.map((s) => d.prepare(s)));
}
