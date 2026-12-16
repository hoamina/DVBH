/**
 * Ten KTV hien thi cua 1 ca (v1.736, chu he thong 2026-12-06) - nguon CHUAN la server (backend/src/lib/ktvHienThi.ts):
 * ca co KTV cap 2 (ktv_trien_khai) khac tram / tai khoan nhan ca -> "<ten chuan KTV cap 2> [<ma tram>]",
 * vd "(hieutx.vthcm) VT Trạm DV Hồ Chí Minh-Trương Xuân Hiếu [bhptdv.mn]" (ma KTV cap 2 tra qua email trong danh ba KTV).
 * API bao cao / danh sach tra san ten ghep trong "ky_thuat_vien"; API tra NGUYEN dong ca (SELECT *) kem truong "ktv_hien_thi".
 * Ham nay: uu tien ktv_hien_thi; dong cu chua co truong do (vd ban luu tam) -> ghep tam tai cho (khong tra duoc ma qua email).
 */
const ma = (s: string): string | null => /^\(([^)]+)\)/.exec(s.trim())?.[1]?.trim() ?? null;
const boEmail = (s: string) => s.replace(/\s*\([^()\s]+@[^()\s]+\)\s*$/, "").trim();

export function ktvHienThi(c: { ky_thuat_vien?: string | null; ktv_trien_khai?: string | null; ktv_hien_thi?: string | null }): string | null {
  if (c.ktv_hien_thi !== undefined) return c.ktv_hien_thi ?? c.ky_thuat_vien ?? null;
  const tk = (c.ktv_trien_khai ?? "").trim();
  const kv = (c.ky_thuat_vien ?? "").trim();
  if (!tk) return c.ky_thuat_vien ?? null;
  if (!kv) return boEmail(tk);
  const maTk = ma(tk);
  const maKv = ma(kv);
  if (tk === kv || (maTk && maKv && maTk === maKv)) return c.ky_thuat_vien ?? null;
  return `${boEmail(tk)} [${maKv ?? kv}]`;
}

/** File tai ve (chu he thong 2026-12-16): cot "KTV triển khai" trong (null / "" / chi khoang trang) -> lay ten tai khoan tram
 * (ky_thuat_vien, "Trạm triển khai"). Chi dung khi GHI FILE - khong doi du lieu hien thi / gui server. */
export function ktvTrienKhaiXuat(r: { ky_thuat_vien?: unknown; ktv_trien_khai?: unknown }): unknown {
  const tk = r.ktv_trien_khai;
  if (tk != null && String(tk).trim() !== "") return tk;
  const tram = r.ky_thuat_vien;
  return tram != null && String(tram).trim() !== "" ? tram : tk;
}
