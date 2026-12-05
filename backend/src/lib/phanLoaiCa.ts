/**
 * LUAT PHAN LOAI CA DUNG CHUNG TOAN APP (CHOT 2026-12-05, chu he thong) - noi dinh nghia DUY NHAT, moi bao cao goi vao day.
 * Ap dung tu ky bao cao 12/2026 (MOC_LUAT_NHOM_CA); ky cu giu cach tinh cu cua tung bao cao ("data cu thi thoi").
 *
 * Thu tu xet (dung o nhom dau tien khop):
 *  1. "B2B" = quoc gia VN VA (ma ca co chu "T" - ca TSC... Odoo va T+so CRM 3T cu - HOAC Doi tac co chu "B2B").
 *     Kiem du lieu that 2026-12-05: ca Odoo thuong ma "SC..." khong co chu T; moi ca T/TSC deu co doi tac B2B.
 *  2. "ĐMX" (doi ten tu "KHO ĐMX") = dieu kien CU (Nhom yeu cau = "XLSC kho ĐMX" hoac Nhom KH co "ĐMX")
 *     HOAC dieu kien MOI: Ten KH / Mo ta loi / Loai yeu cau co "đmx" (khong phan biet hoa thuong, ca "dmx" khong dau).
 *     Chu he thong chon "gop cu + moi" (chi dung 3 truong moi se mat ~816 ca/thang dang la ĐMX nho Nhom KH).
 *  3. "KRF" = ca VN con lai.
 *  4. "Nước khác" = ca ngoai VN (PH...) khong roi vao 2 nhom tren.
 * B2B xet TRUOC ĐMX (chu he thong chon): ma ca / doi tac la dau hieu chac chan, mo ta loi nhac "ĐMX" de bat nham.
 */

export const MOC_LUAT_NHOM_CA = "2026-12-01";
export const MOC_LUAT_NHOM_CA_THANG = "2026-12";

export const NHOM_CA = { b2b: "B2B", dmx: "ĐMX", krf: "KRF", nuocKhac: "Nước khác" } as const;
export type NhomCa = (typeof NHOM_CA)[keyof typeof NHOM_CA];

/** Ky bao cao (ngay bat dau "YYYY-MM-DD" hoac thang "YYYY-MM") co dung luat nhom ca moi khong. */
export function apLuatNhomCa(tuNgayHoacThang: string | null | undefined): boolean {
  return (tuNgayHoacThang ?? "").slice(0, 7) >= MOC_LUAT_NHOM_CA_THANG;
}

// SQLite LIKE chi khong phan biet hoa thuong voi chu ASCII -> doi Đ/đ thanh "d" truoc roi so "dmx" (khop ĐMX, đmx, Đmx, DMX, dmx).
const coDmx = (cot: string) => `REPLACE(REPLACE(COALESCE(${cot}, ''), 'Đ', 'd'), 'đ', 'd') LIKE '%dmx%'`;

/** Bieu thuc SQL ca B2B. prefix = alias bang kem dau cham ("c.") hoac rong. */
export function b2bExpr(prefix = ""): string {
  return `(${prefix}quoc_gia = 'VN' AND (${prefix}id LIKE '%T%' OR COALESCE(${prefix}doi_tac, '') LIKE '%B2B%'))`;
}

/** Bieu thuc SQL ca ĐMX (chua tru B2B - dung nhomCaExpr khi can nhom loai tru nhau). */
export function dmxExpr(prefix = ""): string {
  return `(${prefix}nhom_yeu_cau = 'XLSC kho ĐMX' OR COALESCE(${prefix}nhom_kh, '') LIKE '%ĐMX%' OR ${coDmx(`${prefix}khach_hang`)} OR ${coDmx(`${prefix}mo_ta_loi`)} OR ${coDmx(`${prefix}loai_yeu_cau`)})`;
}

/** Bieu thuc SQL tra ve ten nhom ca: 'B2B' | 'ĐMX' | 'KRF' | 'Nước khác'. */
export function nhomCaExpr(prefix = ""): string {
  return `(CASE WHEN ${b2bExpr(prefix)} THEN '${NHOM_CA.b2b}' WHEN ${dmxExpr(prefix)} THEN '${NHOM_CA.dmx}' WHEN ${prefix}quoc_gia = 'VN' THEN '${NHOM_CA.krf}' ELSE '${NHOM_CA.nuocKhac}' END)`;
}

export interface CaDePhanLoai {
  id: string;
  quoc_gia?: string | null;
  doi_tac?: string | null;
  nhom_yeu_cau?: string | null;
  nhom_kh?: string | null;
  khach_hang?: string | null;
  mo_ta_loi?: string | null;
  loai_yeu_cau?: string | null;
}

const coDmxJs = (v: string | null | undefined) => (v ?? "").replace(/[Đđ]/g, "d").toLowerCase().includes("dmx");

/** Ban JS cua nhomCaExpr (Luy ke tinh trong Worker) - PHAI giu khop tung dieu kien voi ban SQL o tren. */
export function phanLoaiCa(c: CaDePhanLoai): NhomCa {
  const vn = (c.quoc_gia ?? "VN") === "VN";
  if (vn && (/t/i.test(c.id) || /b2b/i.test(c.doi_tac ?? ""))) return NHOM_CA.b2b;
  if (c.nhom_yeu_cau === "XLSC kho ĐMX" || (c.nhom_kh ?? "").includes("ĐMX") || coDmxJs(c.khach_hang) || coDmxJs(c.mo_ta_loi) || coDmxJs(c.loai_yeu_cau)) return NHOM_CA.dmx;
  return vn ? NHOM_CA.krf : NHOM_CA.nuocKhac;
}
