import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";

/**
 * "Nhóm trạm PH" - v1.760 (chủ hệ thống 2026-12-08): cấu hình CHUNG trên server (Settings, backend lib/nhomTramPh.ts), không còn lưu trên
 * trình duyệt. Server ghi thẳng khu vực con (MM-KRF / MM-Brills / Sales team) vào cột khu vực của ca PH; 2 báo cáo gom theo trạm (Tổng quát
 * "Thu gọn theo nhóm PH", Lý do giải trình) dùng cùng danh sách ở đây, nhóm mặc định = "còn lại" của cấu hình.
 */
export interface PhReportGroup { name: string; stations: string[] }
export interface CauHinhNhomPh { khuVucGoc: string; nhom: { ten: string; tram: string[] }[]; conLai: string }
export interface NhomTramPhPayload {
  cau_hinh: CauHinhNhomPh;
  khu_vuc: { khu_vuc: string | null; n: number }[];
  ktv: { ky_thuat_vien: string | null; ktv_trien_khai: string | null; n: number; khu_vuc: string }[];
  cap_nhat: { updated_at: string | null; updated_by: string | null } | null;
}
export const NHOM_TRAM_PH_KEY = ["settings", "nhom-tram-ph"] as const;

export function useNhomTramPh(enabled = true) {
  return useQuery({ queryKey: NHOM_TRAM_PH_KEY, queryFn: () => api.get<NhomTramPhPayload>("/settings/nhom-tram-ph"), staleTime: 5 * 60_000, enabled });
}

/** [nhóm, tên nhóm còn lại]. */
export function usePhReportGroups(): [PhReportGroup[], string] {
  const { data } = useNhomTramPh();
  const cfg = data?.cau_hinh;
  return [cfg?.nhom.map((n) => ({ name: n.ten, stations: n.tram })) ?? [], cfg?.conLai ?? "Sales team"];
}

/** Khớp backend chuanTenKtv: bỏ tiền tố "(mã)", không phân biệt hoa thường / khoảng trắng thừa. */
export function chuanTenKtv(v: string | null | undefined): string {
  return khoaKtv(v).ten;
}

/** BẢN SAO backend lib/nhomTramPh.ts khoaKtv / khopKtv (v1.769): tách {tên, email} ("(mã)" đầu bỏ; email trong "(…@…)" cuối, thiếu ")" vẫn nhận),
 * khớp khi cùng tên hoặc cùng email. Đổi 1 bên phải đổi bên kia. */
export function khoaKtv(v: string | null | undefined): { ten: string; email: string } {
  if (typeof v !== "string") return { ten: "", email: "" };
  let s = v.normalize("NFC").replace(/^\s*\([^)]*\)\s*/, "").trim();
  if (/^[^\s()@]+@[^\s()@]+$/.test(s)) return { ten: "", email: s.toLowerCase() };
  const m = /\(\s*([^()\s]+@[^()\s]+?)\s*\)?\s*$/.exec(s);
  const email = m ? m[1].toLowerCase() : "";
  if (m) s = s.slice(0, m.index);
  return { ten: s.toLowerCase().replace(/\s+/g, " ").trim(), email };
}

export function khopKtv(cauHinh: string | null | undefined, giaTri: string | null | undefined): boolean {
  const a = khoaKtv(cauHinh);
  const b = khoaKtv(giaTri);
  return (!!a.ten && a.ten === b.ten) || (!!a.email && a.email === b.email);
}

export function phGroupForStation(station: string | null | undefined, groups: PhReportGroup[], macDinh = "Sales team"): string {
  return groups.find((g) => g.stations.some((s) => khopKtv(s, station)))?.name ?? macDinh;
}

export function sumReportRows<T extends { nhom: string }>(rows: T[], group: (row: T) => string): T[] {
  const result = new Map<string, T>();
  for (const row of rows) {
    const name = group(row);
    let target = result.get(name);
    if (!target) { target = { nhom: name } as T; result.set(name, target); }
    for (const [key, value] of Object.entries(row)) {
      if (typeof value === "number") (target as Record<string, unknown>)[key] = Number((target as Record<string, unknown>)[key] ?? 0) + value;
    }
  }
  return [...result.values()];
}
