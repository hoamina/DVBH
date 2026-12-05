/**
 * Khieu nai tu App Khieu nai (Worker "tiepnhan") - 2026-12-05 (dot 2 yeu cau Giam doc "Khieu nai: ty le xong trong 48h, kem tu so / mau so").
 * Bang khieu_nai_ca (migration 0188), 1 dong / 1 khieu nai. 3 duong ghi:
 *   1. App Khieu nai TU DAY sau moi thay doi (tao, sua, tiep nhan, dong, chot, huy...) -> POST /api/partner/khieu-nai (routes/partnerApi.ts).
 *      Chu he thong: "khieu nai co ID CRM lien ket thanh cong dong thi phan hoi ket qua ve app dvbh, de app dvbh luon co ket qua khieu nai
 *      moi nhat => sau nay ban api sang cho giam doc" -> luu du truong ket qua (ket luan, 4 muc loi, danh gia QL, gio xu ly).
 *   2. Nut "Kiem tra voi App Khieu nai" (tab Khieu nai, Bao cao thang) -> keo ca thang (keoTuAppKhieuNai({ thang })).
 *   3. Mo chi tiet ca co khieu nai -> keo theo ID CRM (keoTuAppKhieuNai({ id_crm })).
 * Ty le xong trong 48h tinh GIONG HET App Khieu nai (routes/khieuNai.ts "/bao-cao/sla" ben do): tap thang = khac 'Huy' va (dong trong
 * thang, hoac thang hien tai con mo); mau so = ca 'Da ket thuc'; tu so = 'Da ket thuc' co ngay_ket_thuc - ngay_tiep_nhan <= 2 ngay (gio lich).
 */
import type { Env } from "../types";
import { nowVN } from "./vnTime";
import { bumpVersions } from "./dataVersions";
import { khuVucWhereClause } from "../middleware/scopeByKhuVuc";
import { nhomCaExpr } from "./phanLoaiCa";

/** 1 dong khieu nai App Khieu nai gui sang (dung ten cot ben do). */
export interface KhieuNaiVao {
  id: string;
  id_crm_karofi?: string | null;
  trang_thai: string;
  ngay_tiep_nhan?: string | null;
  ngay_ket_thuc?: string | null;
  ngay_huy?: string | null;
  nguon?: string | null;
  nhom_yeu_cau?: string | null;
  nhom_van_de?: string | null;
  van_de_dau_vao?: string | null;
  muc_do?: string | null;
  ket_luan_khieu_nai?: string | null;
  loi_nha_san_xuat?: string | null;
  loi_lap_dat?: string | null;
  loi_thai_do_ktv?: string | null;
  loi_quy_trinh_nskx?: string | null;
  danh_gia_ql?: string | null;
  ql_gio_xu_ly_he_thong?: number | string | null;
  ngay_thay_doi?: string | null;
}

export const KHIEU_NAI_TOI_DA_MOI_LAN = 500;

const chuoi = (v: unknown, max = 200): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
};
const so = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Upsert theo kn_id. Ban moi hon (ngay_thay_doi ben App Khieu nai >= ban dang luu) moi ghi de - tranh ban keo cu de len ban vua day.
 * Tra ve so dong hop le da gui ghi. */
