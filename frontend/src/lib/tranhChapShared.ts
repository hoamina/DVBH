import type { BadgeTone } from "../components/ui/Badge";
import { ApiError } from "../api/client";
import type { AppUser } from "../auth/AuthContext";
import type { PersonDirectory } from "./personDisplay";
import { tr } from "../i18n/tr";

/**
 * Type/hang so/ham dung CHUNG giua TranhChapModule.tsx (module "Tranh chap, khieu nai") va
 * CaseDetail.tsx (tab "Tranh chap, khieu nai" trong the chi tiet ca) - tach ra day de tranh
 * dinh nghia trung lap o 2 noi.
 */

export interface ChoXuLyCase {
  id: string;
  khach_hang: string | null;
  khu_vuc: string | null;
  nhom_kh?: string | null;
  // CHOT 2026-08-20: 1 = ca dang o "Giam sat chua xu ly" DO CSKH "Chuyen lai giam sat xu ly" (da CO
  // tien trinh, khac phan con lai cua danh sach nay la ca CHUA TUNG co tien trinh) - can hien khac di
  // (khong dung nut "Tiep nhan xu ly" - se bao loi TIEN_TRINH_DANG_MO vi tien trinh da ton tai).
  is_gqkn_day_lai_gs?: number;
}

export interface GiamSatInfo {
  email: string;
  ten: string | null;
}

export interface TienTrinhRow {
  id: string;
  case_id: string;
  // Trang thai luong doi tra cua ca (he theodoidoimay, 2026-10-12): "ket_thuc" / "thanh_cong" / ma buoc
  // (TRANG_THAI_LUONG); null = ca khong co luong doi tra.
  luong_doi_tra?: { trang_thai: string; at: string | null } | null;
  phan_loai_tranh_chap: string;
  muc_do: string;
  ngay_tao: string;
  khach_hang: string | null;
  khu_vuc: string | null;
  nhom_kh?: string | null;
  // Cache tren case_dvbh (migration 0107) - ly do o log GAN NHAT cua TOAN BO case (khong chi rieng
  // tien trinh nay), xem chu thich cot goc trong types.ts CaseRow.
  ly_do_ton_tranh_chap_gan_nhat: string | null;
  trang_thai_xu_ly: string | null;
  nguoi_xu_ly: string | null;
  ngay_xu_ly: string | null;
  thoi_gian_du_kien_xong: string | null;
  log_ghi_chu: string | null;
  dang_cho_nguoi_xu_ly: string | null;
  /** Cot audit RAW UTC (SQLite DEFAULT datetime('now')) cua log MOI NHAT - KHAC cac cot nghiep vu
   * VN-local con lai trong interface nay (ngay_xu_ly/ngay_tao dat qua nowVN()). Dung de tinh "qua han
   * cap nhat tien trinh" o frontend (CHOT 2026-08-22) - PHAI parse nhu UTC (+"Z"), KHONG dung
   * parseDbDateTime() (ham do gia dinh +07:00 cho cot khong co timezone). */
  log_created_at: string;
  so_ngay_ton: number;
  giam_sat_phu_trach: GiamSatInfo[];
  // CHOT 2026-08-20: chi co gia tri khi trang_thai_xu_ly === "Giam sat chua xu ly" - Giam sat tung xu
  // ly cac tien trinh tranh chap TRUOC DAY cua CUNG ca nay (rao soat lich su, khac giam_sat_phu_trach
  // la suy tu khu_vuc_phu_trach). Xem loadGiamSatHistoryByCaseIds() phia backend.
  gs_tung_xu_ly: GiamSatInfo[];
}

export interface TranhChapLogConRow {
  id: number;
  tranh_chap_log_id: number;
  nguoi_ghi: string;
  noi_dung: string;
  created_at: string;
}

