// Luat nhom ca dung chung (CHOT 2026-12-05) - ban goc + dieu kien chi tiet o backend/src/lib/phanLoaiCa.ts.
// B2B = VN va (ma ca co chu T hoac Doi tac co "B2B") > ĐMX (Nhom KH / Nhom yeu cau cu + Ten KH / Mo ta loi / Loai yeu cau co "đmx")
// > KRF (VN con lai) > Nước khác. Chi ap dung tu ky bao cao 12/2026; ky cu giu cach tinh cu cua tung bao cao.
export const MOC_LUAT_NHOM_CA_THANG = "2026-12";
export const NHOM_CA_THU_TU = ["KRF", "B2B", "ĐMX", "Nước khác"] as const;

/** Ky bao cao (ngay "YYYY-MM-DD" hoac thang "YYYY-MM") co dung luat nhom ca moi khong. */
export function apLuatNhomCa(tuNgayHoacThang: string | null | undefined): boolean {
  return (tuNgayHoacThang ?? "").slice(0, 7) >= MOC_LUAT_NHOM_CA_THANG;
}
