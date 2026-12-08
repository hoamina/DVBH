import { laCaQlNskx } from "../components/NskxPanel";
import { api } from "../api/client";

/**
 * "Đối tác" chuẩn của ca - CHỐT CHUNG TOÀN HỆ THỐNG (chủ hệ thống 2026-12-08), nơi định nghĩa DUY NHẤT phía frontend.
 *  1. Admin đã sửa tay (bảng case_doi_tac_sua, routes/doiTac.ts) → lấy lựa chọn của Admin (ưu tiên cao nhất).
 *  2. NSKX = đúng điều kiện menu QL NSKX (laCaQlNskx = DK_NSKX backend lib/nskxDatLoi.ts).
 *  3. B2B = luật nhóm ca chung (b2bExpr backend lib/phanLoaiCa.ts): quốc gia VN VÀ (mã ca có chữ T - LIKE không phân biệt hoa thường -
 *     HOẶC đối tác CRM có "B2B").
 *  4. Còn lại "Karofi" (kể cả ca nước ngoài - chủ hệ thống chốt).
 * Đổi luật NSKX / B2B ở backend thì sửa theo ở đây.
 */
export const DOI_TAC_TU_TINH = ["NSKX", "B2B", "Karofi"] as const;
export type DoiTacTuTinh = (typeof DOI_TAC_TU_TINH)[number];

type Row = Record<string, unknown>;
const s = (r: Row, k: string) => (r[k] == null ? null : String(r[k]));

export function doiTacTuTinh(r: Row): DoiTacTuTinh {
  if (laCaQlNskx({ doi_tac: s(r, "doi_tac"), khach_hang: s(r, "khach_hang"), mo_ta_loi: s(r, "mo_ta_loi"), quoc_gia: s(r, "quoc_gia") })) return "NSKX";
  if (s(r, "quoc_gia") === "VN" && (/t/i.test(s(r, "id") ?? "") || /B2B/i.test(s(r, "doi_tac") ?? ""))) return "B2B";
  return "Karofi";
}

/** Đối tác chuẩn: ghi đè của Admin (nếu có) rồi mới tới tự tính. */
export function doiTacChuan(r: Row, ghiDe?: string | null): string {
  return ghiDe || doiTacTuTinh(r);
}

/** Map case_id → đối tác Admin đã sửa tay (dùng khi xuất nhiều ca, vd "Mẫu tính lương"). */
export async function taiGhiDeDoiTac(): Promise<Map<string, string>> {
  const res = await api.get<{ rows: { case_id: string; doi_tac: string }[] }>("/doi-tac/ghi-de");
  return new Map(res.rows.map((x) => [String(x.case_id), x.doi_tac]));
}