export interface TranhChapLogRow {
  id: number;
  tien_trinh_id: string;
  nguoi_xu_ly: string;
  ngay_xu_ly: string;
  trang_thai_xu_ly: string;
  thoi_gian_du_kien_xong: string | null;
  ghi_chu: string | null;
  ket_qua_xu_ly: string | null;
  hai_long_sau_tranh_chap: string | null;
  dang_cho_nguoi_xu_ly: string | null;
  // Them migration 0107 - bat buoc khi trang_thai_xu_ly la trang thai DANG MO (khong bat buoc o 4
  // trang thai dong), xem TRANG_THAI_DONG.
  ly_do_ton_tranh_chap: string | null;
  created_at: string;
  updated_at: string;
  logCon: TranhChapLogConRow[];
}

export interface TienTrinhDetail {
  tienTrinh: {
    id: string;
    case_id: string;
    phan_loai_tranh_chap: string;
    muc_do: string;
    ngay_tao: string;
    khach_hang: string | null;
    khu_vuc: string | null;
    tien_do_hoan_thanh: string | null;
    thoi_gian_hoan_thanh: string | null;
  };
  logs: TranhChapLogRow[];
}

// CHOT 2026-09-03: tab "Theo dõi đổi trả" - case_dvbh.theo_doi_doi_tra tính tự động tại import (xem
// backend/src/lib/theoDoiDoiTra.ts + migration 0104), 2 bảng: "cho-danh-gia" (= 2) và "da-xac-nhan"
// (= 1, chia nhỏ theo tháng).
export interface TheoDoiDoiTraRow {
  id: string;
  khach_hang: string | null;
  khu_vuc: string | null;
  nhom_kh?: string | null;
  thoi_gian_hoan_thanh: string | null;
  loai_yeu_cau: string | null;
  luu_y_loi_linh_kien: string | null;
}

export interface TheoDoiDoiTraDaXacNhanRow extends TheoDoiDoiTraRow {
  theo_doi_doi_tra_xac_nhan_boi: string | null;
  theo_doi_doi_tra_xac_nhan_luc: string | null;
  co_tien_trinh: number;
}

export interface PhanLoaiTranhChapRow {
  id: number;
  ten_phan_loai: string;
  bat_tat: number;
}

export interface KetQuaXuLyTranhChapRow {
  id: number;
  ten_ket_qua: string;
  bat_tat: number;
}

// Migration 0107 - danh muc "Ly do ton tranh chap", bat buoc chon khi ghi log CHINH (tru khi dong).
export interface LyDoTonTranhChapRow {
  id: number;
  ten_ly_do: string;
  bat_tat: number;
}

// Redesign 2026-07-31: 2 giai doan xu ly tranh chap - Giam sat TRUOC (5 trang thai), "Giam sat
// chuyen CSKH" ban giao sang CSKH (4 trang thai rieng). Khop CHINH XAC voi
// backend/src/lib/tranhChapTienTrinh.ts (GIAM_SAT_STATUSES/CSKH_STATUSES/phaseOfStatus).
export const GIAM_SAT_STATUS_VALUES = [
  "Giam sat chua xu ly",
  "Giam sat dang xu ly",
  "Giam sat dong hoan thanh",
  "Giam sat dong that bai",
  "Giam sat chuyen CSKH",
] as const;
export const CSKH_STATUS_VALUES = ["CSKH chua tiep nhan", "CSKH dang xu ly", "CSKH khong can xu ly", "CSKH xu ly xong"] as const;

