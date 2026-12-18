import { laKtvVeKrfBanLe, KHU_VUC_KRF_BAN_LE, khuVucChuanTuTaiKhoan } from "./khuVucTheoKtv";
import { CAU_HINH_MAC_DINH, docCauHinhNhomPh, khuVucConPh } from "./nhomTramPh";
import {
  BUSINESS_FIELDS,
  OPTIONAL_FIELDS,
  VIOLATION_FIELDS,
  normalizeViolationFlag,
  ratchetFlag,
  normalizeNghiNgoTranhChapRaw,
  ratchetNghiNgoTranhChap,
  computeCrmHash,
  businessFieldValue,
  MO_RONG_FIELDS,
  moRongFieldValue,
  computeMoRongHash,
} from "./ratchet";
import { nowVN } from "./vnTime";
import { recomputeCanKhaoSatBatch } from "./canKhaoSat";
import { capNhatTenKtvTuImport } from "./ktvTen";
import { computeTheoDoiDoiTra } from "./theoDoiDoiTra";
import { docBoMauId, taoBoMauId, xacDinhQuocGia, QUOC_GIA_MAC_DINH, type BoMauId } from "./quocGia";

/**
 * Luong import hang ngay - port tu import.js (thiet ke Node.js/pg ban goc).
 *
 * D1 khong co "SELECT ... FOR UPDATE" / transaction dai nhu Postgres.
 * Vi day chi la 1 lan upload/ngay boi 1 nguoi (khong ghi dong thoi vao cung
 * case), thay the bang mau "doc het truoc, ghi theo batch":
 *   1. SELECT toan bo case lien quan theo id (chunk IN-list)
 *   2. Tinh quyet dinh tung dong trong bo nho (JS thuan)
 *   3. Gom cac cau INSERT/UPDATE, thuc thi qua db.batch() theo lo <=1000
 */

export type ImportAction = "GHI_MOI" | "BO_QUA" | "GHI_DE";

export interface ImportRow {
  id: string;
  [key: string]: unknown;
}

export interface ImportSummary {
  GHI_MOI: number;
  BO_QUA: number;
  GHI_DE: number;
  LOI: number;
  errors: string[];
  // Tap DISTINCT seri_san_pham cua CAC DONG GHI_MOI/GHI_DE (BO_QUA khong doi du lieu nghiep vu/co vi
  // pham nen khong dua vao day) - truyen cho refreshCaLapPrecompute() (lib/caLapRefresh.ts)
  // de tinh lai "ca lap" INCREMENTAL chi trong pham vi serial bi anh huong, thay vi full recompute
  // (xem importRoute.ts scheduleCaLapRefreshIfChanged). Voi dong GHI_DE, gom CA serial CU (truoc khi
  // ghi de) lan serial MOI, phong truong hop 1 case doi serial giua 2 lan import - LAG() PARTITION BY
  // seri_san_pham thi ca 2 partition (cu va moi) deu co the doi, khong chi partition moi.
  affectedSerials: string[];
  // Tap DISTINCT ngay lich (YYYY-MM-DD, tu thoi_gian_hoan_thanh) cua CAC DONG GHI_MOI/GHI_DE - dung
  // cho recomputeDaDongDayChunks() (lib/daDongDayChunks.ts) de biet DUNG nhung ngay nao can tinh lai
  // snapshot R2, thay vi tinh lai ca thang. Cung logic voi affectedSerials: GHI_DE gom ca ngay CU
  // (truoc khi ghi de) lan ngay MOI, phong truong hop 1 case doi ngay hoan thanh giua 2 lan import
  // (vd sua lai ngay dong ca, hoac case dang ton moi duoc danh dau hoan thanh).
  affectedDates: string[];
  // So ca co bang mo rong (case_dvbh_mo_rong, migration 0173) duoc ghi/xoa - doc lap GHI_MOI/GHI_DE/BO_QUA (vd chi trang thai
  // con Odoo doi, crm_hash giu nguyen -> dong van BO_QUA nhung MO_RONG +1). > 0 -> bump domain "case_mo_rong".
  MO_RONG: number;
}

const CHUNK_SIZE_SELECT = 100; // an toan voi gioi han bind-param cua SQLite
const CHUNK_SIZE_BATCH = 500; // duoi gioi han batch 1000 (free tier D1)