export async function ghiKhieuNai(db: D1Database, rows: KhieuNaiVao[], boi: string): Promise<number> {
  const luc = nowVN();
  const hopLe = rows.filter((r) => r && typeof r.id === "string" && r.id.trim() && typeof r.trang_thai === "string" && r.trang_thai.trim());
  const stmt = db.prepare(
    `INSERT INTO khieu_nai_ca (kn_id, case_id, trang_thai, ngay_tiep_nhan, ngay_ket_thuc, ngay_huy, nguon, nhom_yeu_cau, nhom_van_de, van_de_dau_vao,
       muc_do, ket_luan, loi_nha_san_xuat, loi_lap_dat, loi_thai_do_ktv, loi_quy_trinh_nskx, danh_gia_ql, gio_xu_ly_he_thong, ngay_thay_doi_kn,
       dong_bo_luc, dong_bo_boi)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(kn_id) DO UPDATE SET case_id = excluded.case_id, trang_thai = excluded.trang_thai, ngay_tiep_nhan = excluded.ngay_tiep_nhan,
       ngay_ket_thuc = excluded.ngay_ket_thuc, ngay_huy = excluded.ngay_huy, nguon = excluded.nguon, nhom_yeu_cau = excluded.nhom_yeu_cau,
       nhom_van_de = excluded.nhom_van_de, van_de_dau_vao = excluded.van_de_dau_vao, muc_do = excluded.muc_do, ket_luan = excluded.ket_luan,
       loi_nha_san_xuat = excluded.loi_nha_san_xuat, loi_lap_dat = excluded.loi_lap_dat, loi_thai_do_ktv = excluded.loi_thai_do_ktv,
       loi_quy_trinh_nskx = excluded.loi_quy_trinh_nskx, danh_gia_ql = excluded.danh_gia_ql, gio_xu_ly_he_thong = excluded.gio_xu_ly_he_thong,
       ngay_thay_doi_kn = excluded.ngay_thay_doi_kn, dong_bo_luc = excluded.dong_bo_luc, dong_bo_boi = excluded.dong_bo_boi
     WHERE khieu_nai_ca.ngay_thay_doi_kn IS NULL OR excluded.ngay_thay_doi_kn IS NULL OR excluded.ngay_thay_doi_kn >= khieu_nai_ca.ngay_thay_doi_kn`,
  );
  const lenh = hopLe.map((r) =>
    stmt.bind(
      r.id.trim().slice(0, 64),
      chuoi(r.id_crm_karofi, 64),
      chuoi(r.trang_thai, 40),
      chuoi(r.ngay_tiep_nhan, 19),
      chuoi(r.ngay_ket_thuc, 19),
      chuoi(r.ngay_huy, 19),
      chuoi(r.nguon, 60),
      chuoi(r.nhom_yeu_cau),
      chuoi(r.nhom_van_de),
      chuoi(r.van_de_dau_vao),
      chuoi(r.muc_do, 40),
      chuoi(r.ket_luan_khieu_nai),
      chuoi(r.loi_nha_san_xuat, 40),
      chuoi(r.loi_lap_dat, 40),
      chuoi(r.loi_thai_do_ktv, 40),
      chuoi(r.loi_quy_trinh_nskx, 40),
      chuoi(r.danh_gia_ql, 60),
      so(r.ql_gio_xu_ly_he_thong),
      chuoi(r.ngay_thay_doi, 19),
      luc,
      boi.slice(0, 80),
    ),
  );
  for (let i = 0; i < lenh.length; i += 100) await db.batch(lenh.slice(i, i + 100));
  if (lenh.length) await bumpVersions(db, ["khieu_nai"]);
  return lenh.length;
}

/** Keo tu App Khieu nai (GET /api/ngoai/khieu-nai) theo 1 ID CRM hoac ca thang roi ghi vao khieu_nai_ca. */
export async function keoTuAppKhieuNai(
  env: Env,
  q: { id_crm?: string; thang?: string },
  boi: string,
): Promise<{ configured: boolean; so_dong: number }> {
  if (!env.KHIEU_NAI_APP_URL || !env.KHIEU_NAI_APP_API_KEY) return { configured: false, so_dong: 0 };
  const thamSo = new URLSearchParams();
  if (q.id_crm) thamSo.set("id_crm", q.id_crm);
  if (q.thang) thamSo.set("thang", q.thang);
  const url = `${env.KHIEU_NAI_APP_URL}/api/ngoai/khieu-nai?${thamSo.toString()}`;
  const init = { headers: { "X-API-Key": env.KHIEU_NAI_APP_API_KEY } };
  // Service Binding (fetch() thang Worker cung tai khoan bi chan loi 1042); local dev khong co binding -> fetch() thang URL.
  const res = env.KHIEU_NAI_APP ? await env.KHIEU_NAI_APP.fetch(url, init) : await fetch(url, init);
  if (!res.ok) throw new Error(`KHIEU_NAI_APP_HTTP_${res.status}`);
  const data = (await res.json()) as { rows?: KhieuNaiVao[] };
  const rows = Array.isArray(data.rows) ? data.rows : [];
  return { configured: true, so_dong: await ghiKhieuNai(env.DB, rows, boi) };
}