export const TRANG_THAI_LABELS: Record<string, string> = {
  "Giam sat chua xu ly": tr("Giám sát chưa xử lý"),
  "Giam sat dang xu ly": tr("Giám sát đang xử lý"),
  "Giam sat dong hoan thanh": tr("Giám sát đóng hoàn thành"),
  "Giam sat dong that bai": tr("Giám sát đóng thất bại"),
  "Giam sat chuyen CSKH": tr("Giám sát chuyển CSKH"),
  "CSKH chua tiep nhan": tr("CSKH chưa tiếp nhận"),
  "CSKH dang xu ly": tr("CSKH đang xử lý"),
  "CSKH khong can xu ly": tr("CSKH không cần xử lý"),
  "CSKH xu ly xong": tr("CSKH xử lý xong"),
};
export const TRANG_THAI_TONE: Record<string, BadgeTone> = {
  "Giam sat chua xu ly": "gray",
  "Giam sat dang xu ly": "amber",
  "Giam sat dong hoan thanh": "teal",
  "Giam sat dong that bai": "coral",
  "Giam sat chuyen CSKH": "ocean",
  "CSKH chua tiep nhan": "gray",
  "CSKH dang xu ly": "ocean",
  "CSKH khong can xu ly": "gray",
  "CSKH xu ly xong": "teal",
};
export const GIAM_SAT_STATUS_OPTIONS = GIAM_SAT_STATUS_VALUES.map((value) => ({ value, label: TRANG_THAI_LABELS[value] }));
export const CSKH_STATUS_OPTIONS = CSKH_STATUS_VALUES.map((value) => ({ value, label: TRANG_THAI_LABELS[value] }));
export const TRANG_THAI_LOG_OPTIONS = [...GIAM_SAT_STATUS_OPTIONS, ...CSKH_STATUS_OPTIONS];
export const TRANG_THAI_DONG = ["Giam sat dong hoan thanh", "Giam sat dong that bai", "CSKH khong can xu ly", "CSKH xu ly xong"];
// CHOT 2026-10-21: Giam sat khu vuc duoc dong tranh chap o giai doan CSKH bang 2 trang thai nay - khop
// GIAM_SAT_DONG_STATUSES backend (lib/tranhChapTienTrinh.ts).
export const GIAM_SAT_DONG_STATUSES = ["Giam sat dong hoan thanh", "Giam sat dong that bai"];
// 2 trang thai KSNB (la_ksnb_doi_tac) can theo doi - diem ban giao Giam sat -> CSKH (chot 2026-07-31
// diem 4) - khop KSNB_WATCH_STATUSES backend.
export const KSNB_WATCH_STATUSES = ["Giam sat chuyen CSKH", "CSKH dang xu ly"];
// Chi 2 trang thai "thanh cong" bat buoc "Ket qua xu ly"/"Hai long sau tranh chap" (chot 2026-07-31) -
// khop TRANG_THAI_CAN_KET_QUA trong backend/src/lib/tranhChapTienTrinh.ts.
// v1.763 (chu he thong 2026-12-09): log CSKH bat buoc chon "Dang cho nguoi xu ly" - khop backend routes/tranhChap.ts.
export const TRANG_THAI_CAN_NGUOI_XU_LY_CSKH = ["Giam sat chuyen CSKH", "CSKH chua tiep nhan", "CSKH dang xu ly"];
export const TRANG_THAI_CAN_KET_QUA = ["Giam sat dong hoan thanh", "CSKH xu ly xong"];

/** Suy ra danh sach Giam sat "de xuat" cho 1 ca TU CHINH lich su cua ca do, khong con quet bang
 * users (CHOT 2026-08-20, rao soat lag/lang phi doc: loadGiamSatByKhuVucMap() quet toan bo users
 * moi lan mo tien trinh, N+1 theo so tien trinh cua ca). Gom email tu 2 nguon DA CO SAN o client,
 * KHONG goi API moi: (1) tranh_chap_log cua CHINH tien trinh dang xem, trang_thai_xu_ly thuoc giai
 * doan Giam sat - nguoi dat trang thai do da tung truc tiep xu ly ca nay; (2) giai_trinh cua ca
 * (tuy chon - CaseDetail.tsx truyen vao vi da tai san o do, TienTrinhPanel dung o ngu canh khac
 * khong co thi bo qua). Khong xac thuc lai vai_tro qua DB - chap nhan de xuat dua tren "ai tung
 * dong tay xu ly", dung theo yeu cau nguoi dung (khong doan). */