function emptySummary(): ImportSummary {
  return { GHI_MOI: 0, BO_QUA: 0, GHI_DE: 0, LOI: 0, errors: [], affectedSerials: [], affectedDates: [], MO_RONG: 0 };
}

// Them 1 gia tri seri_san_pham (co the la unknown tho tu file import hoac tu dong DB cu) vao tap
// serial bi anh huong, bo qua gia tri rong/null - xem giai thich o field affectedSerials tren.
function addAffectedSerial(set: Set<string>, rawValue: unknown): void {
  if (rawValue === null || rawValue === undefined) return;
  const seri = String(rawValue).trim();
  if (seri.length > 0) set.add(seri);
}

// Them 1 ngay lich (YYYY-MM-DD, lay 10 ky tu dau cua thoi_gian_hoan_thanh dang UTC "YYYY-MM-DD
// HH:MM:SS") vao tap ngay bi anh huong, bo qua null/rong - xem giai thich o field affectedDates tren.
function addAffectedDate(set: Set<string>, rawValue: unknown): void {
  if (rawValue === null || rawValue === undefined) return;
  const ngay = String(rawValue).trim().slice(0, 10);
  if (ngay.length === 10) set.add(ngay);
}

function validateRows(rows: unknown[]): { valid: ImportRow[]; errors: string[] } {
  const valid: ImportRow[] = [];
  const errors: string[] = [];
  for (const [i, r] of rows.entries()) {
    const row = r as Record<string, unknown>;
    const idStr = row?.id === null || row?.id === undefined ? "" : String(row.id).trim();
    if (!row || !idStr) {
      errors.push(`Dong ${i + 1}: thieu hoac sai cot ID`);
      continue;
    }
    valid.push({ ...row, id: idStr });
  }
  return { valid, errors };
}

// File co the chua nhieu dong cung "id" (loi nhap lieu nguon/CRM xuat trung). Neu khong loc truoc,
// 2 dong ID moi giong nhau se cung sinh buildInsertStatement() trong cung db.batch() -> vi pham
// PRIMARY KEY, roll back ca lo (xem CHUNK_SIZE_BATCH). Giu dong CUOI CUNG xuat hien trong file (gia
// dinh la ban ghi moi nhat neu CRM xuat theo thu tu thoi gian) - khong bao loi cung LOI (do khong
// phai loi dinh dang tung dong) ma ghi rieng vao errors[] de nguoi import biet co trung id.
function dedupeById(rows: ImportRow[]): { rows: ImportRow[]; duplicateCount: number } {
  const byId = new Map<string, ImportRow>();
  for (const row of rows) byId.set(row.id, row);
  return { rows: [...byId.values()], duplicateCount: rows.length - byId.size };
}

// Projection toi thieu: CHI cot can cho quyet dinh GHI_MOI/BO_QUA/GHI_DE va cho affectedSerials/
// affectedDates (gia tri CU truoc khi ghi de) - khong con SELECT * (xem BAO_CAO_RAO_SOAT_IMPORT_CRM_
// CACHE_2026-07-28.md P1). "crm_hash" la nguon so sanh chinh (xem ratchet.ts computeCrmHash); 4 cot
// loi_* + nghi_ngo_nap_gas can rieng de tinh flagsChanged (ratchet co the doi ke ca khi crm_hash
// khong doi, vi hash CHI tinh tren BUSINESS_FIELDS, khong gom VIOLATION_FIELDS). "nghi_ngo_tranh_chap"
// liet ke rieng (khong con nam trong VIOLATION_FIELDS - xem ratchet.ts) vi can gia tri hien co (0-3)
// de tinh ratchetNghiNgoTranhChap().
const EXISTING_ROW_COLUMNS = ["id", "crm_hash", "thoi_gian_hoan_thanh", "seri_san_pham", ...VIOLATION_FIELDS, "nghi_ngo_tranh_chap", "theo_doi_doi_tra", "quoc_gia"];

