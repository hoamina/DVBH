// Luong "Gui bao hanh linh kien" cua 1 ca tu he suachua (GET /api/cases/:id/sua-chua-timeline ->
// backend/src/lib/suaChuaTimeline.ts -> suachua GET /api/partner/v1/case-timeline). Them 2026-11-06.
// Goi theo yeu cau khi mo ca, khong luu D1. Nhan tieng Viet do suachua tinh san (khong chep state machine).
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { tr } from "../i18n/tr";

export interface SuaChuaPhieuGui {
  id: string;
  trang_thai: string;
  trang_thai_label: string | null;
  ktv: string | null;
  ma_ktv: string | null;
  tao_luc: string | null;
  gui_xe_luc: string | null;
  hinh_thuc_gui: string | null;
  don_vi_van_chuyen: string | null;
  ma_van_don: string | null;
  ma_xe_hoac_tai_xe: string | null;
  kho_nhan: string | null;
  kho_nhan_luc: string | null;
  admin_nhan: string | null;
  admin_nhan_luc: string | null;
  su_co: string | null;
}

export interface SuaChuaPhieuTra {
  id: string;
  trang_thai: string;
  trang_thai_label: string | null;
  loai_doi_tru: string | null;
  ma_don_hang: string | null;
  ma_misa: string | null;
  ma_van_don: string | null;
  danh_gia_ktv: string | null;
  khong_nhan_duoc_ghi_chu: string | null;
  ly_do_tu_choi_kt: string | null;
  tao_luc: string | null;
  cap_nhat: string | null;
}

// Moc luong quy trinh do suachua tinh (lib/partnerCaseFlow.ts ben repo do).
export interface SuaChuaMoc {
  key: string;
  label: string;
  trang_thai: "xong" | "dang" | "chua" | "loi";
  at: string | null;
  nguoi: string | null;
  ghi_chu: string | null;
}

export interface SuaChuaDonVi {
  id: string;
  luong?: SuaChuaMoc[];
  so_thu_tu: number;
  giai_doan: string;
  giai_doan_label: string | null;
  trang_thai: string;
  trang_thai_label: string | null;
  ma_lk_thuc_te: string | null;
  ten_lk_thuc_te: string | null;
  loai_bao_hanh: string | null;
  huong_xu_ly: string | null;
  huong_xu_ly_label: string | null;
  loai_doi_tru: string | null;
  ket_qua: string | null;
  xu_ly_xac: string | null;
  nv_sua_chua: string | null;
  ly_do_tu_choi: string | null;
  ghi_chu_admin: string | null;
  ghi_chu_nv: string | null;
  that_lac: boolean;
  cap_nhat: string | null;
  phieu_tra: SuaChuaPhieuTra | null;
  // Tien do tra xac (suachua v1.169, 2026-11-27) - API cu khong co truong nay.
  xac?: SuaChuaXac;
  // Xac linh kien sau sua chua (de xuat cap LK da xuat) - suachua v1.170.
  xac_sua_chua?: SuaChuaXacSc[];
}

export interface SuaChuaXacSc {
  id: string;
  ma_lk: string | null;
  ten_lk: string | null;
  so_luong: number;
  tt: string | null;
  tt_label: string;
  xuat_luc: string | null;
  xl_luc: string | null;
  xl_ghi_chu: string | null;
  thung: SuaChuaXac["thung"];
}

export interface SuaChuaXac {
  co_xac: boolean;
  xu_ly_xac: string | null;
  // null = cho xu ly xac | trong_thung | da_tra | ngoai | tieu_huy | that_lac | khong_co
  tt: string | null;
  tt_label: string;
  xl_luc: string | null;
  xl_ghi_chu: string | null;
  thung: {
    id: string;
    trang_thai: string; // nhap | cho_ke_toan | da_duyet
    trang_thai_label: string | null;
    doi_tac: string | null;
    ma_eo: string | null;
    tao_luc: string | null;
    gui_kt_luc: string | null;
    kt_luc: string | null;
  } | null;
}