export function deriveGiamSatSuggestion(
  logs: { trang_thai_xu_ly: string; nguoi_xu_ly: string }[],
  giaiTrinhNguoiGiaiTrinh: string[],
  personDir: PersonDirectory,
): GiamSatInfo[] {
  const emails = new Set<string>();
  for (const l of logs) {
    if ((GIAM_SAT_STATUS_VALUES as readonly string[]).includes(l.trang_thai_xu_ly)) emails.add(l.nguoi_xu_ly);
  }
  for (const email of giaiTrinhNguoiGiaiTrinh) emails.add(email);
  return Array.from(emails).map((email) => ({ email, ten: personDir.users.get(email) ?? personDir.ktv.get(email) ?? null }));
}

/** Giai doan hien tai cua 1 tien trinh, tinh tu trang thai log MOI NHAT - dung de gioi han dropdown
 * chon trang thai o log TIEP THEO chi trong dung giai doan (khong quay lai duoc Giam sat sau khi da
 * chuyen CSKH). Mirror dung logic backend phaseOfStatus(). */
export function phaseOfStatus(status: string | null): "giam-sat" | "cskh" {
  if (status === "Giam sat chuyen CSKH") return "cskh";
  if ((CSKH_STATUS_VALUES as readonly string[]).includes(status ?? "")) return "cskh";
  return "giam-sat";
}

export const MUC_DO_OPTIONS = [
  { value: "Binh thuong", label: tr("Bình thường") },
  { value: "Cao", label: "Cao" },
  { value: "Rat nghiem trong", label: tr("Rất nghiêm trọng") },
];
export const MUC_DO_TONE: Record<string, BadgeTone> = { "Binh thuong": "gray", Cao: "amber", "Rat nghiem trong": "coral" };
export const MUC_DO_LABELS: Record<string, string> = Object.fromEntries(MUC_DO_OPTIONS.map((o) => [o.value, o.label]));

export const HAI_LONG_OPTIONS = [
  { value: "Khong xac dinh", label: tr("Không xác định") },
  { value: "Khong hai long", label: tr("Không hài lòng") },
  { value: "Binh thuong", label: tr("Bình thường") },
  { value: "Hai long", label: tr("Hài lòng") },
  { value: "Rat hai long", label: tr("Rất hài lòng") },
];

export const HAN_OPTIONS = [
  { value: "", label: tr("Tất cả hạn xử lý") },
  { value: "qua-han", label: tr("Quá hạn") },
  { value: "sap-den-han", label: tr("Sắp đến hạn (≤1 ngày)") },
  { value: "qua-han-cap-nhat", label: tr("Quá hạn cập nhật (≥3 ngày)") },
];

/** Khop voi canWriteTranhChap() trong backend/src/lib/tranhChapTienTrinh.ts - chi dung de AN/HIEN
 * nut thao tac cho gon giao dien, backend van la noi kiem tra thuc su. */
export function canWriteTranhChap(user: AppUser, khuVucCa: string | null): boolean {
  if (user.la_ksnb_doi_tac) return true;
  if (user.vai_tro === "TBP DVBH" || user.vai_tro === "Admin" || user.vai_tro === "QC") return true;
  if (user.vai_tro === "Giam sat") return !!khuVucCa && user.khu_vuc_phu_trach.includes(khuVucCa);
  return false;
}

/** Khop voi canEditTienTrinhMeta() trong backend - HEP HON canWriteTranhChap (khong gom Giam sat),
 * dung de AN/HIEN nut sua phan_loai_tranh_chap/muc_do. */
export function canEditTienTrinhMeta(user: AppUser): boolean {
  return !!user.la_ksnb_doi_tac || user.vai_tro === "TBP DVBH" || user.vai_tro === "Admin";
}

/** Khop voi canWriteCskhPhase() trong backend - dung AN/HIEN nut "+ Them log" khi tien trinh dang o
 * giai doan CSKH (Giam sat khu vuc van XEM duoc nhung khong duoc ghi them nua). */
export function canWriteCskhPhase(user: AppUser): boolean {
  return !!user.la_ksnb_doi_tac || user.vai_tro === "TBP DVBH" || user.vai_tro === "Admin" || user.vai_tro === "QC";
}

/** Khop voi canConfirmAiTranhChap() trong backend - dung AN/HIEN 2 nut "Dung la tranh chap"/"Khong
 * phai tranh chap" trong tab "Cho xac nhan AI". */