/**
 * Quoc gia GUI KEM dong import (2026-11-11): pipeline auto qs gan theo NGUON tai (QuickSight/ocrm = VN, g.karofi = PH),
 * truong API "quoc_gia" (bat SEND_QUOC_GIA ben pipeline). Chinh xac hon doan theo mau ID (ID Odoo cac nuoc co the
 * trung dang). Tra ve:
 *  - undefined: dong KHONG co key "quoc_gia" (import Excel tay, pipeline chua bat) -> giu cach cu (mau ID luc ghi moi,
 *    khong dong vao ca da co).
 *  - QUOC_GIA_MAC_DINH: key co nhung bo trong (quy uoc: trong = VN).
 *  - ma nuoc: key co, hop le va co trong danh muc quoc_gia. Ma la (chua khai bao) -> undefined + bao loi, de khong ghi
 *    1 ma ma khong co bang/view pham vi nao doc duoc.
 * KHONG nam trong crm_hash: bat SEND_QUOC_GIA lan dau khong lam moi dong thanh "doi du lieu".
 */
function quocGiaGuiKem(incoming: ImportRow, dsMa: ReadonlySet<string>, loi: Map<string, number>): string | undefined {
  if (!Object.prototype.hasOwnProperty.call(incoming, "quoc_gia")) return undefined;
  const raw = incoming.quoc_gia;
  const v = raw === null || raw === undefined ? "" : String(raw).trim().toUpperCase();
  if (v === "") return QUOC_GIA_MAC_DINH;
  if (dsMa.has(v)) return v;
  loi.set(v, (loi.get(v) ?? 0) + 1);
  return undefined;
}

async function docDsMaQuocGia(db: D1Database): Promise<Set<string>> {
  const { results } = await db.prepare("SELECT ma FROM quoc_gia").all<{ ma: string }>();
  return new Set(results.map((r) => r.ma));
}

interface DoiTraSets {
  loaiYeuCauSet: ReadonlySet<string>;
  luuYLoiLinhKienSet: ReadonlySet<string>;
}

// Nap danh sach gia tri DANG BAT (bat_tat = 1) cua 2 danh muc Settings (migration 0104) 1 LAN cho
// toan bo file import - tranh truy van lai tung dong. Chi goi khi commit=true (xem processImport),
// preview khong can bo sung cot nay.
async function loadDoiTraSets(db: D1Database): Promise<DoiTraSets> {
  const [loaiRows, luuYRows] = await Promise.all([
    db.prepare("SELECT loai_yeu_cau FROM settings_loai_yeu_cau_doi_tra WHERE bat_tat = 1").all<{ loai_yeu_cau: string }>(),
    db.prepare("SELECT luu_y_loi_linh_kien FROM settings_luu_y_loi_linh_kien_doi_tra WHERE bat_tat = 1").all<{ luu_y_loi_linh_kien: string }>(),
  ]);
  return {
    loaiYeuCauSet: new Set(loaiRows.results.map((r) => r.loai_yeu_cau)),
    luuYLoiLinhKienSet: new Set(luuYRows.results.map((r) => r.luu_y_loi_linh_kien)),
  };
}

async function fetchExistingRows(
  db: D1Database,
  ids: string[],
): Promise<Map<string, Record<string, unknown>>> {
  const map = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < ids.length; i += CHUNK_SIZE_SELECT) {
    const chunk = ids.slice(i, i + CHUNK_SIZE_SELECT);
    if (chunk.length === 0) continue;
    const placeholders = chunk.map(() => "?").join(", ");
    const { results } = await db
      // co_dt_sua: ca dang co doanh thu sua tay (bang case_dt_sua, migration 0172) -> buildFullOverwrite giu dt_*, chi cap nhat ban CRM.
      // hash_mo_rong: hash bang mo rong hien co (migration 0173) - NULL khi ca chua co dong o do.
      .prepare(
        `SELECT ${EXISTING_ROW_COLUMNS.join(", ")}, EXISTS (SELECT 1 FROM case_dt_sua s WHERE s.case_id = case_dvbh.id) AS co_dt_sua,
         (SELECT m.hash_mo_rong FROM case_dvbh_mo_rong m WHERE m.case_id = case_dvbh.id) AS hash_mo_rong
         FROM case_dvbh WHERE id IN (${placeholders})`,
      )
      .bind(...chunk)
      .all();
    for (const row of results as Record<string, unknown>[]) {
      map.set(String(row.id), row);
    }
  }
  return map;
}