export interface KhieuNaiCaRow {
  kn_id: string;
  case_id: string | null;
  trang_thai: string;
  ngay_tiep_nhan: string | null;
  ngay_ket_thuc: string | null;
  ngay_huy: string | null;
  nguon: string | null;
  nhom_yeu_cau: string | null;
  nhom_van_de: string | null;
  van_de_dau_vao: string | null;
  muc_do: string | null;
  ket_luan: string | null;
  loi_nha_san_xuat: string | null;
  loi_lap_dat: string | null;
  loi_thai_do_ktv: string | null;
  loi_quy_trinh_nskx: string | null;
  danh_gia_ql: string | null;
  gio_xu_ly_he_thong: number | null;
  ngay_thay_doi_kn: string | null;
  dong_bo_luc: string;
  dong_bo_boi: string;
}

export async function docKhieuNaiTheoCa(db: D1Database, caseId: string): Promise<KhieuNaiCaRow[]> {
  const { results } = await db
    .prepare("SELECT * FROM khieu_nai_ca WHERE case_id = ? ORDER BY ngay_tiep_nhan DESC")
    .bind(caseId)
    .all<KhieuNaiCaRow>();
  return results;
}

export interface KhieuNaiBaoCaoRow {
  kn_id: string;
  case_id: string | null;
  trang_thai: string;
  ngay_tiep_nhan: string | null;
  ngay_ket_thuc: string | null;
  /** Ngay xu ly (ngay_ket_thuc - ngay_tiep_nhan) - chi ca da co ngay ket thuc; ca dang mo frontend tu tinh den hien tai. */
  so_ngay: number | null;
  khu_vuc: string | null;
  nhom_ca: string | null;
  nguon: string | null;
  nhom_van_de: string | null;
  muc_do: string | null;
  ket_luan: string | null;
  danh_gia_ql: string | null;
}

/** Tap khieu nai cua 1 thang, dung dieu kien man "SLA" App Khieu nai (bo 'Huy'). Khu vuc / nhom ca lay tu ca DVBH lien ket (khong co ID CRM
 * hoac ca chua ve DVBH -> NULL, chi cong vao Toan bo). Nguoi bi gioi han khu vuc chi thay khieu nai cua ca thuoc khu vuc minh. */
export async function baoCaoKhieuNaiThang(db: D1Database, thang: string, scope: string[] | null): Promise<{ rows: KhieuNaiBaoCaoRow[]; dong_bo_gan_nhat: string | null }> {
  const dau = `${thang}-01 00:00:00`;
  const laThangHienTai = thang === nowVN().slice(0, 7);
  const dongTrongThang = "(k.ngay_ket_thuc >= ? AND k.ngay_ket_thuc < datetime(?, '+1 month'))";
  const dieuKienThang = laThangHienTai ? `(k.trang_thai NOT IN ('Da ket thuc', 'Huy') OR ${dongTrongThang})` : dongTrongThang;
  const pv = khuVucWhereClause(scope, "c.khu_vuc");
  const { results } = await db
    .prepare(
      `SELECT k.kn_id, k.case_id, k.trang_thai, k.ngay_tiep_nhan, k.ngay_ket_thuc,
         CASE WHEN k.ngay_ket_thuc IS NOT NULL AND k.ngay_tiep_nhan IS NOT NULL THEN julianday(k.ngay_ket_thuc) - julianday(k.ngay_tiep_nhan) END AS so_ngay,
         c.khu_vuc AS khu_vuc, CASE WHEN c.id IS NOT NULL THEN ${nhomCaExpr("c.")} END AS nhom_ca,
         k.nguon, k.nhom_van_de, k.muc_do, k.ket_luan, k.danh_gia_ql
       FROM khieu_nai_ca k LEFT JOIN case_dvbh c ON c.id = k.case_id
       WHERE k.trang_thai != 'Huy' AND ${dieuKienThang}${pv.sql}
       ORDER BY k.ngay_tiep_nhan DESC`,
    )
    .bind(dau, dau, ...pv.binds)
    .all<KhieuNaiBaoCaoRow>();
  const moi = await db.prepare("SELECT MAX(dong_bo_luc) AS luc FROM khieu_nai_ca").first<{ luc: string | null }>();
  return { rows: results, dong_bo_gan_nhat: moi?.luc ?? null };
}