export function canConfirmAiTranhChap(user: AppUser, khuVucCa: string | null): boolean {
  if (canWriteTranhChap(user, khuVucCa)) return true;
  if (user.vai_tro === "TBP CSKH") return true;
  if (user.vai_tro === "CSKH" || user.vai_tro === "TN CSKH") return !!khuVucCa && user.khu_vuc_phu_trach.includes(khuVucCa);
  return false;
}

const PHAN_LOAI_TONES: BadgeTone[] = ["ocean", "teal", "amber", "coral", "orange"];

/** Mau badge on dinh theo tung gia tri "phan_loai_tranh_chap" - cac gia tri nay do Admin/TBP DVBH
 * cau hinh dong trong Settings (khong phai enum co dinh) nen khong the dung bang mau tinh nhu
 * MUC_DO_TONE, phai bam (hash) chuoi ra 1 trong 5 tong mau san co (bo qua "gray" - da dung lam mau
 * mac dinh/fallback o noi khac) de moi phan loai co mau rieng on dinh, khong doi giua cac lan render. */
export function phanLoaiTone(phanLoai: string): BadgeTone {
  let hash = 0;
  for (let i = 0; i < phanLoai.length; i++) {
    hash = (hash * 31 + phanLoai.charCodeAt(i)) >>> 0;
  }
  return PHAN_LOAI_TONES[hash % PHAN_LOAI_TONES.length];
}

export function describeTranhChapError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.code === "FORBIDDEN_ROLE") return tr("Bạn không có quyền thao tác trên ca/khu vực này.");
    if (err.code === "TIEN_TRINH_DANG_MO") return tr("Ca này đang có 1 tiến trình chưa đóng — không thể tạo tiến trình mới.");
    if (err.code === "TIEN_TRINH_DA_DONG") return tr("Tiến trình đã đóng — không thể sửa phân loại/mức độ nữa.");
    if (err.code === "NOT_LATEST_LOG") return tr("Đã có log mới hơn được thêm — không thể sửa log này nữa.");
    if (err.code === "EDIT_WINDOW_EXPIRED") return tr("Đã quá 24h kể từ lúc tạo log — không thể sửa nữa.");
    if (err.code === "FORBIDDEN_NOT_AUTHOR") return tr("Chỉ người tạo log mới được sửa.");
    if (err.code === "MISSING_KET_QUA_XU_LY") return tr("Cần chọn Kết quả xử lý khi đóng tranh chấp.");
    if (err.code === "MISSING_HAI_LONG") return tr("Cần chọn Hài lòng sau tranh chấp khi đóng tranh chấp.");
    if (err.code === "INVALID_NGUOI_XU_LY") return tr("Người được chọn không còn trong danh sách xử lý tranh chấp.");
    if (err.code === "MISSING_DANG_CHO_NGUOI_XU_LY_CSKH") return tr("Cần chọn Đang chờ người xử lý cho log CSKH.");
    if (err.code === "MISSING_DANG_CHO_NGUOI_XU_LY") return tr("Cần chọn Đang chờ người xử lý khi Chuyển lại giám sát xử lý.");
    if (err.code === "MISSING_LY_DO_TON") return tr("Cần chọn Lý do tồn tranh chấp (bắt buộc khi tiến trình chưa đóng).");
    if (err.code === "KHONG_PHAI_CHO_XAC_NHAN") return tr("Ca này không còn ở trạng thái chờ xác nhận AI (có thể đã được xác nhận hoặc đã tạo tiến trình).");
    if (err.code === "KHONG_PHAI_CHO_DANH_GIA") return tr("Ca này không còn ở trạng thái chờ đánh giá theo dõi đổi trả (có thể đã được xác nhận/bỏ qua).");
    if (err.code === "ALREADY_CONFIRMED") return tr("Ca này vừa được người khác xác nhận — vui lòng tải lại danh sách.");
    if (err.code === "INVALID_KET_QUA") return tr("Kết quả xác nhận không hợp lệ.");
  }
  return fallback;
}