// OPTIONAL_FIELDS (ratchet.ts) chi ghi khi dong import CO key - dong khong gui (vd ca QuickSight)
// giu nguyen gia tri DB thay vi bi ghi de thanh NULL.
function presentOptionalFields(incoming: ImportRow): string[] {
  return OPTIONAL_FIELDS.filter((f) => Object.prototype.hasOwnProperty.call(incoming, f));
}

function buildInsertStatement(db: D1Database, incoming: ImportRow, now: string, crmHash: string, doiTraSets: DoiTraSets, boMauId: BoMauId, quocGia: string | undefined): D1PreparedStatement {
  const normalizedFlags = Object.fromEntries(
    VIOLATION_FIELDS.map((f) => [f, normalizeViolationFlag(incoming[f]) ? 1 : 0]),
  );
  // Dong MOI (chua co gia tri cu) - khong can ratchet, ghi thang gia tri raw da normalize (0/1/2).
  const nghiNgoTranhChap = normalizeNghiNgoTranhChapRaw(incoming.nghi_ngo_tranh_chap);
  const businessValues = Object.fromEntries(BUSINESS_FIELDS.map((f) => [f, businessFieldValue(f, incoming)]));
  // Dong MOI luon bat dau tu currentDbValue=0 (khong the da bi khoa 1/3) - xem lib/theoDoiDoiTra.ts.
  const theoDoiDoiTra = computeTheoDoiDoiTra(0, businessValues.loai_yeu_cau, businessValues.luu_y_loi_linh_kien, doiTraSets.loaiYeuCauSet, doiTraSets.luuYLoiLinhKienSet);
  const optional = presentOptionalFields(incoming);
  const fields = ["id", ...BUSINESS_FIELDS, ...optional, ...VIOLATION_FIELDS, "nghi_ngo_tranh_chap", "theo_doi_doi_tra", "crm_hash", "ngay_import", "ngay_cap_nhat_gan_nhat", "quoc_gia"];
  const values = {
    ...Object.fromEntries(optional.map((f) => [f, businessFieldValue(f, incoming)])),
    id: incoming.id,
    ...businessValues,
    ...normalizedFlags,
    nghi_ngo_tranh_chap: nghiNgoTranhChap,
    theo_doi_doi_tra: theoDoiDoiTra,
    crm_hash: crmHash,
    ngay_import: now,
    ngay_cap_nhat_gan_nhat: now,
    // Uu tien quoc gia gui kem (quocGiaGuiKem); khong co -> theo mau ID (lib/quocGia.ts, migration 0148). Khong nam
    // trong crm_hash.
    quoc_gia: quocGia ?? xacDinhQuocGia(incoming.id, boMauId),
  };
  const placeholders = fields.map(() => "?").join(", ");
  return db
    .prepare(`INSERT INTO case_dvbh (${fields.join(", ")}) VALUES (${placeholders})`)
    .bind(...fields.map((f) => values[f as keyof typeof values]));
}

/**
 * Bang mo rong (case_dvbh_mo_rong, migration 0173): tra ve lenh ghi khi gia tri mo rong cua dong import KHAC hash dang luu, null
 * khi khong can ghi. Chi xet truong dong import CO gui key (MO_RONG_FIELDS) - dong khong gui truong nao (QuickSight, import Excel
 * tay) khong dong toi bang. Gui key nhung moi truong deu rong -> xoa dong (ve mac dinh).
 */
async function stmtGhiMoRong(db: D1Database, incoming: ImportRow, hashCu: unknown, now: string): Promise<D1PreparedStatement | null> {
  const coKey = MO_RONG_FIELDS.filter((f) => Object.prototype.hasOwnProperty.call(incoming, f));
  if (coKey.length === 0) return null;
  const hashMoi = await computeMoRongHash(incoming);
  const cu = hashCu === null || hashCu === undefined ? null : String(hashCu);
  if (hashMoi === cu) return null;
  if (hashMoi === null) return db.prepare("DELETE FROM case_dvbh_mo_rong WHERE case_id = ?").bind(incoming.id);
  const cot = [...coKey, "hash_mo_rong", "updated_at"];
  return db
    .prepare(
      `INSERT INTO case_dvbh_mo_rong (case_id, ${cot.join(", ")}) VALUES (?, ${cot.map(() => "?").join(", ")})
       ON CONFLICT(case_id) DO UPDATE SET ${cot.map((f) => `${f} = excluded.${f}`).join(", ")}`,
    )
    .bind(incoming.id, ...coKey.map((f) => moRongFieldValue(f, incoming)), hashMoi, now);
}

