/**
 * CỜ GIAO DIỆN MỚI / CŨ (chủ hệ thống chốt 04/12/2026): lưu theo MÁY (localStorage), mặc định = "moi" (khung Apple 3 cột
 * Giám đốc đã duyệt). Bản cũ (sidebar + thanh trên cũ) giữ tới khi mọi màn chuyển xong và bảng kiểm
 * docs/chuyen-doi-giao-dien/BANG_KIEM_CHUC_NANG.md đạt 100%, rồi gỡ cả bản cũ lẫn cờ này.
 * Gam màu / phông cá nhân (theme/presets.ts) CHỈ áp cho bản cũ — bản mới luôn chuẩn Apple (xem theme/ThemeProvider.tsx).
 */
export type KieuKhung = "moi" | "cu";
const KHOA = "dvbh_giao_dien_khung";

export function docKieuKhung(): KieuKhung {
  try {
    return localStorage.getItem(KHOA) === "cu" ? "cu" : "moi";
  } catch {
    return "moi";
  }
}

/** đổi kiểu khung rồi tải lại trang (CSS khung mới chỉ nạp khi bật — tải lại để sạch hẳn) */
export function doiKieuKhung(k: KieuKhung) {
  try {
    localStorage.setItem(KHOA, k);
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua */
  }
  window.location.reload();
}

/** hằng theo lần tải trang (đổi cờ luôn tải lại trang) — dùng cho component tự chọn cách vẽ (bảng, tab, thanh việc) */
export const KHUNG_MOI = docKieuKhung() === "moi";
