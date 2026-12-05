// Khieu nai tu App Khieu nai (2026-12-05) - kieu du lieu + nhan dung chung cho tab Khiếu nại (BC KPIs tháng) va khoi khieu nai o chi tiet ca.
// Backend: backend/src/lib/khieuNaiCa.ts. Gio luu dang "YYYY-MM-DD HH:MM:SS" gio Viet Nam.
import { tr } from "../i18n/tr";

export interface KhieuNaiBaoCaoRow {
  kn_id: string;
  case_id: string | null;
  trang_thai: string;
  ngay_tiep_nhan: string | null;
  ngay_ket_thuc: string | null;
  so_ngay: number | null;
  khu_vuc: string | null;
  nhom_ca: string | null;
  nguon: string | null;
  nhom_van_de: string | null;
  muc_do: string | null;
  ket_luan: string | null;
  danh_gia_ql: string | null;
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

/** Ma trang thai App Khieu nai (khong dau) -> nhan hien thi. Gia tri goc van dung de so sanh. */
export const NHAN_TRANG_THAI_KN: Record<string, string> = {
  "Cho tiep nhan": tr("Chờ tiếp nhận"),
  "Dang xu ly": tr("Đang xử lý"),
  "Cho chot ket thuc": tr("Chờ chốt kết thúc"),
  "Da ket thuc": tr("Đã kết thúc"),
  Huy: tr("Đã huỷ"),
};

/** Ket luan khieu nai + 4 muc loi ben App Khieu nai luu "Co" / "Khong" / "Chua danh gia" -> nhan co dau (giong translateDanhGia ben do). */
export function nhanDanhGiaKn(v: string | null | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v === "Co") return tr("Có");
  if (v === "Khong") return tr("Không");
  if (v === "Chua danh gia") return tr("Chưa đánh giá");
  return v;
}

const msVN = (s: string) => Date.parse(`${s.replace(" ", "T")}+07:00`);

/** So ngay xu ly (da ket thuc) hoac so ngay ton tinh den hien tai (dang mo). */
export function soNgayKhieuNai(r: { ngay_tiep_nhan: string | null; ngay_ket_thuc: string | null }): number | null {
  if (!r.ngay_tiep_nhan) return null;
  const dau = msVN(r.ngay_tiep_nhan);
  const cuoi = r.ngay_ket_thuc ? msVN(r.ngay_ket_thuc) : Date.now();
  if (!Number.isFinite(dau) || !Number.isFinite(cuoi)) return null;
  return Math.max(0, (cuoi - dau) / 86_400_000);
}
