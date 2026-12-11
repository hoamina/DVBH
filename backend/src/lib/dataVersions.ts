/**
 * Version-tag theo domain du lieu (bang data_versions, migration 0021) - dung cung reportCache.ts
 * de cac endpoint bao cao/thong ke chi tinh lai khi domain lien quan THAT SU co ghi moi, thay vi
 * quet lai bang nguon moi lan doc (xem YEU_CAU_BAO_CAO_TINH_SAN.md). Khac precomputedCache.ts (luu
 * THANG payload JSON tinh san), bang data_versions chi luu 1 so nguyen tang dan moi domain - dung
 * de SO SANH voi "v" luu trong envelope cache (xem reportCache.ts), ban than KHONG luu du lieu bao cao.
 */

// Danh sach domain hop le - phai khop dung 8 domain liet ke trong YEU_CAU_BAO_CAO_TINH_SAN.md.
// Domain "cases" (R8, chot 2026-07-23): CHI phan anh dung 1 loai su kien - import du lieu case
// moi/ghi de (POST /api/import/commit hoac /api/import/sync-sheet, khi GHI_MOI+GHI_DE>0). KHONG
// bump o day cho archive tu dong (cron trong index.ts) hay thao tac nghiep vu khac nhu gan CSKH
// (survey.ts assign/assign-bulk) - cac ghi do KHONG lam bao cao tinh san tren domain "cases" cu di.
// "tranh_chap" them 2026-07-29: bump moi lan ghi tranh_chap_tien_trinh/tranh_chap_log (xem
// routes/tranhChap.ts) - dung cho cachedReport() cua GET /tranh-chap/tien-trinh + /notifications/count.
// "dat_mua_lk" them 2026-08-14: bump o moi duong ghi dat_don_hang_log/phieu_xuat_kho_log/
// thieu_lk_log/tra_hang_log/phieu_dat (routes/datMuaLinhKien.ts, phieuXuatKho.ts, traHang.ts) -
// dung rieng cho badge sidebar module "Dat mua linh kien" trong /notifications/count. TRUOC DAY cac
// duong ghi nay bump nham domain "cases" (khong co bao cao tinh san nao doc case_dvbh tu cac bang
// nay - xem R8 YEU_CAU_BAO_CAO_TINH_SAN.md ve nguyen tac "chi bump domain thuc su co bao cao phu
// thuoc") - da doi lai domain dung khi them field badge nay, tranh lam moi luot duyet/tu choi don
// mua linh kien vo tinh ep toan bo dashboard/report tinh lai khong can thiet.
// "vi_pham_giai_trinh" them 2026-09-15: tach rieng khoi "vi_pham" - ghi giai trinh (viPham.ts POST
// /:id/giai-trinh, partnerApi.ts POST /sync/giai-trinh-vi-pham) CHI insert bang vi_pham_giai_trinh,
// KHONG dung bang vi_pham ma /funnel, /leaderboard, /counts, /by-khu-vuc, /notifications/count doc -
// truoc day cac duong ghi nay bump nham domain "vi_pham" (dung y tuong tu bai hoc "dat_mua_lk" o
// tren) khien ca loat bao cao vi_pham bi xoa cache moi lan KTV/GS giai trinh, ep tinh lai khong can
// thiet. Domain moi CHI duoc dung boi phan totalCases co loc "co_giai_trinh=true" trong GET
// /survey (xem routes/survey.ts).
// "don_bao_hanh_odoo" (2026-10-04): don bao hanh dong bo tu Odoo (externalImport.ts
// POST /don-bao-hanh-odoo) - chi CaseDetail doc (CASE_DETAIL_DOMAINS), khong bao cao nao.
// "khao_sat_loai_tru" (2026-10-17): danh sach loai tru khao sat (survey.ts POST/DELETE /loai-tru) - chi bao cao
// GET /survey/loai-tru/theo-doi doc. KHONG dung "ket_qua_goi" (bump moi cuoc goi) de bao cao do khong tinh lai lien tuc.
// "po_dat_hang" (2026-10-20): PO day tu app EO Mua hang (partnerApi.ts POST /sync/po-dat-hang) - chi
// GET /api/po-dat-hang doc (client so version de khong tai lai 8k dong khi chua doi).
// "ton_kho" (2026-10-08): ton kho linh kien keo tu linh-kien-app (lib/tonKhoLk.ts syncTonKhoLk) + cau hinh nhom
// kho MB/MN (routes/tonKhoLk.ts PUT /kho/:ma) - chi cac endpoint /api/ton-kho-lk doc.
// "canh_bao_ton_log" (2026-10-29): log ca chuyen sang Ton TBP/CEO (lib/canhBaoTon.ts ghiLogChuyenCapCanhBao, migration
// 0151) - chi CaseDetail doc (CASE_DETAIL_DOMAINS), bump toi da vai lan/ngay khi co dong moi.
// "lada" (2026-11-03): lien ket ca <-> ID Lada (case_lada, migration 0153) ghi luc dong bo ETX (lib/etxGiaiTrinhSync.ts
// ghiLienKetLada) - chi CaseDetail doc (CASE_DETAIL_DOMAINS), chi bump khi co don moi/doi.
// "hd_bh" (2026-11-14, migration 0170): danh gia tay xuat hoa don / con-het bao hanh (case_hd_bh) + don hoa don tu linh-kien-app
// (don_hoa_don_lk) - chi CaseDetail + module "Sửa DT · HĐ · BH" doc (doc song), khong bao cao tinh san nao.
// "doanh_thu" (2026-11-16): sửa doanh thu chuẩn bằng tay / import (module Sửa DT · HĐ · BH) - KHÔNG bump "cases" (31 báo cáo phụ thuộc,
// mỗi lần GS sửa 1 ca sẽ làm hết hạn cache toàn hệ thống). Chỉ báo cáo có đọc dt_* khai báo: revenue.ts, dailyReport.ts (banner DT).
// "case_mo_rong" (2026-11-17, migration 0173): bang mo rong case_dvbh_mo_rong (trang thai con Odoo...) ghi luc import - chi CaseDetail
// doc (CASE_DETAIL_DOMAINS); danh sach Quan ly ton doc song (khong cache). Bump khi summary.MO_RONG > 0.
// "khao_sat_hai_long_odoo" (2026-12-11, migration 0156/0194): khao sat hai long rieng tu Odoo (externalImport.ts
// POST /khao-sat-odoo), ghi bang phu case_khao_sat_hai_long_odoo - TACH KHOI domain "cases" vi day la duong ghi
// rieng cua pipeline survey (cua so 90 ngay, co the xay ra sau khi case da dong), khong phai dot import case
// thuong. Chi CaseDetail doc (CASE_DETAIL_DOMAINS) + POST /api/partner/muc-tieu/bao-hanh (doc song, khong cache).
const ALL_DOMAINS = ["blacklist", "canh_bao_ton_log", "case_mo_rong", "cases", "dat_mua_lk", "doanh_thu", "don_bao_hanh_odoo", "giai_trinh", "giai_trinh_lap", "hd_bh", "ket_qua_goi", "khieu_nai", "khao_sat_hai_long_odoo", "khao_sat_loai_tru", "lada", "nap_gas_danh_gia", "po_dat_hang", "settings", "ton_kho", "tranh_chap", "users", "vi_pham", "vi_pham_giai_trinh"] as const;
export type DataDomain = (typeof ALL_DOMAINS)[number];