export interface SuaChuaLog {
  at: string | null; // gio VN local "YYYY-MM-DD HH:MM:SS"
  doi_tuong: "phieu_gui" | "phieu_sc" | "phieu_sc_ct" | "phieu_tra";
  ma: string;
  tu: string | null;
  den: string | null;
  nguoi: string | null;
  ghi_chu: string | null;
}

export interface SuaChuaDon {
  id: string;
  case_id?: string | null; // suachua v1.178 - ma ca ghi tren don (don lay kem theo ma_don / goi y cung KTV)
  odoo_id: number | null;
  ma_lk: string | null;
  ten_lk: string | null;
  mo_ta_loi: string | null;
  so_luong_khai: number;
  so_luong_thuc_nhan: number | null;
  ly_do_chenh_lech_sl: string | null;
  loai_doi_tru_de_xuat: string | null;
  nguon_tao: string;
  trang_thai_cha: string;
  trang_thai_cha_label: string | null;
  giai_doan: string | null; // chi co khi don chua tach don vi
  giai_doan_label: string | null;
  tao_luc: string | null;
  luong?: SuaChuaMoc[] | null; // chi co khi don chua tach don vi
  phieu_gui: SuaChuaPhieuGui | null;
  don_vi: SuaChuaDonVi[];
  timeline: SuaChuaLog[];
}

export interface SuaChuaTimelineResult {
  configured: boolean;
  ok: boolean;
  error: string | null;
  don: SuaChuaDon[];
}

export function useSuaChuaTimeline(caseId: string | null | undefined) {
  return useQuery({
    queryKey: ["sua-chua-timeline", caseId],
    queryFn: () => api.get<SuaChuaTimelineResult>(`/cases/${encodeURIComponent(caseId!)}/sua-chua-timeline`),
    enabled: !!caseId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export const SUACHUA_APP_URL = "https://suachua.dichvu3t.workers.dev";

// ---------- Don gui BH "DH-" da tra LK cho KTV chua (2026-11-30, giai trinh thieu LK) ----------
// BAN SAO cua backend lib/suaChuaTimeline.ts donBhNhanHang (backend chan khi luu) - doi 1 ben phai doi ben kia.
export interface DonBhNhanHang {
  boi: "ktv" | "he_thong";
  luc: string | null;
  nguoi: string | null;
}
export function donBhNhanHang(d: SuaChuaDon): DonBhNhanHang | null {
  const dv = d.don_vi ?? [];
  if (!dv.length || !dv.every((u) => u.phieu_tra?.trang_thai === "ktv_da_nhan")) return null;
  const traIds = new Set(dv.map((u) => u.phieu_tra!.id));
  const log = (d.timeline ?? [])
    .filter((l) => l.doi_tuong === "phieu_tra" && traIds.has(l.ma))
    .sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")))[0];
  const heThong = log?.nguoi === "Hệ thống";
  return { boi: heThong ? "he_thong" : "ktv", luc: log?.at ?? null, nguoi: heThong ? null : (log?.nguoi ?? null) };
}
/** 2026-12-03: don gui BH DH- da huy / bi tu choi (thung huy, Admin tu choi / huy bao hanh moi don vi) -> khong dua vao danh sach chon
 * ma don khi giai trinh thieu LK. Don chua tach don vi xet giai_doan; da tach thi MOI don vi deu "ket_thuc_tu_choi". */
export function donBhHuyTuChoi(d: SuaChuaDon): boolean {
  if (d.trang_thai_cha === "huy_thung") return true;
  const dv = d.don_vi ?? [];
  if (!dv.length) return d.giai_doan === "ket_thuc_tu_choi" || d.giai_doan === "thung_da_huy";
  return dv.every((u) => u.trang_thai === "ket_thuc_tu_choi" || u.giai_doan === "ket_thuc_tu_choi");
}
export function donBhNhanHangLabel(n: DonBhNhanHang): string {
  return n.boi === "he_thong" ? tr("Hệ thống tự xác nhận KTV đã nhận") : tr("KTV đã nhận linh kiện trả");
}