/** Ca co doanh thu sua tay: cap nhat ban CRM moi nhat (hien "CRM gốc" + dung khi "Khôi phục theo CRM"). */
function stmtCapNhatDtCrm(db: D1Database, incoming: ImportRow): D1PreparedStatement {
  return db
    .prepare("UPDATE case_dt_sua SET dt_san_pham_crm = ?, dt_linh_kien_crm = ?, dt_dich_vu_crm = ? WHERE case_id = ?")
    .bind(businessFieldValue("dt_san_pham", incoming), businessFieldValue("dt_linh_kien", incoming), businessFieldValue("dt_dich_vu", incoming), incoming.id);
}

function buildFullOverwrite(
  db: D1Database,
  incoming: ImportRow,
  finalFlags: Record<string, number>,
  finalNghiNgoTranhChap: number,
  finalTheoDoiDoiTra: number,
  now: string,
  crmHash: string,
  quocGia: string | undefined,
): D1PreparedStatement {
  const setClauses: string[] = [];
  const values: unknown[] = [];
  for (const field of BUSINESS_FIELDS) {
    if (field === "khu_vuc") {
      // Admin da sua tay khu vuc ca nay (migration 0133) -> GIU khu_vuc da sua, chi cap nhat khu_vuc_crm
      // (gia tri CRM moi nhat, dung khi Admin bam "Khoi phuc theo CRM").
      const v = businessFieldValue(field, incoming);
      setClauses.push("khu_vuc = CASE WHEN khu_vuc_sua_at IS NOT NULL THEN khu_vuc ELSE ? END");
      values.push(v);
      setClauses.push("khu_vuc_crm = CASE WHEN khu_vuc_sua_at IS NOT NULL THEN ? ELSE khu_vuc_crm END");
      values.push(v);
      continue;
    }
    if (field === "dt_san_pham" || field === "dt_linh_kien" || field === "dt_dich_vu") {
      // Doanh thu chuan da sua tay / Excel (bang case_dt_sua, migration 0172) -> GIU so da sua; ban CRM moi nhat ghi vao
      // case_dt_sua bang lenh rieng (stmtCapNhatDtCrm) - chi cho ca co dong o do.
      // v1.812 (migration 0202): khoa THEO TUNG COT (sua_mask) - cot de trong khi import Excel sua DT van cap nhat theo CRM.
      const bit = field === "dt_san_pham" ? 1 : field === "dt_linh_kien" ? 2 : 4;
      setClauses.push(`${field} = CASE WHEN EXISTS (SELECT 1 FROM case_dt_sua s WHERE s.case_id = case_dvbh.id AND (s.sua_mask & ${bit}) <> 0) THEN ${field} ELSE ? END`);
      values.push(businessFieldValue(field, incoming));
      continue;
    }
    setClauses.push(`${field} = ?`);
    values.push(businessFieldValue(field, incoming));
  }
  for (const field of presentOptionalFields(incoming)) {
    setClauses.push(`${field} = ?`);
    values.push(businessFieldValue(field, incoming));
  }
  for (const field of VIOLATION_FIELDS) {
    setClauses.push(`${field} = ?`);
    values.push(finalFlags[field]);
  }
  setClauses.push("nghi_ngo_tranh_chap = ?");
  values.push(finalNghiNgoTranhChap);
  setClauses.push("theo_doi_doi_tra = ?");
  values.push(finalTheoDoiDoiTra);
  setClauses.push("crm_hash = ?");
  values.push(crmHash);
  if (quocGia !== undefined) {
    setClauses.push("quoc_gia = ?");
    values.push(quocGia);
  }
  setClauses.push("ngay_cap_nhat_gan_nhat = ?");
  values.push(now);
  setClauses.push("updated_at = ?");
  values.push(now);
  values.push(incoming.id);
  return db
    .prepare(`UPDATE case_dvbh SET ${setClauses.join(", ")} WHERE id = ?`)
    .bind(...values);
}