/** Tang version them 1 cho tung domain trong danh sach (1 cau UPSERT nhieu dong VALUES) - goi ngay
 * sau (hoac cung batch voi) ghi chinh tai duong ghi tuong ung. Domain chua tung co dong (lan bump
 * dau tien) duoc INSERT thang voi version = 1. Bo qua neu danh sach rong (khong tao cau SQL thua). */
export async function bumpVersions(db: D1Database, domains: DataDomain[]): Promise<void> {
  const unique = Array.from(new Set(domains));
  if (unique.length === 0) return;

  const placeholders = unique.map(() => "(?, 1, datetime('now'))").join(", ");
  await db
    .prepare(
      `INSERT INTO data_versions (domain, version, updated_at) VALUES ${placeholders}
       ON CONFLICT(domain) DO UPDATE SET version = data_versions.version + 1, updated_at = excluded.updated_at`,
    )
    .bind(...unique)
    .run();
}

/** Ghep "domain:version|domain:version|..." theo thu tu alphabet cho danh sach domain phu thuoc
 * (1 SELECT IN) - dung lam phan "v" cua envelope cache trong reportCache.ts. Domain chua tung
 * duoc bump (chua co dong trong data_versions) coi nhu version 0, van co mat trong tag de 2 lan
 * goi cung danh sach domain luon ra cung dinh dang chuoi. */
export async function getVersionTag(db: D1Database, domains: DataDomain[]): Promise<string> {
  const [stmt, doc] = versionTagStatement(db, domains);
  if (!stmt) return doc([]);
  const { results } = await stmt.all<{ domain: string; version: number }>();
  return doc(results);
}

/** Tach rieng cau SELECT + ham ghep tag de reportCache.ts gop chung 1 luot db.batch voi cau doc envelope (2026-11-07).
 * Ket qua ghep GIONG HET getVersionTag. Khong co domain -> stmt null, tag "". */
export function versionTagStatement(
  db: D1Database,
  domains: DataDomain[],
): [D1PreparedStatement | null, (rows: { domain: string; version: number }[]) => string] {
  const sorted = Array.from(new Set(domains)).sort();
  if (sorted.length === 0) return [null, () => ""];
  const placeholders = sorted.map(() => "?").join(", ");
  const stmt = db.prepare(`SELECT domain, version FROM data_versions WHERE domain IN (${placeholders})`).bind(...sorted);
  return [
    stmt,
    (rows) => {
      const versionByDomain = new Map(rows.map((r) => [r.domain, r.version]));
      return sorted.map((d) => `${d}:${versionByDomain.get(d) ?? 0}`).join("|");
    },
  ];
}
