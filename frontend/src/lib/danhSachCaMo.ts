// Nút ‹ › "Ca trước / Ca sau" trong popup chi tiết ca (v1.790).
// Bảng dùng chung (PaginatedTable) ghi lại CÁC DÒNG ĐANG HIỂN THỊ (đã lọc / sắp xếp, trang hiện tại) + dòng vừa bấm
// ngay trước khi gọi onRowClick; App.openCase(id) lấy ra -> tìm trường của dòng bấm có giá trị = id (id / case_id /
// caseId...) -> danh sách mã ca theo đúng thứ tự trên màn. Mở ca từ chỗ khác (tìm nhanh, link, nút lẻ) -> không có danh sách.

type BanGhi = { rows: readonly unknown[]; row: unknown; luc: number };
let banGhi: BanGhi | null = null;

export function ghiDongBam(rows: readonly unknown[], row: unknown) {
  banGhi = { rows, row, luc: Date.now() };
}

const KHOA_UU_TIEN = ["id", "case_id", "caseId", "ma_ca"];

/** Lấy (và xoá) danh sách mã ca vừa ghi, nếu dòng bấm chứa đúng mã `id` và ghi chưa quá 2 giây. Ít hơn 2 ca -> null. */
export function layDanhSachCa(id: string): string[] | null {
  const g = banGhi;
  banGhi = null;
  if (!g || Date.now() - g.luc > 2000 || !g.row || typeof g.row !== "object") return null;
  const dong = g.row as Record<string, unknown>;
  const khoa = KHOA_UU_TIEN.find((k) => dong[k] === id) ?? Object.keys(dong).find((k) => dong[k] === id);
  if (!khoa) return null;
  const ds: string[] = [];
  const daCo = new Set<string>();
  for (const r of g.rows) {
    const v = r && typeof r === "object" ? (r as Record<string, unknown>)[khoa] : null;
    if (typeof v === "string" && v.trim() && !daCo.has(v)) {
      daCo.add(v);
      ds.push(v);
    }
  }
  return ds.length > 1 && daCo.has(id) ? ds : null;
}