/**
 * Xu ly toan bo file import. commit=false: chi tra ve so luong du kien
 * (preview), khong ghi DB. commit=true: thuc thi that qua db.batch().
 */
export async function processImport(
  db: D1Database,
  rawRows: unknown[],
  commit: boolean,
): Promise<ImportSummary> {
  const summary = emptySummary();
  const { valid: validRaw, errors } = validateRows(rawRows);
  summary.errors = errors;
  summary.LOI = errors.length; // chi tinh loi dinh dang tung dong (thieu/sai ID), khong tinh trung ID

  const { rows: valid, duplicateCount } = dedupeById(validRaw);
  if (duplicateCount > 0) {
    summary.errors.push(`${duplicateCount} dong ID trung lap trong file - da gop, giu dong cuoi cung xuat hien`);
  }

  const existingById = await fetchExistingRows(
    db,
    valid.map((r) => r.id),
  );
  // Chi can khi commit=true (INSERT/UPDATE that su moi dung toi) - preview khong doc them 2 bang nay.
  const doiTraSets: DoiTraSets = commit ? await loadDoiTraSets(db) : { loaiYeuCauSet: new Set(), luuYLoiLinhKienSet: new Set() };
  const boMauId: BoMauId = commit ? await docBoMauId(db) : taoBoMauId([]);
  // Danh muc nuoc chi doc khi file CO dong gui kem "quoc_gia" (import Excel tay khong ton them lan doc nao).
  const coQuocGiaGuiKem = valid.some((r) => Object.prototype.hasOwnProperty.call(r, "quoc_gia"));
  const dsMaQuocGia: Set<string> = coQuocGiaGuiKem ? await docDsMaQuocGia(db) : new Set();
  const loiQuocGia = new Map<string, number>();

  const now = nowVN();
  const statements: D1PreparedStatement[] = [];
  const affectedSerials = new Set<string>();
  const affectedDates = new Set<string>();
  // Id cac case can tinh lai can_khao_sat (migration 0097, xem lib/canKhaoSat.ts) - CHI cac dong
  // GHI_MOI (case moi, chua tung tinh) va GHI_DE co it nhat 1 trong 4 co "loi_*" lien quan
  // NEED_SURVEY_CONDITION THAT SU doi (ratchet 1 chieu nen chi co the 0 -> 1, khong bao gio nguoc
  // lai) - dong BO_QUA/GHI_DE-khong-doi-co khong can tinh lai vi khong co gi lien quan thay doi.
  const canKhaoSatIds = new Set<string>();

  // v1.760 "Nhóm trạm PH" (lib/nhomTramPh.ts): khu vực PH "MM" -> khu vực con theo KTV. Chỉ đọc cấu hình khi file có dòng khu vực gốc.
  const khuVucGocPh = CAU_HINH_MAC_DINH.khuVucGoc;
  const cauHinhPh = valid.some((r) => r.khu_vuc === khuVucGocPh || khuVucChuanTuTaiKhoan(r.khu_vuc) === khuVucGocPh) ? await docCauHinhNhomPh(db) : null;
  for (const incoming of valid) {
    // Quy tac khu vuc theo tai khoan KTV (lib/khuVucTheoKtv.ts) - TRUOC khi tinh crm_hash de hash on dinh qua cac lan import.
    if (laKtvVeKrfBanLe(incoming.ky_thuat_vien)) incoming.khu_vuc = KHU_VUC_KRF_BAN_LE;
    else {
      const kvChuan = khuVucChuanTuTaiKhoan(incoming.khu_vuc);
      if (kvChuan) incoming.khu_vuc = kvChuan;
    }
    if (cauHinhPh && incoming.khu_vuc === cauHinhPh.khuVucGoc) incoming.khu_vuc = khuVucConPh(cauHinhPh, incoming.ky_thuat_vien, incoming.ktv_trien_khai);
    const existing = existingById.get(incoming.id);
    const normalizedFlags = Object.fromEntries(
      VIOLATION_FIELDS.map((f) => [f, normalizeViolationFlag(incoming[f])]),
    ) as Record<string, boolean>;
    const incomingNghiNgoTranhChap = normalizeNghiNgoTranhChapRaw(incoming.nghi_ngo_tranh_chap);
    const incomingHash = await computeCrmHash(incoming);
    const quocGia = quocGiaGuiKem(incoming, dsMaQuocGia, loiQuocGia);
    // Bang mo rong ghi DOC LAP voi quyet dinh GHI_MOI/GHI_DE/BO_QUA cua case_dvbh (hash rieng) - dat TRUOC cac nhanh "continue".
    // Ca moi: lenh nay di SAU INSERT case_dvbh trong cung lo (push o duoi theo thu tu) - khong FK nen thu tu khong bat buoc.
    const lenhMoRong = await stmtGhiMoRong(db, incoming, existing?.hash_mo_rong, now);
    if (lenhMoRong) summary.MO_RONG++;
    const dayMoRong = () => {
      if (commit && lenhMoRong) statements.push(lenhMoRong);
    };

    if (!existing) {
      summary.GHI_MOI++;
      addAffectedSerial(affectedSerials, businessFieldValue("seri_san_pham", incoming));
      addAffectedDate(affectedDates, businessFieldValue("thoi_gian_hoan_thanh", incoming));
      canKhaoSatIds.add(incoming.id);
      if (commit) statements.push(buildInsertStatement(db, incoming, now, incomingHash, doiTraSets, boMauId, quocGia));
      dayMoRong();
      continue;
    }

    // crm_hash NULL (dong tu truoc khi co cot nay, chua duoc backfill - xem POST /api/import/
    // backfill-crm-hash) luon bi coi la "khac" o lan cham dau tien, tu dong tinh lai hash that su
    // roi ghi lai - tu hoi phuc dan, khong can chan tinh dung ve lau dai.
    // Quoc gia gui kem khac gia tri dang luu (vd ca nuoc ngoai truoc day bi mau ID gan nham VN) -> coi nhu doi du lieu:
    // ghi de + bump cases + tinh lai chunk R2 ngay hoan thanh (chunk mang quoc_gia tung dong). Chi xay ra 1 lan/ca.
    const quocGiaChanged = quocGia !== undefined && quocGia !== String(existing.quoc_gia ?? QUOC_GIA_MAC_DINH);
    const dataChanged = existing.crm_hash !== incomingHash || quocGiaChanged;
    const existingNghiNgoTranhChap = Number(existing.nghi_ngo_tranh_chap) || 0;
    const finalNghiNgoTranhChap = ratchetNghiNgoTranhChap(existingNghiNgoTranhChap, incomingNghiNgoTranhChap);
    const nghiNgoTranhChapChanged = finalNghiNgoTranhChap !== existingNghiNgoTranhChap;

    // Fix 2026-08-20 (phat hien qua test tinh nang "AI phat hien tranh chap"): early-BO_QUA nay TRUOC
    // day khong dieu kien gi ngoai "da hoan thanh + hash khong doi" - vo tinh nuot LUON ca tin hieu AI
    // moi (incoming nghi_ngo_tranh_chap=2 tren 1 ca DA DONG tu truoc, khong co truong nghiep vu nao
    // khac thay doi - CHINH LA tinh huong pho bien nhat AI se gap: quet lai ca cu, khong sua du lieu
    // gi khac). Them dieu kien "&& !nghiNgoTranhChapChanged" de KHONG bo qua khi rieng co nay THAT SU
    // doi (0/2 -> 1/2/3) - 5 cot VIOLATION_FIELDS con lai VAN giu nguyen hanh vi cu (quyet dinh nghiep
    // vu 2026-07-28 rieng, khong dong cham toi o day).
    dayMoRong();
    if (existing.thoi_gian_hoan_thanh && !dataChanged && !nghiNgoTranhChapChanged) {
      summary.BO_QUA++;
      continue; // da hoan thanh, khong doi (ke ca nghi_ngo_tranh_chap) -> bo qua hoan toan
    }

    const finalFlags = Object.fromEntries(
      VIOLATION_FIELDS.map((f) => [
        f,
        ratchetFlag(Boolean(existing[f]), normalizedFlags[f]) ? 1 : 0,
      ]),
    ) as Record<string, number>;

    // Ca dang ton (chua hoan thanh), du lieu nghiep vu (crm_hash) khong doi: CHI ghi khi ratchet
    // co vi pham that su lam doi it nhat 1 co (vd CRM vua bao co loi nhung cac truong nghiep vu
    // khac giu nguyen) - neu khong thi bo qua hoan toan, khong con ghi lai "da xuat hien trong file
    // hom nay" don thuan nhu truoc nua (quyet dinh nghiep vu 2026-07-28, xem BAO_CAO_RAO_SOAT_
    // IMPORT_CRM_CACHE_2026-07-28.md muc "Chong cheo can xu ly" #3).
    if (!dataChanged) {
      const flagsChanged = VIOLATION_FIELDS.some((f) => finalFlags[f] !== (existing[f] ? 1 : 0)) || nghiNgoTranhChapChanged;
      if (!flagsChanged) {
        summary.BO_QUA++;
        continue;
      }
    }

    summary.GHI_DE++;
    // Gom ca serial CU (truoc khi ghi de, tu row DB da doc san o fetchExistingRows) lan serial MOI -
    // xem giai thich o field affectedSerials cua ImportSummary.
    addAffectedSerial(affectedSerials, existing.seri_san_pham);
    addAffectedSerial(affectedSerials, businessFieldValue("seri_san_pham", incoming));
    // Tuong tu: gom ca ngay hoan thanh CU (truoc khi ghi de) lan ngay MOI - xem field affectedDates.
    addAffectedDate(affectedDates, existing.thoi_gian_hoan_thanh);
    addAffectedDate(affectedDates, businessFieldValue("thoi_gian_hoan_thanh", incoming));
    // Chi 4 co nay anh huong NEED_SURVEY_CONDITION (nghi_ngo_nap_gas khong lien quan can_khao_sat).
    const surveyFlagsChanged = (["loi_120p", "loi_qua_han_24h", "loi_lo_ke_hoach", "loi_kh_hen_lai"] as const).some(
      (f) => finalFlags[f] !== (existing[f] ? 1 : 0),
    );
    if (surveyFlagsChanged) canKhaoSatIds.add(incoming.id);
    const existingTheoDoiDoiTra = Number(existing.theo_doi_doi_tra) || 0;
    const finalTheoDoiDoiTra = computeTheoDoiDoiTra(
      existingTheoDoiDoiTra,
      businessFieldValue("loai_yeu_cau", incoming),
      businessFieldValue("luu_y_loi_linh_kien", incoming),
      doiTraSets.loaiYeuCauSet,
      doiTraSets.luuYLoiLinhKienSet,
    );
    if (commit) {
      statements.push(buildFullOverwrite(db, incoming, finalFlags, finalNghiNgoTranhChap, finalTheoDoiDoiTra, now, incomingHash, quocGiaChanged ? quocGia : undefined));
      if (Number(existing.co_dt_sua)) statements.push(stmtCapNhatDtCrm(db, incoming));
    }
  }

  summary.affectedSerials = [...affectedSerials];
  summary.affectedDates = [...affectedDates];
  for (const [ma, n] of loiQuocGia) {
    summary.errors.push(`${n} dong co quoc_gia "${ma}" chua co trong danh muc Quoc gia - tam gan theo mau ID`);
  }

  if (commit) {
    for (let i = 0; i < statements.length; i += CHUNK_SIZE_BATCH) {
      const chunk = statements.slice(i, i + CHUNK_SIZE_BATCH);
      if (chunk.length > 0) await db.batch(chunk);
    }
    // Tinh lai can_khao_sat SAU KHI cac dong INSERT/UPDATE o tren da ghi xong (can gia tri loi_* moi
    // nhat trong DB de NEED_SURVEY_CONDITION danh gia dung) - xem lib/canKhaoSat.ts.
    await recomputeCanKhaoSatBatch(db, [...canKhaoSatIds]);
    // Ten KTV/tram moi nhat theo ma (lib/ktvTen.ts, migration 0174) - loi khong lam hong import.
    try {
      await capNhatTenKtvTuImport(db, valid as Record<string, unknown>[]);
    } catch (e) {
      console.error("[import] capNhatTenKtvTuImport loi:", e);
    }
  }

  return summary;
}
