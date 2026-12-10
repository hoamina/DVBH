import { coNhomDvbh, useKhuVucHieuLuc } from "../lib/phamVi";
import { LocTren, LocPhu } from "../components/LocTren";
import { useThangHopLe } from "../lib/thangHopLe";
import { dl } from "../lib/banDichDuLieu";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Tabs } from "../components/ui/Tabs";
import { Btn } from "../components/ui/Btn";
import { Badge, statusTone } from "../components/ui/Badge";
import { Card } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import { Select } from "../components/ui/Select";
import { StatCard } from "../components/ui/StatCard";
import { ImportUploader } from "../components/ImportUploader";
import { ThInfo } from "../components/ui/ThInfo";
import { KhuVucFilterControl } from "../components/KhuVucFilterControl";
import { KtvNameWithPhone, KTV_PHONE_EDIT_ROLES } from "../components/KtvNameWithPhone";
import { PaginatedTable, type Column } from "../components/ui/PaginatedTable";
import { ChartCanvas } from "../components/chart/ChartCanvas";
import { api, buildQuery } from "../api/client";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../auth/AuthContext";
import { LOAI_LOI_META, LOAI_LOI_KEYS, parseLoaiKhaoSat, type LoaiLoi, type ViPhamRow, type KetQuaGoiRow, type LoaiViPhamRow } from "../types";
import { exportRowsToExcel } from "../lib/exportExcel";
import { useExportRunner } from "../hooks/useExportRunner";
import { CASE_FIELD_LABELS } from "../lib/caseFieldLabels";
import { useLocalStorageState } from "../hooks/useLocalStorageState";
import { shortKhuVuc, soSanhNhom, gopTheoKhuVuc } from "../lib/khuVucShortLabel";
import { usePersonDirectory, formatPersonDisplay } from "../lib/personDisplay";

// Khop dung field tra ve tu backend GET /survey?tab=... (xem SELECT trong backend/src/routes/survey.ts) -
// gop ca 2 hinh dang hang co the co (CanKhaoSatRow cho can-khao-sat/qua-han-khao-sat, ViPhamRow cho
// cho-qc/da-xu-ly), du 1 lan xuat chi co 1 trong 2 hinh dang.
const SURVEY_EXPORT_LABELS: Record<string, string> = {
  ...CASE_FIELD_LABELS,
  case_id: "Ca",
  ket_qua_goi_id: "ID cuộc gọi khảo sát",
  loai_loi: "Loại lỗi",
  ket_qua_cap_1: "Kết quả cấp 1",
  chot_bo_cap_2: "Chốt cấp 2",
  nguoi_ghi_nhan: "Người ghi nhận",
  ngay_ghi_nhan: "Ngày ghi nhận",
  nguoi_chot: "Người chốt",
  ngay_chot: "Ngày chốt",
  giai_trinh_ktv_noi_dung: "Giải trình của KTV",
  giai_trinh_ktv_ngay: "Ngày giải trình KTV",
  giai_trinh_gs_noi_dung: "Giải trình của Giám sát",
  giai_trinh_gs_ngay: "Ngày giải trình Giám sát",
  need_loi_120p: "Nghi ngờ lỗi 120 phút",
  need_loi_qua_han_24h: "Nghi ngờ hẹn quá 24h",
  need_loi_lo_ke_hoach: "Nghi ngờ lỡ kế hoạch",
  need_loi_kh_hen_lai: "Nghi ngờ KH hẹn lại",
  trang_thai_goi: "Trạng thái gọi",
  loai_khao_sat: "Loại khảo sát",
  doi_tuong_lien_he: "Đối tượng liên hệ",
  ket_qua_cuoc_goi: "Kết quả cuộc gọi",
  dien_giai: "Diễn giải",
  ghi_chu: "Ghi chú",
  ly_do_that_bai: "Lý do thất bại",
  can_goi_lai: "Cần gọi lại",
  nguoi_thuc_hien: "Người thực hiện",
  ngay_gio_thuc_hien: "Ngày giờ thực hiện",
};

// Khop dung gia tri backend/src/routes/survey.ts POST /calls chap nhan (xem KET_QUA_GOI_OPTIONS
// trong SurveyCallWorkspace.tsx) - lap lai o day thay vi import de tranh vong lap module
// (SurveyCallWorkspace.tsx da import nguoc lai tu file nay).
const KET_QUA_CUOC_GOI_OPTIONS = ["Liên hệ thành công", "Không nghe máy", "Số sai / không liên lạc được", "Không cần khảo sát"];
import { QLDVBH_FILTER_VALUE } from "../constants";
import { createPortal } from "react-dom";
import { SurveyCallWorkspace } from "./SurveyCallWorkspace";
import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { ThanhViec } from "../components/ThanhViec";
import { useSurveyCandidates } from "../hooks/useSurveyCandidates";
import { TinhHuyenFilterControl } from "../components/TinhHuyenFilterControl";
import { useDiaGioiLoc, useOnDiaGioiModeChange, gomTheoDiaGioi, soSanhTen, NHAN_CAP_1, NHAN_CAP_2 } from "../lib/diaGioi";
import { KhaoSatLoaiTruTab } from "../components/KhaoSatLoaiTru";
import { KhaoSatTheoDoiLoaiTruTab } from "../components/KhaoSatTheoDoiLoaiTru";
import { napCacBanDichTieuDe, tr } from "../i18n/tr";

interface FunnelData {
  tongCaMo: number;
  nghiNgo: number;
  khongCanGoi: number;
  daGoi: number;
  quaHanChuaXuLy: number;
  chuaXuLy: number;
  choGoiLai: number;
  conLoiChuaGoi: number;
  viPhamCap1: number;
  qcDaChot: number;
}
interface LeaderboardRow {
  nhom?: string;
  giam_sat_email?: string;
  giam_sat?: string | null;
  so_vi_pham: number;
  tong_ca: number;
  ty_le_vi_pham: number;
}
export interface CanKhaoSatRow {
  id: string;
  khach_hang: string | null;
  khu_vuc: string | null;
  seri_san_pham?: string | null;
  assigned_to: string | null;
  need_loi_120p: number;
  need_loi_qua_han_24h: number;
  need_loi_lo_ke_hoach: number;
  need_loi_kh_hen_lai: number;
  // 1 = nghi ngo loai nay thuoc "Danh sach loai tru" (KTV + nhom loi + khoang ngay) -> khong bat buoc goi, UI lam mo.
  loai_tru_120p?: number;
  loai_tru_qua_han_24h?: number;
  loai_tru_lo_ke_hoach?: number;
  loai_tru_kh_hen_lai?: number;
  trang_thai_goi?: "chua_goi" | "cho_goi_lai" | "con_loi_chua_goi";
  mo_ta_loi?: string | null;
  ky_thuat_vien?: string | null;
  tinh?: string | null;
  quan_huyen?: string | null;
  thoi_gian_cskh_tiep_nhan?: string | null;
  thoi_gian_hen_xu_ly?: string | null;
  thoi_gian_hoan_thanh?: string | null;
  link_crm?: string | null;
  noi_dung_xu_ly?: string | null;
}

interface SurveyBaoCaoRow {
  nhom: string;
  // KTV dang bi "Danh sach loai tru" tai ngay cuoi ky bao cao (backend computeSurveyKhuVucReport, 2026-10-23) - ten KTV de
  // gop dong (Tinh/Tong cong) khong dem trung; "loai_tru" = mo ta trang thai (chi khi nhom theo KTV).
  ktv_loai_tru?: string[];
  so_ktv_loai_tru?: number;
  loai_tru?: string;
  tong_tiep_nhan: number;
  tong_hoan_thanh: number;
  nghi_ngo_120p: number;
  nghi_ngo_24h: number;
  nghi_ngo_lkh: number;
  nghi_ngo_hl: number;
  da_goi_120p: number;
  bo_qua_120p: number;
  thanh_cong_120p: number;
  da_goi_120p_hen_thanh_cong: number;
  da_goi_24h: number;
  bo_qua_24h: number;
  thanh_cong_24h: number;
  da_goi_lkh: number;
  bo_qua_lkh: number;
  thanh_cong_lkh: number;
  da_goi_hl: number;
  bo_qua_hl: number;
  thanh_cong_hl: number;
  vi_pham_120p: number;
  vi_pham_24h: number;
  vi_pham_lkh: number;
  vi_pham_hl: number;
  giai_trinh_ktv: number;
  giai_trinh_gs: number;
  tong_cuoc_goi: number;
  goi_thanh_cong: number;
  tong_nghi_ngo: number;
  tong_vi_pham: number;
  ksnb_chot: number;
  ksnb_bo: number;
  da_khao_sat: number;
  cho_khao_sat: number;
  cho_goi_lai: number;
  con_loi_chua_goi: number;
  khao_sat_that_bai: number;
  cho_khao_sat_lai: number;
  bo_qua_khong_khao_sat: number;
  ty_le_nghi_ngo_120p: number;
  ty_le_nghi_ngo_24h: number;
  ty_le_nghi_ngo_lkh: number;
  ty_le_nghi_ngo_hl: number;
  ty_le_vi_pham_120p: number;
  ty_le_vi_pham_24h: number;
  ty_le_vi_pham_lkh: number;
  ty_le_vi_pham_hl: number;
  ty_le_da_goi_120p: number;
  ty_le_da_goi_24h: number;
  ty_le_da_goi_lkh: number;
  ty_le_da_goi_hl: number;
  ty_le_vi_pham_tren_da_goi_120p: number;
  ty_le_vi_pham_tren_da_goi_24h: number;
  ty_le_vi_pham_tren_da_goi_lkh: number;
  ty_le_vi_pham_tren_da_goi_hl: number;
  ty_le_da_goi_hen_lai_toan_he_thong: number;
  ty_le_ktv_chu_dong_toan_he_thong: number;
  ty_le_goi_thanh_cong: number;
}

const SURVEY_REPORT_DIM_OPTIONS = [
  { value: "khu_vuc", label: tr("Khu vực") },
  { value: "tinh", label: tr("Tỉnh") },
  { value: "ky_thuat_vien", label: "KTV" },
  // 2026-12-05: nhom ca B2B / ĐMX / KRF (luat chung backend lib/phanLoaiCa.ts)
  { value: "nhom_ca", label: tr("Nhóm ca (B2B / ĐMX / KRF)") },
  { value: "khu_vuc_nhom_ca", label: tr("Khu vực × Nhóm ca") },
];

const SURVEY_BAO_CAO_EXPORT_LABELS: Record<string, string> = {
  nhom: "Nhóm",
  tong_tiep_nhan: "Ca CRM mở mới",
  tong_hoan_thanh: "Ca CRM đã đóng",
  so_ktv_loai_tru: "Số KTV đang loại trừ",
  loai_tru: "Trạng thái loại trừ",
  ktv_loai_tru: "KTV đang loại trừ",
  tong_nghi_ngo: "Tổng nghi ngờ",
  tong_vi_pham: "Tổng vi phạm",
  giai_trinh_ktv: "KTV giải trình",
  giai_trinh_gs: "GS giải trình",
  ksnb_chot: "KSNB chốt lỗi",
  ksnb_bo: "KSNB bỏ lỗi",
  da_khao_sat: "Đã khảo sát",
  cho_khao_sat: "Cần gọi",
  cho_goi_lai: "Chờ gọi lại",
  con_loi_chua_goi: "Còn lỗi chưa gọi",
  khao_sat_that_bai: "Khảo sát thất bại",
  cho_khao_sat_lai: "Đang chờ khảo sát lại",
  bo_qua_khong_khao_sat: "Bỏ qua không khảo sát",
  nghi_ngo_120p: "Nghi ngờ 120 phút",
  ty_le_nghi_ngo_120p: "% Nghi ngờ 120 phút",
  bo_qua_120p: "Bỏ qua 120 phút",
  da_goi_120p: "Đã gọi 120 phút",
  ty_le_da_goi_120p: "% Đã gọi 120 phút",
  thanh_cong_120p: "Đã gọi thành công 120 phút",
  da_goi_120p_hen_thanh_cong: "Đã gọi hẹn thành công 120 phút",
  vi_pham_120p: "Vi phạm 120 phút",
  ty_le_vi_pham_120p: "% Vi phạm 120 phút",
  ty_le_vi_pham_tren_da_goi_120p: "% Vi phạm / đã gọi thành công 120 phút",
  nghi_ngo_24h: "Nghi ngờ quá 24h",
  ty_le_nghi_ngo_24h: "% Nghi ngờ quá 24h",
  bo_qua_24h: "Bỏ qua quá 24h",
  da_goi_24h: "Đã gọi quá 24h",
  ty_le_da_goi_24h: "% Đã gọi quá 24h",
  thanh_cong_24h: "Đã gọi thành công quá 24h",
  vi_pham_24h: "Vi phạm quá 24h",
  ty_le_vi_pham_24h: "% Vi phạm quá 24h",
  ty_le_vi_pham_tren_da_goi_24h: "% Vi phạm / đã gọi thành công quá 24h",
  nghi_ngo_lkh: "Nghi ngờ lỡ kế hoạch",
  ty_le_nghi_ngo_lkh: "% Nghi ngờ lỡ kế hoạch",
  bo_qua_lkh: "Bỏ qua lỡ kế hoạch",
  da_goi_lkh: "Đã gọi lỡ kế hoạch",
  ty_le_da_goi_lkh: "% Đã gọi lỡ kế hoạch",
  thanh_cong_lkh: "Đã gọi thành công lỡ kế hoạch",
  vi_pham_lkh: "Vi phạm lỡ kế hoạch",
  ty_le_vi_pham_lkh: "% Vi phạm lỡ kế hoạch",
  ty_le_vi_pham_tren_da_goi_lkh: "% Vi phạm / đã gọi thành công lỡ kế hoạch",
  nghi_ngo_hl: "Nghi ngờ hẹn lại",
  ty_le_nghi_ngo_hl: "% Nghi ngờ hẹn lại",
  bo_qua_hl: "Bỏ qua hẹn lại",
  da_goi_hl: "Đã gọi hẹn lại",
  ty_le_da_goi_hl: "% Đã gọi hẹn lại",
  thanh_cong_hl: "Đã gọi thành công hẹn lại",
  vi_pham_hl: "Vi phạm hẹn lại",
  ty_le_vi_pham_hl: "% Vi phạm hẹn lại",
  ty_le_vi_pham_tren_da_goi_hl: "% Vi phạm / đã gọi thành công hẹn lại",
  ty_le_da_goi_hen_lai_toan_he_thong: "Tỷ lệ % đã gọi hẹn 120'",
  ty_le_ktv_chu_dong_toan_he_thong: "% KTV chủ động 120'",
  tong_cuoc_goi: "Tổng cuộc gọi",
  goi_thanh_cong: "Khảo sát thành công",
  ty_le_goi_thanh_cong: "% Khảo sát thành công",
};

// 3 cot con (Nghi ngo / Da goi / Vi pham) cho 1 nhom loai loi (120p/24h/lo-ke-hoach/hen-lai) trong
// bang "Bao cao khao sat theo khu vuc" - tach rieng tung cot (thay vi gop 1 o nhu truoc) de xep duoi
// 1 tieu de nhom 2 tang (colSpan=3) - xem <thead> cua bang. Mau nen theo loai: Nghi ngo (ocean) / Da
// goi (trung tinh) / Vi pham (coral) - dung nhat quan ca 4 nhom cho de doi chieu ngang qua bang.
function renderNghiNgoTd(count: number, tyLe: number, onClick?: () => void, key?: string) {
  return (
    <td key={key} className="py-2 px-2 text-center bg-[var(--ocean-100)] border-l border-[var(--line)]">
      {onClick ? (
        <button className="font-mono font-semibold text-[var(--ocean-600)] hover:underline" onClick={onClick}>
          {count}
        </button>
      ) : (
        <span className="font-mono font-semibold text-[var(--ocean-600)]">{count}</span>
      )}
      <div className="text-[10px] text-[var(--ocean-600)]">{tyLe}%</div>
    </td>
  );
}
function renderDaGoiTd(count: number, tyLe: number, key?: string) {
  return (
    <td key={key} className="py-2 px-2 text-center bg-slate-50">
      <span className="font-mono font-semibold text-[var(--ink-600)]">{count}</span>
      <div className="text-[10px] text-[var(--ink-400)]">{tyLe}%</div>
    </td>
  );
}
// "Bo qua" (ket_qua_cuoc_goi = "Khong can khao sat") / "Da goi thanh cong" (= "Lien he thanh cong") -
// tach ra tu cot "Da goi" gop truoc do (CHOT 2026-09-14), dat canh nhau trong cung nhom mau trung
// tinh (slate) nhu renderDaGoiTd cho de doi chieu, chi khac sac do phan biet.
function renderBoQuaTd(count: number, key?: string) {
  return (
    <td key={key} className="py-2 px-2 text-center bg-slate-50 text-[var(--ink-400)]">
      <span className="font-mono">{count}</span>
    </td>
  );
}
function renderThanhCongTd(count: number, key?: string) {
  return (
    <td key={key} className="py-2 px-2 text-center bg-teal-50">
      <span className="font-mono font-semibold text-teal-700">{count}</span>
    </td>
  );
}
function renderViPhamTd(count: number, tyLe: number, key?: string) {
  return (
    <td key={key} className="py-2 px-2 text-center bg-[var(--coral-100)]">
      <span className="font-mono font-semibold text-[var(--coral-600)]">{count}</span>
      <div className="text-[10px] text-[var(--coral-600)]">{tyLe}%</div>
    </td>
  );
}


export const FLAG_TO_LOAI: Record<string, LoaiLoi> = {
  need_loi_120p: "Loi 120 phut",
  need_loi_qua_han_24h: "Hen qua 24h",
  need_loi_lo_ke_hoach: "Loi lo ke hoach",
  need_loi_kh_hen_lai: "KH hen lai",
};

const LOAI_TRU_FIELD: Record<string, LoaiLoi> = {
  loai_tru_120p: "Loi 120 phut",
  loai_tru_qua_han_24h: "Hen qua 24h",
  loai_tru_lo_ke_hoach: "Loi lo ke hoach",
  loai_tru_kh_hen_lai: "KH hen lai",
};
/** Cac loai nghi ngo cua ca thuoc "Danh sach loai tru" (2026-10-09) - khong bat buoc goi, hien mo + canh bao. */
export function loaiTruLoaiLoi(row: CanKhaoSatRow): Set<LoaiLoi> {
  return new Set(
    Object.entries(LOAI_TRU_FIELD)
      .filter(([field]) => (row as unknown as Record<string, number | undefined>)[field] === 1)
      .map(([, loai]) => loai),
  );
}
export const LOAI_TRU_CANH_BAO = tr("KTV thuộc Danh sách loại trừ trong khoảng ngày này — nghi ngờ này không cần gọi");

export function neededLoaiLoi(row: CanKhaoSatRow): LoaiLoi[] {
  return Object.entries(FLAG_TO_LOAI)
    .filter(([field]) => (row as unknown as Record<string, number>)[field])
    .map(([, loai]) => loai);
}

const VIEWS = [
  { key: "bao-cao", label: tr("Báo cáo") },
  { key: "danh-sach", label: tr("Danh sách chi tiết") },
  { key: "nhap-excel", label: tr("Nhập Excel") },
  { key: "loai-tru", label: tr("Danh sách loại trừ") },
  { key: "theo-doi-loai-tru", label: tr("Theo dõi KTV loại trừ") },
];

interface ImportViPhamSummary {
  thanhCong: number;
  loi: number;
  boQuaTrung?: number;
  errors: string[];
}

const PAGE_SIZE = 20;

export function SurveyModule({ openCase, headerExtra }: { openCase: (id: string, tab?: string) => void; headerExtra?: HTMLElement | null }) {
  const personDir = usePersonDirectory();
  const [view, setView] = useLocalStorageState("filters:survey-view", "bao-cao");
  const [tab, setTab] = useLocalStorageState("filters:survey-tab", "can-khao-sat");
  const [page, setPage] = useState(1);
  const [localKtvFilter, setLocalKtvFilter] = useState("");
  const [localLoaiLoiFilter, setLocalLoaiLoiFilter] = useState("");
  // Phan loai "Chua goi lan nao" / "Cho goi lai" / "Con loi chua goi" trong tab "Can goi"/"Qua han
  // khao sat" - CHOT 2026-08-22 lan 3, dua tren field trang_thai_goi tra ve tu GET /survey/candidates.
  const [localPhanLoaiFilter, setLocalPhanLoaiFilter] = useState("");
  // CHOT 2026-08-06: doi tu 1 ngay don sang khoang ngay (tu/den) - loc bang so sanh chuoi ISO
  // (YYYY-MM-DD) tren 10 ky tu dau cua truong ngay, dung ca voi truong chi co ngay lan truong co
  // gio (thoi_gian_cskh_tiep_nhan/ngay_ghi_nhan/ngay_gio_thuc_hien).
  const [localNgayTuFilter, setLocalNgayTuFilter] = useState("");
  const [localNgayDenFilter, setLocalNgayDenFilter] = useState("");
  // "Thang" cho 3 tab "cho-qc"/"da-xu-ly"/"vi-pham-da-chot" (them 2026-09-22, yeu cau chu he thong
  // "thieu loc theo thang") - CHI la 1 nut "dat nhanh" ghi vao CHINH localNgayTuFilter/
  // localNgayDenFilter da co san (KHONG them param server rieng) - dung LAI nguyen ven pipeline
  // ngay_tu/ngay_den da duoc chuyen sang loc server-side truoc do (xem chu thich "ma_ca" o tren, tranh
  // lap lai bug LIMIT 200 tung xay ra voi ca "1327339"). Khong dung useLocalStorageState (khac
  // thangDanhSach) - phai reset dong bo voi localNgayTuFilter/Den khi doi tab (xem useEffect ben duoi),
  // 2 gia tri nay luon phai khop nhau tren UI.
  const [localThangViPhamFilter, setLocalThangViPhamFilter] = useState("");
  // CHOT 2026-08-06: loc theo ID ca - dung chung cho CA 5 tab cua "Danh sach chi tiet" (khong rieng
  // 1 tab nao), va "Ket qua cuoc goi" - rieng cho tab "Lich su khao sat" (cac tab khac khong co du
  // lieu nay o dang phang, "cho-qc"/"da-xu-ly" la case_id gop nhieu vi_pham nen khong hop).
  const [localIdFilter, setLocalIdFilter] = useState("");
  // "ma_ca" debounce 500ms (them 2026-09-15, phat hien qua bao cao thuc te ca "1327339"): rieng 3 tab
  // "cho-qc"/"da-xu-ly"/"vi-pham-da-chot" bi LIMIT 200 tren server (xem backend/src/routes/survey.ts),
  // localIdFilter truoc day CHI loc client-side tren 200 dong da tai - 1 ca cu (ngay_ghi_nhan/ngay_chot
  // xa hon 200 dong gan nhat) khong bao gio hien du CO khop dieu kien tab. Debounce roi gui len server
  // qua param "ma_ca" (search that tren toan bo tap khop dieu kien, khong bi LIMIT chan) - localIdFilter
  // (khong debounce) van dung de loc tuc thi tren du lieu da co trong luc cho ket qua server moi ve.
  const [debouncedIdFilter, setDebouncedIdFilter] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedIdFilter(localIdFilter.trim()), 500);
    return () => clearTimeout(t);
  }, [localIdFilter]);
  // CHOT 2026-09-14: "Danh sach da co giai trinh vi pham" - chi ap dung 3 tab "cho-qc"/"da-xu-ly"/
  // "vi-pham-da-chot" (khop dung pham vi coGiaiTrinhSql o backend/src/routes/survey.ts GET "/").
  const [coGiaiTrinhFilter, setCoGiaiTrinhFilter] = useState(false);
  const [localKetQuaFilter, setLocalKetQuaFilter] = useState("");
  const [workspaceInitialAdHocId, setWorkspaceInitialAdHocId] = useState<string | null>(null);

  const [localNguoiGoiFilter, setLocalNguoiGoiFilter] = useState("");
  const [localLoaiKhaoSatFilter, setLocalLoaiKhaoSatFilter] = useState("");

  useEffect(() => {
    setLocalKtvFilter("");
    setLocalLoaiLoiFilter("");
    setLocalNgayTuFilter("");
    setLocalNgayDenFilter("");
    setLocalThangViPhamFilter("");
    setLocalIdFilter("");
    setLocalKetQuaFilter("");
    setLocalNguoiGoiFilter("");
    setLocalLoaiKhaoSatFilter("");
    setPage(1);
  }, [tab, view]);

  // Ngay cuoi cung cua 1 thang "YYYY-MM" (tinh qua "ngay 0 cua thang sau", khong lien quan
  // AGE_ANCHOR/gio VN - day chi la phep tinh lich thuan tuy cho 1 nut dat nhanh UI).
  function lastDayOfMonthStr(thang: string): string {
    const [y, m] = thang.split("-").map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  }
  function applyThangViPham(thang: string) {
    setLocalThangViPhamFilter(thang);
    setLocalNgayTuFilter(thang ? `${thang}-01` : "");
    setLocalNgayDenFilter(thang ? lastDayOfMonthStr(thang) : "");
    setPage(1);
  }

  const [khuVucFilterLuu, setKhuVucFilter] = useLocalStorageState("filters:survey-khu-vuc", "");
  // Nuoc khac VN: "Tất cả DVBH" = "Tất cả khu vực" (lib/phamVi.ts khuVucHieuLuc), gia tri da luu giu nguyen.
  const khuVucFilter = useKhuVucHieuLuc(khuVucFilterLuu);
  // Thang cho "Danh sach chi tiet" (tab can-khao-sat/qua-han-khao-sat) - CHOT 2026-08-02: gioi han
  // theo thoi_gian_cskh_tiep_nhan (thoi diem mo ca), xem GET /survey/candidates. Khong anh huong
  // cho-qc/da-xu-ly (khac nguon du lieu, van khong gioi han thang nhu truoc).
  const [thangDanhSach, setThangDanhSach] = useLocalStorageState("filters:survey-danh-sach-thang", new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 7));
  // Bo loc mo rong cho "Bao cao khao sat theo khu vuc" (Phan C) - tinh/quanHuyen/ktv cung duoc
  // drillDown() set khi bam vao 1 o so trong bang pivot (giong khuVucFilter da co), nen anh huong
  // ca "Danh sach chi tiet" (xem filterParams ben duoi), khong chi rieng bang pivot.
  const [reportDim, setReportDim] = useLocalStorageState("filters:survey-report-dim", "khu_vuc");
  const [tinhFilter, setTinhFilter] = useLocalStorageState("filters:survey-tinh", "");
  const [quanHuyenFilter, setQuanHuyenFilter] = useLocalStorageState("filters:survey-quan-huyen", "");
  // "Địa giới cũ / mới" (2026-10-10): tinh/cap 2 dang chon -> query param "dg_loc" (gia tri tho da khai trien, xem
  // lib/diaGioi.ts). null = dang tai danh sach dia gioi ma co lua chon -> tam hoan cac query tu chay.
  const diaGioi = useDiaGioiLoc();
  const dgLoc = diaGioi.buildDgLoc(tinhFilter ? [tinhFilter] : [], quanHuyenFilter ? [quanHuyenFilter] : []);
  const dgParam = dgLoc ?? undefined;
  useOnDiaGioiModeChange(() => {
    setTinhFilter("");
    setQuanHuyenFilter("");
  });
  const [ktvFilter, setKtvFilter] = useLocalStorageState("filters:survey-ktv", "");
  const [nguoiKhaoSatFilter, setNguoiKhaoSatFilter] = useLocalStorageState("filters:survey-nguoi-khao-sat", "");
  const [thangReport, setThangReport] = useLocalStorageState("filters:survey-thang-report", new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 7));
  const [ngayGoiTuReport, setNgayGoiTuReport] = useLocalStorageState("filters:survey-ngay-goi-tu-report", "");
  const [ngayGoiDenReport, setNgayGoiDenReport] = useLocalStorageState("filters:survey-ngay-goi-den-report", "");
  // CHOT 2026-08-06: "Nguon CRM" - suy tu ky tu dau ID ca (T... = CRM 3T, con lai = CRM KRF), xem
  // nguonCrmClause() trong backend/src/routes/survey.ts.
  const [nguonCrmFilter, setNguonCrmFilter] = useLocalStorageState("filters:survey-nguon-crm", "");
  const auth = useAuth();
  const role = auth.status === "authenticated" ? auth.user.vai_tro : null;
  const myAreas = auth.status === "authenticated" ? auth.user.khu_vuc_phu_trach : [];
  const addToast = useToast();
  const qc = useQueryClient();

  const isQC = role === "QC" || role === "Admin";
  const isLead = role === "TN CSKH" || role === "TBP CSKH" || role === "Admin";
  const canSurvey = ["CSKH", "TN CSKH", "TBP CSKH", "Admin"].includes(role ?? "");
  // CHOT 2026-08-05: Mo quyen xem "Danh sach chi tiet" cho vai tro CSKH theo yeu cau cua chu he thong
  const canViewDanhSach = true;
  // "Nhap Excel" (them 2026-09-22, yeu cau chu he thong) - dung DANH SACH VAI TRO CHO PHEP IMPORT
  // (khac requireRole tren backend routes/importViPham.ts chi de UI/UX, backend van la nguon xac
  // thuc that su) - QC them vao day (khong co trong canSurvey, vi QC khong tu goi khao sat) vi QC
  // cung duoc phep import theo yeu cau.
  const canImportViPham = ["CSKH", "TN CSKH", "TBP CSKH", "Admin", "QC"].includes(role ?? "");
  // "Danh sach loai tru" (2026-10-09): TN CSKH / TBP CSKH quan ly (+Admin) - backend requireRole cung danh sach nay.
  const canLoaiTru = ["TN CSKH", "TBP CSKH", "Admin"].includes(role ?? "");
  const visibleViews = (canViewDanhSach ? VIEWS : VIEWS.filter((v) => v.key !== "danh-sach"))
    .filter((v) => v.key !== "nhap-excel" || canImportViPham)
    .filter((v) => v.key !== "loai-tru" || canLoaiTru);
  const effectiveView = canViewDanhSach ? view : "bao-cao";

  const filterParams = { khu_vuc: khuVucFilter, dg_loc: dgParam, ky_thuat_vien: ktvFilter };

  const { data: monthOptions } = useQuery({
    queryKey: ["dashboard-months"],
    queryFn: () => api.get<{ months: string[] }>("/dashboard/months"),
  });
  // Thang da luu khong co o nuoc dang xem (vd thang cua VN khi xem PH) -> ve thang hien tai / moi nhat (lib/thangHopLe.ts).
  useThangHopLe(thangDanhSach, setThangDanhSach, monthOptions?.months);
  useThangHopLe(thangReport, setThangReport, monthOptions?.months);
  const currentMonth = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 7);
  const danhSachMonthOptions = (monthOptions?.months ?? []).map((m) => ({ value: m, label: m }));
  if (!danhSachMonthOptions.some((o) => o.value === currentMonth)) {
    danhSachMonthOptions.unshift({ value: currentMonth, label: tr("{0} (hiện tại)", currentMonth) });
  }

  // "Can khao sat"/"Qua han khao sat" - CHOT 2026-08-02: doc song tu D1, gioi han theo thang mo ca
  // (xem hooks/useSurveyCandidates.ts + backend/src/routes/survey.ts GET /candidates) - loc
  // khu_vuc/tinh/quan_huyen/ky_thuat_vien da chuyen sang server-side (query param), khong con loc
  // client-side nhu truoc.
  const {
    canKhaoSat: canKhaoSatRows,
    quaHanKhaoSat: quaHanKhaoSatRows,
    refetch: refetchCandidates,
  } = useSurveyCandidates({
    thang: thangDanhSach,
    khuVuc: khuVucFilter,
    dgLoc: dgParam,
    ktv: ktvFilter,
    enabled: view === "danh-sach" && (tab === "can-khao-sat" || tab === "qua-han-khao-sat") && dgLoc !== null,
  });

  // ngay_tu/ngay_den (CHOT 2026-09-04): loc theo v.ngay_ghi_nhan NGAY O SERVER thay vi client-side
  // sau khi ket qua da bi LIMIT 200/5000 - truoc day loc ngay client-side tren tap da cat gay bao
  // thieu dong so voi thuc te khi tong so dong vuot LIMIT (xem backend/src/routes/survey.ts).
  // "ma_ca" (them 2026-09-15) - xem giai thich o debouncedIdFilter phia tren.
  const viPhamListParams = {
    ...filterParams,
    ngay_tu: localNgayTuFilter,
    ngay_den: localNgayDenFilter,
    co_giai_trinh: coGiaiTrinhFilter || undefined,
    ma_ca: debouncedIdFilter || undefined,
  };
  const { data: choQc } = useQuery({
    queryKey: ["survey", "cho-qc", viPhamListParams],
    queryFn: () => api.get<{ rows: ViPhamRow[]; totalCases: number | null }>(`/survey${buildQuery({ tab: "cho-qc", ...viPhamListParams })}`),
    enabled: view === "danh-sach" && tab === "cho-qc" && dgLoc !== null,
  });
  const { data: daXuLy } = useQuery({
    queryKey: ["survey", "da-xu-ly", viPhamListParams],
    queryFn: () => api.get<{ rows: ViPhamRow[]; totalCases: number | null }>(`/survey${buildQuery({ tab: "da-xu-ly", ...viPhamListParams })}`),
    enabled: view === "danh-sach" && tab === "da-xu-ly" && dgLoc !== null,
  });
  // "Vi pham da chot" (CHOT 2026-09-11): tab MOI, CHI vi pham QC da chot=1 (chot_bo_cap_2 = 1) - tach
  // rieng voi "da-xu-ly" (tab do con gom ca ket luan "Khong loi") de xem lai giai trinh KTV/Giam sat
  // song song voi ket qua QC da chot.
  const { data: viPhamDaChot } = useQuery({
    queryKey: ["survey", "vi-pham-da-chot", viPhamListParams],
    queryFn: () => api.get<{ rows: ViPhamRow[]; totalCases: number | null }>(`/survey${buildQuery({ tab: "vi-pham-da-chot", ...viPhamListParams })}`),
    enabled: view === "danh-sach" && tab === "vi-pham-da-chot" && dgLoc !== null,
  });
  // "Lich su khao sat" (CHOT 2026-08-06) - toan bo cuoc goi (ket_qua_goi) trong thang, gioi han
  // giong "Can khao sat"/"Qua han khao sat" (dung chung thangDanhSach) - xem GET /survey/call-history.
  const { data: callHistory } = useQuery({
    queryKey: ["survey", "lich-su-khao-sat", thangDanhSach, filterParams],
    queryFn: () => api.get<{ rows: KetQuaGoiRow[] }>(`/survey/call-history${buildQuery({ thang: thangDanhSach, ...filterParams })}`),
    enabled: view === "danh-sach" && tab === "lich-su-khao-sat",
  });
  const { data: counts } = useQuery({
    queryKey: ["survey-counts", khuVucFilter, thangDanhSach],
    queryFn: () => api.get<Record<string, number>>(`/survey/counts${buildQuery({ khu_vuc: khuVucFilter, thang: thangDanhSach })}`),
  });
  // CHOT 2026-08-20: 5 query cua tab "Bao cao" (baoCaoKhuVuc/funnel/ktvBoard/giamSatBoard/trend) deu
  // "enabled: false" - KHONG tu dong refetch khi doi bo loc/mount, chi chay qua refreshReport() (nut
  // "Cap nhat bao cao", xem ben duoi) - giam so lan goi cac endpoint bao cao dang bi cache mien theo
  // domain "ket_qua_goi" (bump gan nhu lien tuc gio hanh chinh, xem SURVEY_REPORT_DOMAINS o
  // backend/src/routes/survey.ts) thay vi tu dong goi lai moi khi nguoi dung doi Thang/Khu vuc/KTV...
  // 2026-11-07: tab Bao cao KEO 1 LAN - 1 request GET /survey/man-bao-cao thay cho 4 (bao-cao-khu-vuc, vi-pham/funnel, leaderboard KTV +
  // giam sat); server gom doc cache 1 luot D1. Van "enabled: false" + chi chay qua refreshReport() nhu truoc. Key giu tien to
  // "survey-bao-cao-khu-vuc" (cho dang invalidate cu). Funnel bo qua dim/nguoi_khao_sat, leaderboard chi dung thang (server tu lo).
  // v1.772 (loi 10/12: Giam sat "khong thay bao cao khao sat" - phieu / top KTV / bang deu trong, khong bao loi): request gop
  // /survey/man-bao-cao chay 4 phan SONG SONG (bang khu vuc, pheu, top KTV, top Giam sat) - 1 phan loi (D1 qua tai luc cache vua bi xoa
  // boi cuoc goi khao sat) la ca man trong; refetch khong nem loi nen van ghi "Cap nhat lan cuoi". Nay 4 request NOI DUOI qua route le
  // (bang khu vuc truoc), moi phan tu thu lai 3 lan (2/4/8 s), phan nao loi bao rieng "Chua tai duoc · Tai lai". Van enabled: false +
  // chi chay qua refreshReport() nhu truoc (chot 2026-08-20). Key giu tien to "survey-bao-cao-khu-vuc" (cho dang invalidate cu).
  const qsBaoCao = buildQuery({
    dim: reportDim,
    khu_vuc: khuVucFilter,
    dg_loc: dgParam,
    ky_thuat_vien: ktvFilter,
    nguoi_khao_sat: nguoiKhaoSatFilter,
    thang: thangReport,
    ngay_goi_tu: ngayGoiTuReport || undefined,
    ngay_goi_den: ngayGoiDenReport || undefined,
    nguon_crm: nguonCrmFilter || undefined,
  });
  const THU_LAI = { retry: 3, retryDelay: (n: number) => 2000 * 2 ** n, enabled: false } as const;
  const baoCaoQ = useQuery({
    queryKey: ["survey-bao-cao-khu-vuc", "bang", qsBaoCao],
    queryFn: () => api.get<{ rows: SurveyBaoCaoRow[]; thang: string; moc_loai_tru?: string }>(`/survey/bao-cao-khu-vuc${qsBaoCao}`),
    ...THU_LAI,
  });
  const funnelQ = useQuery({
    queryKey: ["survey-bao-cao-khu-vuc", "pheu", qsBaoCao],
    queryFn: () => api.get<FunnelData>(`/vi-pham/funnel${qsBaoCao}`),
    ...THU_LAI,
  });
  const ktvBoardQ = useQuery({
    queryKey: ["survey-bao-cao-khu-vuc", "top-ktv", thangReport],
    queryFn: () => api.get<{ rows: LeaderboardRow[] }>(`/vi-pham/leaderboard${buildQuery({ by: "ktv", thang: thangReport })}`),
    ...THU_LAI,
  });
  const giamSatBoardQ = useQuery({
    queryKey: ["survey-bao-cao-khu-vuc", "top-giam-sat", thangReport],
    queryFn: () => api.get<{ rows: LeaderboardRow[] }>(`/vi-pham/leaderboard${buildQuery({ by: "giam-sat", thang: thangReport })}`),
    ...THU_LAI,
  });
  const baoCaoKhuVuc = baoCaoQ.data;

  // Dong "Tong cong" dau bang "Bao cao khao sat theo khu vuc" - cong don cac cot dem tren cac dong
  // dang hien, roi tinh lai TAT CA cot % tu tong (khong cong trung binh % tung dong) - dung CHINH
  // XAC cong thuc backend/src/routes/survey.ts computeSurveyKhuVucReport() (dong 575-595) de khop
  // dung y nghia tung ty le.
  // Gop nhieu dong bao cao thanh 1 (cong cot dem, tinh lai moi cot %) - dung cho dong "Tong cong" va (2026-10-10) cho
  // cac dong nhom theo Tinh / Quan-Huyen-Xa da gom theo che do "Dia gioi cu / moi".
  function gopDongBaoCao(rows: SurveyBaoCaoRow[], nhom: string): SurveyBaoCaoRow {
    const pctLocal = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
    const sum = (key: keyof SurveyBaoCaoRow) => rows.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
    const tong_tiep_nhan = sum("tong_tiep_nhan");
    const tong_hoan_thanh = sum("tong_hoan_thanh");
    const nghi_ngo_120p = sum("nghi_ngo_120p");
    const nghi_ngo_24h = sum("nghi_ngo_24h");
    const nghi_ngo_lkh = sum("nghi_ngo_lkh");
    const nghi_ngo_hl = sum("nghi_ngo_hl");
    const da_goi_120p = sum("da_goi_120p");
    const bo_qua_120p = sum("bo_qua_120p");
    const thanh_cong_120p = sum("thanh_cong_120p");
    const da_goi_120p_hen_thanh_cong = sum("da_goi_120p_hen_thanh_cong");
    const da_goi_24h = sum("da_goi_24h");
    const bo_qua_24h = sum("bo_qua_24h");
    const thanh_cong_24h = sum("thanh_cong_24h");
    const da_goi_lkh = sum("da_goi_lkh");
    const bo_qua_lkh = sum("bo_qua_lkh");
    const thanh_cong_lkh = sum("thanh_cong_lkh");
    const da_goi_hl = sum("da_goi_hl");
    const bo_qua_hl = sum("bo_qua_hl");
    const thanh_cong_hl = sum("thanh_cong_hl");
    const vi_pham_120p = sum("vi_pham_120p");
    const vi_pham_24h = sum("vi_pham_24h");
    const vi_pham_lkh = sum("vi_pham_lkh");
    const vi_pham_hl = sum("vi_pham_hl");
    const giai_trinh_ktv = sum("giai_trinh_ktv");
    const giai_trinh_gs = sum("giai_trinh_gs");
    const tong_cuoc_goi = sum("tong_cuoc_goi");
    const goi_thanh_cong = sum("goi_thanh_cong");
    const tong_nghi_ngo = sum("tong_nghi_ngo");
    const tong_vi_pham = sum("tong_vi_pham");
    const ksnb_chot = sum("ksnb_chot");
    const ksnb_bo = sum("ksnb_bo");
    const da_khao_sat = sum("da_khao_sat");
    const cho_khao_sat = sum("cho_khao_sat");
    const cho_goi_lai = sum("cho_goi_lai");
    const con_loi_chua_goi = sum("con_loi_chua_goi");
    const khao_sat_that_bai = sum("khao_sat_that_bai");
    const cho_khao_sat_lai = sum("cho_khao_sat_lai");
    const bo_qua_khong_khao_sat = sum("bo_qua_khong_khao_sat");
    // KTV dang loai tru: HOP (khong cong) - 1 KTV lam o nhieu nhom chi dem 1 lan o dong gop.
    const ktv_loai_tru = [...new Set(rows.flatMap((r) => r.ktv_loai_tru ?? []))];
    const row: SurveyBaoCaoRow = {
      nhom,
      ktv_loai_tru,
      so_ktv_loai_tru: ktv_loai_tru.length,
      tong_tiep_nhan,
      tong_hoan_thanh,
      nghi_ngo_120p,
      nghi_ngo_24h,
      nghi_ngo_lkh,
      nghi_ngo_hl,
      da_goi_120p,
      bo_qua_120p,
      thanh_cong_120p,
      da_goi_120p_hen_thanh_cong,
      da_goi_24h,
      bo_qua_24h,
      thanh_cong_24h,
      da_goi_lkh,
      bo_qua_lkh,
      thanh_cong_lkh,
      da_goi_hl,
      bo_qua_hl,
      thanh_cong_hl,
      vi_pham_120p,
      vi_pham_24h,
      vi_pham_lkh,
      vi_pham_hl,
      giai_trinh_ktv,
      giai_trinh_gs,
      tong_cuoc_goi,
      goi_thanh_cong,
      tong_nghi_ngo,
      tong_vi_pham,
      ksnb_chot,
      ksnb_bo,
      da_khao_sat,
      cho_khao_sat,
      cho_goi_lai,
      con_loi_chua_goi,
      khao_sat_that_bai,
      cho_khao_sat_lai,
      bo_qua_khong_khao_sat,
      ty_le_nghi_ngo_120p: pctLocal(nghi_ngo_120p, tong_tiep_nhan),
      ty_le_nghi_ngo_24h: pctLocal(nghi_ngo_24h, tong_tiep_nhan),
      ty_le_nghi_ngo_lkh: pctLocal(nghi_ngo_lkh, tong_tiep_nhan),
      ty_le_nghi_ngo_hl: pctLocal(nghi_ngo_hl, tong_tiep_nhan),
      ty_le_vi_pham_120p: pctLocal(vi_pham_120p, tong_tiep_nhan),
      ty_le_vi_pham_24h: pctLocal(vi_pham_24h, tong_tiep_nhan),
      ty_le_vi_pham_lkh: pctLocal(vi_pham_lkh, tong_tiep_nhan),
      ty_le_vi_pham_hl: pctLocal(vi_pham_hl, tong_tiep_nhan),
      // CHOT 2026-09-04: mau so doi tu tong_tiep_nhan sang nghi_ngo cung nhom (khop fix backend
      // computeSurveyKhuVucReport) - "% Da goi" = trong so ca nghi ngo, bao nhieu % da duoc goi.
      ty_le_da_goi_120p: pctLocal(da_goi_120p, nghi_ngo_120p),
      ty_le_da_goi_24h: pctLocal(da_goi_24h, nghi_ngo_24h),
      ty_le_da_goi_lkh: pctLocal(da_goi_lkh, nghi_ngo_lkh),
      ty_le_da_goi_hl: pctLocal(da_goi_hl, nghi_ngo_hl),
      // CHOT 2026-09-14: mau so doi tu da_goi_X sang thanh_cong_X (khop fix backend).
      ty_le_vi_pham_tren_da_goi_120p: pctLocal(vi_pham_120p, thanh_cong_120p),
      ty_le_vi_pham_tren_da_goi_24h: pctLocal(vi_pham_24h, thanh_cong_24h),
      ty_le_vi_pham_tren_da_goi_lkh: pctLocal(vi_pham_lkh, thanh_cong_lkh),
      ty_le_vi_pham_tren_da_goi_hl: pctLocal(vi_pham_hl, thanh_cong_hl),
      // CHOT 2026-09-27: doi mau so tu da_goi_120p sang da_goi_120p_hen_thanh_cong (khop fix backend).
      ty_le_da_goi_hen_lai_toan_he_thong: pctLocal(tong_tiep_nhan - (nghi_ngo_120p - da_goi_120p_hen_thanh_cong), tong_tiep_nhan),
      ty_le_ktv_chu_dong_toan_he_thong: pctLocal(tong_tiep_nhan - nghi_ngo_120p, tong_tiep_nhan),
      ty_le_goi_thanh_cong: pctLocal(goi_thanh_cong, tong_cuoc_goi),
    };
    return row;
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const baoCaoTotal = useMemo(() => gopDongBaoCao(baoCaoKhuVuc?.rows ?? [], "Tổng cộng"), [baoCaoKhuVuc]);

  // Cot dau tien sap A-Z. Nhom theo Tinh / cap 2: server tra cap tho, gom theo che do "Dia gioi cu / moi" (_dg = gia tri
  // dua vao bo loc khi drill-down).
  const sortedBaoCaoRows: (SurveyBaoCaoRow & { _dg?: string })[] =
    reportDim === "tinh" || reportDim === "quan_huyen"
      ? gomTheoDiaGioi(baoCaoKhuVuc?.rows ?? [], (r) => r.nhom, diaGioi.mode, diaGioi.idx, reportDim === "tinh" ? 1 : 2)
          .map((g) => ({ ...gopDongBaoCao(g.rows, g.label), _dg: g.value }))
          .sort((a, b) => soSanhTen(a.nhom, b.nhom))
      : reportDim === "khu_vuc"
        ? gopTheoKhuVuc(baoCaoKhuVuc?.rows ?? [], (r) => r.nhom, (ds, k) => gopDongBaoCao(ds, k)).map((r) => ({ ...r, _dg: r._kv }))
        : reportDim === "khu_vuc_nhom_ca"
          ? // 2026-12-05: nhom = "<khu vuc>\u001f<nhom ca>" -> gop ma khu vuc la theo tung nhom ca; drill-down loc theo khu vuc.
            [...new Set((baoCaoKhuVuc?.rows ?? []).map((r) => r.nhom.split("\u001f")[1] ?? ""))]
              .flatMap((g) =>
                gopTheoKhuVuc(
                  (baoCaoKhuVuc?.rows ?? []).filter((r) => (r.nhom.split("\u001f")[1] ?? "") === g),
                  (r) => r.nhom.split("\u001f")[0] ?? "",
                  (ds, k) => gopDongBaoCao(ds, `${k}\u001f${g}`),
                ).map((r) => ({ ...r, nhom: `${r.nhom.split("\u001f")[0]}\u001f${g}`, _dg: r._kv })),
              )
              .sort((a, b) => soSanhNhom(a.nhom, b.nhom))
          : [...(baoCaoKhuVuc?.rows ?? [])].sort((a, b) => soSanhNhom(a.nhom, b.nhom));
  // Nhan cot dau bang bao cao: khu vuc rut gon; "khu vuc x nhom ca" hien "MB1 · B2B".
  const nhanNhomBaoCao = (nhom: string) =>
    reportDim === "khu_vuc"
      ? shortKhuVuc(nhom)
      : reportDim === "khu_vuc_nhom_ca"
        ? `${shortKhuVuc(nhom.split("\u001f")[0] ?? "")} · ${nhom.split("\u001f")[1] ?? ""}`
        : nhom;
  const nhanDimBaoCao = (d: string) =>
    d === "tinh" ? NHAN_CAP_1[diaGioi.mode] : d === "quan_huyen" ? NHAN_CAP_2[diaGioi.mode] : SURVEY_REPORT_DIM_OPTIONS.find((o) => o.value === d)?.label ?? "Nhóm";
  const { data: khuVucOptions } = useQuery({
    queryKey: ["dashboard-filters"],
    queryFn: () =>
      api.get<{ khuVuc: string[]; hang: string[]; tinh: string[]; kyThuatVien: string[]; tinhHuyen: Record<string, string[]> }>("/dashboard/filters"),
  });
  const { data: cskhList } = useQuery({
    queryKey: ["cskh-list"],
    queryFn: () => api.get<{ rows: { email: string; ten: string | null }[] }>("/survey/cskh-list"),
    enabled: isLead,
  });
  const funnel = funnelQ.data;
  const ktvBoard = ktvBoardQ.data;
  const giamSatBoard = giamSatBoardQ.data;
  // Luu vao localStorage (khac useState truoc day) de "lan cap nhat gan nhat" SONG QUA moi lan mo
  // lai module (truoc day dung useState nen cu vao lai the "Quan ly khao sat" - remount component -
  // la mat trang thai, useEffect ben duoi lai coi nhu "chua tung tai" va tu dong goi lai ca 4 bao
  // cao, dung ly do nguoi dung phan anh "moi lan vao lai la tu dong dong bo").
  const [reportLastUpdatedIso, setReportLastUpdatedIso] = useLocalStorageState<string | null>("filters:survey-report-last-updated", null);
  const reportLastUpdated = reportLastUpdatedIso ? new Date(reportLastUpdatedIso) : null;
  const [isRefreshingReport, setIsRefreshingReport] = useState(false);
  const reportAutoLoadedRef = useRef(false);
  const REPORT_AUTO_REFRESH_MAX_AGE_MS = 24 * 60 * 60 * 1000;

  // Nut "Cap nhat bao cao" - diem CHINH kich hoat 4 query tren (xem enabled: false o tung query -
  // "Xu huong cuoc goi khao sat" da bo 2026-08-22).
  async function refreshReport() {
    setIsRefreshingReport(true);
    try {
      // Noi duoi: bang khu vuc (chinh) truoc, roi pheu, top KTV, top Giam sat. Chi ghi "Cap nhat lan cuoi" khi bang chinh tai duoc.
      const kq = await baoCaoQ.refetch();
      await funnelQ.refetch();
      await ktvBoardQ.refetch();
      await giamSatBoardQ.refetch();
      if (!kq.isError) setReportLastUpdatedIso(new Date().toISOString());
    } finally {
      setIsRefreshingReport(false);
    }
  }

  // CHOT 2026-08-22 (chu he thong yeu cau): mac dinh KHONG tu dong dong bo khi mo tab "Bao cao" -
  // nguoi dung phai tu bam nut "Cap nhat bao cao". CHI tu dong goi lai khi bao cao da qua CU (>= 1
  // ngay ke tu lan cap nhat gan nhat, hoac chua tung cap nhat lan nao) - "reportAutoLoadedRef" van
  // giu de khong lap lai nhieu lan trong cung 1 lan mount (vd nguoi dung chuyen qua lai giua tab
  // "Danh sach chi tiet" va "Bao cao" nhieu lan).
  //
  // CHOT 2026-08-22 lan 5 (fix bug "thinh thoang bao cao khong hien, phai bam Cap nhat"): "reportLastUpdatedIso"
  // luu trong localStorage nen SONG SOT qua lan reload trang/mo tab moi, nhung du lieu 4 query
  // (baoCaoKhuVuc/funnel/ktvBoard/giamSatBoard) chi nam trong bo nho TanStack Query - MAT HET moi lan
  // reload trang. Truoc day chi xet "isStale" (theo dong ho localStorage) ma khong xet du lieu THUC
  // TE co dang co trong bo nho hay khong - neu lan cap nhat gan nhat < 24h (isStale=false) nhung
  // trang vua duoc mo lai/reload, ca 4 query van "chua tung fetch" (enabled:false) => bao cao trang
  // trong cho toi khi bam nut. Them dieu kien "khong co du lieu that" de bat buoc fetch it nhat 1 lan
  // moi phien trang, khong phu thuoc dong ho stale.
  useEffect(() => {
    if (effectiveView === "bao-cao" && !reportAutoLoadedRef.current) {
      reportAutoLoadedRef.current = true;
      const isStale = !reportLastUpdatedIso || Date.now() - new Date(reportLastUpdatedIso).getTime() >= REPORT_AUTO_REFRESH_MAX_AGE_MS;
      const hasData = !!baoCaoKhuVuc && !!funnel && !!ktvBoard && !!giamSatBoard;
      if (isStale || !hasData) refreshReport();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveView]);

  const groupedViPham = useMemo(() => {
    const list =
      tab === "cho-qc" ? choQc?.rows ?? [] : tab === "vi-pham-da-chot" ? viPhamDaChot?.rows ?? [] : daXuLy?.rows ?? [];
    const g = new Map<string, ViPhamRow[]>();
    for (const v of list) {
      if (!g.has(v.case_id)) g.set(v.case_id, []);
      g.get(v.case_id)!.push(v);
    }
    return Array.from(g.entries()).map(([caseId, vs]) => ({ caseId, vs }));
  }, [tab, choQc, daXuLy, viPhamDaChot]);

  // "Chờ QC chốt cấp 2"/"Đã xử lý" gioi han hien thi 200 dong gan nhat (xem LIMIT trong
  // backend/src/routes/survey.ts) de tranh doc qua nhieu du lieu moi lan mo tab - "totalCases" la
  // tong so ca THAT SU khop bo loc hien tai (khong bi LIMIT), dung de bao cho nguoi dung biet danh
  // sach dang xem chi la 1 phan, tranh hieu lam "chi co bay nhieu do" (CHOT 2026-09-04).
  const viPhamTotalCases =
    tab === "cho-qc" ? choQc?.totalCases : tab === "vi-pham-da-chot" ? viPhamDaChot?.totalCases : tab === "da-xu-ly" ? daXuLy?.totalCases : null;
  const viPhamListTruncated = typeof viPhamTotalCases === "number" && viPhamTotalCases > groupedViPham.length;

  const availableKtvs = useMemo(() => {
    const ktvs = new Set<string>();
    if (tab === "can-khao-sat" || tab === "qua-han-khao-sat") {
      const source = tab === "can-khao-sat" ? canKhaoSatRows : quaHanKhaoSatRows;
      for (const r of source) {
        if (r.ky_thuat_vien) ktvs.add(r.ky_thuat_vien.trim());
      }
    } else if (tab === "lich-su-khao-sat") {
      for (const r of callHistory?.rows ?? []) {
        if (r.ky_thuat_vien) ktvs.add(r.ky_thuat_vien.trim());
      }
    } else {
      const source = groupedViPham;
      for (const { vs } of source) {
        for (const v of vs) {
          if (v.ky_thuat_vien) ktvs.add(v.ky_thuat_vien.trim());
        }
      }
    }
    return Array.from(ktvs).sort((a, b) => a.localeCompare(b, "vi"));
  }, [tab, canKhaoSatRows, quaHanKhaoSatRows, groupedViPham, callHistory]);

  // Danh sach nguoi goi thuc te co trong du lieu thang dang xem (khong phai toan bo CSKH) - dung cho
  // filter "Nguoi goi" o tab "Lich su khao sat", CHOT 2026-08-06.
  const availableNguoiGoi = useMemo(() => {
    const nguoiGoi = new Set<string>();
    for (const r of callHistory?.rows ?? []) {
      if (r.nguoi_thuc_hien) nguoiGoi.add(r.nguoi_thuc_hien);
    }
    return Array.from(nguoiGoi).sort((a, b) => a.localeCompare(b, "vi"));
  }, [callHistory]);

  const filteredRows = useMemo(() => {
    let rows = tab === "can-khao-sat" ? canKhaoSatRows : quaHanKhaoSatRows;
    if (localKtvFilter) {
      rows = rows.filter((r) => r.ky_thuat_vien?.trim() === localKtvFilter.trim());
    }
    if (localLoaiLoiFilter) {
      rows = rows.filter((r) => neededLoaiLoi(r).includes(localLoaiLoiFilter as LoaiLoi));
    }
    if (localPhanLoaiFilter) {
      rows = rows.filter((r) => r.trang_thai_goi === localPhanLoaiFilter);
    }
    if (localNgayTuFilter) {
      rows = rows.filter((r) => r.thoi_gian_cskh_tiep_nhan && r.thoi_gian_cskh_tiep_nhan.slice(0, 10) >= localNgayTuFilter);
    }
    if (localNgayDenFilter) {
      rows = rows.filter((r) => r.thoi_gian_cskh_tiep_nhan && r.thoi_gian_cskh_tiep_nhan.slice(0, 10) <= localNgayDenFilter);
    }
    if (localIdFilter) {
      const q = localIdFilter.trim().toLowerCase();
      rows = rows.filter((r) => r.id.toLowerCase().includes(q) || (r.seri_san_pham ?? "").toLowerCase().includes(q));
    }
    return [...rows].sort((a, b) => {
      const da = a.thoi_gian_cskh_tiep_nhan ? new Date(a.thoi_gian_cskh_tiep_nhan).getTime() : 0;
      const db = b.thoi_gian_cskh_tiep_nhan ? new Date(b.thoi_gian_cskh_tiep_nhan).getTime() : 0;
      if (da !== db) return da - db;
      return a.id.localeCompare(b.id);
    });
  }, [tab, canKhaoSatRows, quaHanKhaoSatRows, localKtvFilter, localLoaiLoiFilter, localPhanLoaiFilter, localNgayTuFilter, localNgayDenFilter, localIdFilter]);

  const filteredGroupedViPham = useMemo(() => {
    let list = groupedViPham;
    if (localKtvFilter) {
      list = list.filter(({ vs }) => vs.some((v) => v.ky_thuat_vien?.trim() === localKtvFilter.trim()));
    }
    if (localLoaiLoiFilter) {
      list = list.filter(({ vs }) => vs.some((v) => v.loai_loi === localLoaiLoiFilter));
    }
    // ngay_tu/ngay_den da loc server-side (xem viPhamListParams) - khong loc lai client-side.
    if (localIdFilter) {
      const q = localIdFilter.trim().toLowerCase();
      list = list.filter(({ caseId, vs }) => caseId.toLowerCase().includes(q) || vs.some((v) => (v.seri_san_pham ?? "").toLowerCase().includes(q)));
    }
    return [...list].sort((a, b) => {
      const da = a.vs[0]?.ngay_ghi_nhan ? new Date(a.vs[0].ngay_ghi_nhan).getTime() : 0;
      const db = b.vs[0]?.ngay_ghi_nhan ? new Date(b.vs[0].ngay_ghi_nhan).getTime() : 0;
      if (da !== db) return da - db;
      return a.caseId.localeCompare(b.caseId);
    });
  }, [groupedViPham, localKtvFilter, localLoaiLoiFilter, localIdFilter]);

  const filteredCallHistory = useMemo(() => {
    let rows = callHistory?.rows ?? [];
    if (localIdFilter) {
      const q = localIdFilter.trim().toLowerCase();
      rows = rows.filter((r) => r.case_id.toLowerCase().includes(q) || (r.seri_san_pham ?? "").toLowerCase().includes(q));
    }
    if (localKtvFilter) {
      rows = rows.filter((r) => r.ky_thuat_vien?.trim() === localKtvFilter.trim());
    }
    if (localKetQuaFilter) {
      rows = rows.filter((r) => r.ket_qua_cuoc_goi === localKetQuaFilter);
    }
    if (localNgayTuFilter) {
      rows = rows.filter((r) => r.ngay_gio_thuc_hien && r.ngay_gio_thuc_hien.slice(0, 10) >= localNgayTuFilter);
    }
    if (localNgayDenFilter) {
      rows = rows.filter((r) => r.ngay_gio_thuc_hien && r.ngay_gio_thuc_hien.slice(0, 10) <= localNgayDenFilter);
    }
    if (localNguoiGoiFilter) {
      rows = rows.filter((r) => r.nguoi_thuc_hien === localNguoiGoiFilter);
    }
    if (localLoaiKhaoSatFilter) {
      rows = rows.filter((r) => parseLoaiKhaoSat(r.loai_khao_sat).includes(localLoaiKhaoSatFilter as LoaiLoi));
    }
    return [...rows].sort((a, b) => new Date(b.ngay_gio_thuc_hien).getTime() - new Date(a.ngay_gio_thuc_hien).getTime());
  }, [callHistory, localIdFilter, localKtvFilter, localKetQuaFilter, localNgayTuFilter, localNgayDenFilter, localNguoiGoiFilter, localLoaiKhaoSatFilter]);

  // Bam vao 1 o so trong bang "Bao cao khao sat theo khu vuc" - gan gia tri dong do vao dung bo loc
  // ung voi reportDim dang chon (giong drillDown trong BacklogModule.tsx), roi chuyen sang Danh
  // sach chi tiet voi tab tuong ung. "nguoiKhaoSatFilter" KHONG tham gia (chi anh huong tu so bang
  // bao cao, khong phai 1 dim de nhom/loc danh sach).
  function drillDown(value: string, targetTab: string) {
    // Danh sach chua co bo loc "Nhóm ca" -> khong mo danh sach (tranh hien ca cua nhom khac).
    if (reportDim === "nhom_ca" || reportDim === "khu_vuc_nhom_ca") return;
    if (reportDim === "khu_vuc") setKhuVucFilter(value);
    else if (reportDim === "tinh") setTinhFilter(value);
    else if (reportDim === "quan_huyen") setQuanHuyenFilter(value);
    else if (reportDim === "ky_thuat_vien") setKtvFilter(value);
    setTab(targetTab);
    setPage(1);
    setView("danh-sach");
  }

  const [assignModal, setAssignModal] = useState<CanKhaoSatRow | null>(null);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);

  // Danh muc "Loai loi vi pham" (migration 0112) - cho QC chon lai loai loi thuc te luc chot cap 2 o
  // tab "Cho QC" (mirror CaseDetail.tsx, cung queryKey "settings-loai-vi-pham" de tan dung cache).
  const { data: loaiViPhamData } = useQuery({
    queryKey: ["settings-loai-vi-pham"],
    queryFn: () => api.get<{ rows: LoaiViPhamRow[] }>("/settings/loai-vi-pham"),
    enabled: isQC,
  });
  const ketQuaCap1OptionsForQc = useMemo(
    () =>
      (loaiViPhamData?.rows ?? [])
        .filter((r) => r.bat_tat)
        .sort((a, b) => a.stt - b.stt)
        .map((r) => ({ value: r.ten_loi, label: dl(r.ten_loi) })),
    [loaiViPhamData],
  );
  // Gia tri QC dang sua tam thoi TRUOC khi bam Chot/Bo, key = vi_pham.id.
  const [qcKetQuaCap1Override, setQcKetQuaCap1Override] = useState<Record<string, string>>({});

  const qcDecide = useMutation({
    mutationFn: ({ id, chot, ket_qua_cap_1 }: { id: string; chot: boolean; ket_qua_cap_1?: string }) =>
      api.patch(`/vi-pham/${id}/cap2`, { chot, ket_qua_cap_1 }),
    onSuccess: (_d, vars) => {
      addToast(vars.chot ? tr("QC đã chốt vi phạm cấp 2 cho {0}", vars.id) : tr("QC đã bỏ vi phạm cấp 2 cho {0}", vars.id));
      setQcKetQuaCap1Override((prev) => {
        const next = { ...prev };
        delete next[vars.id];
        return next;
      });
      qc.invalidateQueries({ queryKey: ["survey"] });
      qc.invalidateQueries({ queryKey: ["survey-counts"] });
    },
  });

  const exportRunner = useExportRunner();
  async function handleExport() {
    if (tab === "can-khao-sat" || tab === "qua-han-khao-sat") {
      const rows = filteredRows.map((r) => ({ ...r, khu_vuc: shortKhuVuc(r.khu_vuc) }));
      await exportRowsToExcel(rows, `khao_sat_${tab}.xlsx`, "Data", SURVEY_EXPORT_LABELS);
      return;
    }
    if (tab === "lich-su-khao-sat") {
      const rows = filteredCallHistory.map((r) => ({ ...r, khu_vuc: shortKhuVuc(r.khu_vuc) }));
      await exportRowsToExcel(rows, `khao_sat_${tab}.xlsx`, "Data", SURVEY_EXPORT_LABELS);
      return;
    }
    // ngay_tu/ngay_den truyen thang xuong server (giong viPhamListParams) - khong loc lai client-side.
    const res = await api.get<{ rows: Record<string, unknown>[] }>(`/survey${buildQuery({ tab, export: true, ...viPhamListParams })}`);
    let rows = res.rows;
    if (localKtvFilter) {
      rows = rows.filter((r) => r.ky_thuat_vien === localKtvFilter);
    }
    if (localLoaiLoiFilter) {
      rows = rows.filter((r) => r.loai_loi === localLoaiLoiFilter);
    }
    rows = rows.map((r) => ({ ...r, khu_vuc: shortKhuVuc(typeof r.khu_vuc === "string" ? r.khu_vuc : null) }));
    await exportRowsToExcel(rows, `khao_sat_${tab}.xlsx`, "Data", SURVEY_EXPORT_LABELS);
  }

  // GĐ3: nút Xuất Excel dùng chung - bản cũ ở thanh lọc nhanh, khung mới lên dải công cụ bảng (congCuTren)
  const nutExcelKs = (
    <Btn variant="ghost" size="sm" onClick={exportRunner.run(handleExport)} disabled={exportRunner.busy}>
      {exportRunner.busy ? tr("⏳ Đang xuất…") : tr("⬇ Xuất Excel")}
    </Btn>
  );

  return (
    <div className="anim-in">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div className="text-sm text-[var(--ink-600)] max-w-2xl">
          {tr("Các ca được hệ thống tự động gắn cờ")} <b>{tr("“nghi ngờ vi phạm – cần khảo sát”")}</b>{tr(". CSKH xác minh thực tế qua điện thoại trước khi kết luận có vi phạm hay không.")}</div>
      </div>

      {/* GĐ3 (v1.710, khung Apple mới): bộ lọc khu vực lên dải 2 (headerExtra); "Vào chế độ gọi" + "Gán CSKH hàng loạt" ở thanh việc đáy. */}
      {(() => {
        const locKhuVuc = (
        <KhuVucFilterControl
          value={khuVucFilter}
          onChange={(v) => {
            setKhuVucFilter(v);
            setPage(1);
          }}
          options={[
            { value: "", label: tr("Tất cả khu vực") },
            ...(coNhomDvbh() ? [{ value: QLDVBH_FILTER_VALUE, label: tr("Tất cả DVBH (MB/MN...)") }] : []),
            ...(khuVucOptions?.khuVuc.map((k) => ({ value: k, label: k })) ?? []),
          ]}
          myAreas={myAreas}
        />
        );
        if (KHUNG_MOI && headerExtra) return createPortal(locKhuVuc, headerExtra);
        return (
          <div className="flex items-center justify-between gap-2 flex-wrap mb-1 mt-2">
            {locKhuVuc}
            {!KHUNG_MOI && canSurvey && (
              <Btn size="sm" onClick={() => setWorkspaceOpen(true)}>
                {tr("🎧 Vào chế độ gọi khảo sát")}</Btn>
            )}
          </div>
        );
      })()}
      {KHUNG_MOI && (canSurvey || effectiveView === "bao-cao" || (isLead && effectiveView === "danh-sach" && tab === "can-khao-sat")) && (
        <ThanhViec
          buoc={visibleViews.find((v) => v.key === effectiveView)?.label ?? tr("Quản lý khảo sát")}
          vaiTro={role ?? undefined}
          moTa={tr("Gọi lần lượt theo hàng đợi — ghi kết quả ngay sau mỗi cuộc")}
          chinh={canSurvey ? { label: tr("🎧 Vào chế độ gọi"), title: tr("🎧 Vào chế độ gọi khảo sát"), onClick: () => setWorkspaceOpen(true) } : null}
          phu={[
            // Đợt E (v1.727): "Cập nhật báo cáo" xuống thanh việc ở tab Báo cáo
            ...(effectiveView === "bao-cao" ? [{ label: isRefreshingReport ? tr("⏳ Đang cập nhật...") : tr("🔄 Cập nhật báo cáo"), onClick: () => { if (!isRefreshingReport) void refreshReport(); } }] : []),
            ...(effectiveView === "danh-sach" && tab === "can-khao-sat" && isLead ? [{ label: tr("⇄ Gán CSKH hàng loạt"), onClick: () => setBulkAssignOpen(true) }] : []),
          ]}
        />
      )}

      <Tabs active={effectiveView} onChange={setView} tabs={visibleViews} lenTren menuNhanh />

      {effectiveView === "bao-cao" ? (
        <div className="mt-4">
          <div className="flex items-center gap-3 mb-4">
            {!KHUNG_MOI && (
            <Btn size="sm" onClick={refreshReport} disabled={isRefreshingReport}>
              {isRefreshingReport ? tr("⏳ Đang cập nhật...") : tr("🔄 Cập nhật báo cáo")}
            </Btn>
            )}
            <span className="text-xs text-[var(--ink-400)]">
              {reportLastUpdated
                ? tr("Cập nhật lần cuối: {0} {1}", reportLastUpdated.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }), reportLastUpdated.toLocaleDateString("vi-VN"))
                : tr("Chưa tải báo cáo")}
            </span>
          </div>
          {/* v1.772: phan nao chua tai duoc -> bao rieng + nut Tai lai (truoc day loi im lang, man trong) */}
          {!isRefreshingReport && (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs" role="status">
              {(
                [
                  [tr("bảng khảo sát"), baoCaoQ],
                  [tr("phễu xử lý vi phạm"), funnelQ],
                  [tr("top KTV"), ktvBoardQ],
                  [tr("top Giám sát"), giamSatBoardQ],
                ] as const
              )
                .filter(([, q]) => q.isError && !q.isFetching)
                .map(([ten, q]) => (
                  <span key={ten} className="inline-flex items-center gap-2 rounded-full bg-[var(--coral-100)] px-3 py-1 text-[var(--coral-600)]">
                    ⚠ {tr("Chưa tải được {0}", ten)}
                    <button type="button" onClick={() => void q.refetch()} className="focus-ring font-semibold underline">
                      {tr("↻ Tải lại")}
                    </button>
                  </span>
                ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
            <Card className="p-4">
              <div className="font-display font-bold text-sm mb-3">
                {tr("Phễu xử lý vi phạm")} <span className="font-normal text-xs text-[var(--ink-400)]">{tr("(tháng")} {thangReport}{tr(", theo thời gian mở ca)")}</span>
              </div>
              <div className="text-xs text-[var(--ink-400)] mb-2">{tr("\"Cần gọi\" = \"Chưa gọi lần nào\" + \"Chờ gọi lại\" (cuộc gọi gần nhất tích \"cần gọi lại\") + \"Còn lỗi chưa gọi\" (đã gọi thành công 1 lỗi nhưng ca còn lỗi khác chưa từng gọi) — 3 nhóm loại trừ nhau, không cộng dồn thêm vào tổng phễu. Ca đã quá hạn 3 ngày không còn tính vào \"Cần gọi\" nữa.")}</div>
              <ChartCanvas
                type="bar"
                data={{
                  labels: [
                    tr("Tổng ca mở trong tháng"),
                    tr("Số ca nghi ngờ"),
                    tr("Ca đã gọi"),
                    tr("Số ca quá hạn chưa xử lý"),
                    tr("Ca không cần gọi"),
                    tr("Cần gọi"),
                    tr("Chờ gọi lại"),
                    tr("Còn lỗi chưa gọi"),
                    tr("Số ca vi phạm (cấp 1)"),
                    tr("Số ca QC đã chốt"),
                  ],
                  datasets: [
                    {
                      label: tr("Số ca"),
                      data: [
                        funnel?.tongCaMo ?? 0,
                        funnel?.nghiNgo ?? 0,
                        funnel?.daGoi ?? 0,
                        funnel?.quaHanChuaXuLy ?? 0,
                        funnel?.khongCanGoi ?? 0,
                        funnel?.chuaXuLy ?? 0,
                        funnel?.choGoiLai ?? 0,
                        funnel?.conLoiChuaGoi ?? 0,
                        funnel?.viPhamCap1 ?? 0,
                        funnel?.qcDaChot ?? 0,
                      ],
                      backgroundColor: ["#6B7280", "#D98A1F", "#1591C9", "#D84C4C", "#159C93", "#B45FBB", "#7C6FCB", "#4E9A8F", "#C2761E", "#2E9E5B"],
                      borderRadius: 6,
                    },
                  ],
                }}
                options={{ indexAxis: "y" as const }}
              />
            </Card>
            <Card className="p-4">
              <div className="font-display font-bold text-sm mb-3">
                {tr("Top 10 KTV nhiều vi phạm đã xác nhận nhất")} <span className="font-normal text-xs text-[var(--ink-400)]">{tr("(tháng")} {thangReport}{tr(", tỷ lệ trên tổng số ca của KTV trong tháng)")}</span>
              </div>
              <ChartCanvas
                type="bar"
                data={{
                  labels: (ktvBoard?.rows ?? []).map((r) => r.nhom ?? "—"),
                  datasets: [{ label: tr("Tỷ lệ vi phạm (%)"), data: (ktvBoard?.rows ?? []).map((r) => r.ty_le_vi_pham), backgroundColor: "#D84C4C", borderRadius: 6 }],
                }}
                options={{
                  indexAxis: "y" as const,
                  plugins: {
                    tooltip: {
                      callbacks: {
                        label: (ctx) => {
                          const r = (ktvBoard?.rows ?? [])[ctx.dataIndex];
                          return `${ctx.formattedValue}% (${r?.so_vi_pham ?? 0}/${r?.tong_ca ?? 0} ca)`;
                        },
                      },
                    },
                  },
                }}
              />
            </Card>
          </div>

          <Card className="p-4 mb-4">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div className="flex items-center gap-1.5">
                <div className="font-display font-bold text-sm">{tr("Báo cáo khảo sát theo khu vực")}</div>
                <span
                  className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[var(--surface-200)] text-[var(--ink-400)] text-[10px] font-bold cursor-help shrink-0"
                  title={[
                    canViewDanhSach ? tr("Bấm vào số \"Nghi ngờ\" để lọc thẳng xuống danh sách chi tiết.") : "",
                    tr("Lưu ý: \"Cần gọi\" chỉ tính ca còn tồn đọng và chưa quá hạn 3 ngày (chưa có kết luận vi phạm, chưa đánh dấu \"không cần gọi lại\") nên luôn ≤ \"Tổng nghi ngờ\" (đếm mọi ca từng bị gắn cờ nghi ngờ, kể cả đã xử lý xong hoặc đã quá hạn) — khác định nghĩa, không phải lỗi tính toán. Ca đã quá hạn 3 ngày không còn tính trong \"Cần gọi\" ở đây — vẫn nằm trong tab \"Quá hạn khảo sát\" riêng ở Danh sách chi tiết."),
                    tr("\"Cần gọi\" = ca chưa gọi lần nào + \"Chờ gọi lại\" (cuộc gọi gần nhất bị tích \"cần gọi lại\" — không bắt máy/sai số) + \"Còn lỗi chưa gọi\" (đã gọi thành công cho (các) lỗi khác nhưng ca vẫn còn 1 lỗi khác chưa từng gọi — ví dụ ca có 3 lỗi, đã gọi xong 2, lỗi thứ 3 chưa đụng tới)."),
                    tr("\"Bỏ qua\" = kết quả cuộc gọi \"Không cần khảo sát\" · \"Đã gọi\" = có kết luận và khác \"Không cần khảo sát\" · \"Đã gọi thành công\" = kết quả cuộc gọi \"Liên hệ thành công\" (áp dụng cho cả 4 nhóm: 120 phút / Quá 24h / Lỡ kế hoạch / Hẹn lại)."),
                    tr("% Nghi ngờ = nghi ngờ / tổng ca mở · % Đã gọi = đã gọi / nghi ngờ · % Vi phạm = vi phạm / đã gọi thành công (áp dụng cho cả 4 nhóm)."),
                  ]
                    .filter(Boolean)
                    .join("\n\n")}
                >
                  ?
                </span>
              </div>
              <Btn
                variant="ghost"
                size="sm"
                onClick={() =>
                  exportRowsToExcel(
                    sortedBaoCaoRows.map((r) => ({
                      ...r,
                      nhom: nhanNhomBaoCao(r.nhom),
                      so_ktv_loai_tru: r.so_ktv_loai_tru ?? 0,
                      loai_tru: r.loai_tru ?? "",
                      ktv_loai_tru: (r.ktv_loai_tru ?? []).join("\n"),
                    })),
                    "bao_cao_khao_sat_khu_vuc.xlsx",
                    "Data",
                    SURVEY_BAO_CAO_EXPORT_LABELS,
                  )
                }
              >
                {tr("⬇ Xuất Excel")}</Btn>
            </div>

            <LocTren className="flex items-center gap-2 flex-wrap mb-3">
              <Select
                value={reportDim}
                onChange={(v) => {
                  setReportDim(v);
                  setPage(1);
                }}
                options={[
                  ...SURVEY_REPORT_DIM_OPTIONS.map((o) => ({ ...o, label: nhanDimBaoCao(o.value) })),
                  ...(tinhFilter ? [{ value: "quan_huyen", label: nhanDimBaoCao("quan_huyen") }] : []),
                ]}
              />
              <LocPhu dangLoc={!!tinhFilter}>
              <TinhHuyenFilterControl
                tinh={tinhFilter}
                quanHuyen={quanHuyenFilter}
                onTinhChange={setTinhFilter}
                onQuanHuyenChange={setQuanHuyenFilter}
              />
              </LocPhu>
              <LocPhu dangLoc={!!ktvFilter}>
              <Select
                value={ktvFilter}
                onChange={setKtvFilter}
                options={[{ value: "", label: tr("Tất cả KTV") }, ...(khuVucOptions?.kyThuatVien ?? []).map((k) => ({ value: k, label: k }))]}
              />
              </LocPhu>
              <LocPhu dangLoc={!!nguonCrmFilter}>
              <Select seg
                value={nguonCrmFilter}
                onChange={(v) => {
                  setNguonCrmFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "", label: tr("Nguồn CRM: Toàn bộ") },
                  { value: "crm_3t", label: "CRM 3T" },
                  { value: "crm_krf", label: "CRM KRF" },
                ]}
              />
              </LocPhu>
              <LocPhu dangLoc={!!nguoiKhaoSatFilter}>
              {isLead && (
                <Select
                  value={nguoiKhaoSatFilter}
                  onChange={setNguoiKhaoSatFilter}
                  options={[{ value: "", label: tr("Tất cả CSKH khảo sát") }, ...(cskhList?.rows ?? []).map((u) => ({ value: u.email, label: u.ten ?? u.email }))]}
                />
              )}
              </LocPhu>
              <input
                type="month"
                value={thangReport}
                onChange={(e) => setThangReport(e.target.value)}
                className="focus-ring border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
              <LocPhu dangLoc={!!ngayGoiTuReport || !!ngayGoiDenReport}>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-xs text-[var(--ink-400)]">{tr("Từ ngày")}</span>
                <input
                  type="date"
                  value={ngayGoiTuReport}
                  onChange={(e) => {
                    setNgayGoiTuReport(e.target.value);
                    setPage(1);
                  }}
                  className="focus-ring border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
                  title={tr("Lọc theo khoảng ngày gọi - từ ngày")}
                />
                <span className="text-xs text-[var(--ink-400)]">{tr("đến")}</span>
                <input
                  type="date"
                  value={ngayGoiDenReport}
                  onChange={(e) => {
                    setNgayGoiDenReport(e.target.value);
                    setPage(1);
                  }}
                  className="focus-ring border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
                  title={tr("Lọc theo khoảng ngày gọi - đến ngày")}
                />
                {(ngayGoiTuReport || ngayGoiDenReport) && (
                  <button
                    type="button"
                    onClick={() => {
                      setNgayGoiTuReport("");
                      setNgayGoiDenReport("");
                      setPage(1);
                    }}
                    className="text-xs text-[var(--ink-400)] hover:text-[var(--ink-600)] whitespace-nowrap"
                    title={tr("Xóa lọc theo ngày")}
                  >
                    {tr("✖ Xóa lọc ngày")}</button>
                )}
              </div>
              </LocPhu>
            </LocTren>

            <div className="overflow-x-auto">
              <table className="dense w-full text-sm">
                <thead>
                  <tr className="text-left text-[var(--ink-400)] text-xs uppercase border-b border-[var(--line)]">
                    <th rowSpan={3} className="py-2 pr-3 align-bottom">{nhanDimBaoCao(reportDim)}</th>
                    <th colSpan={34} className="py-1 px-2 text-center border-l border-[var(--line)] bg-[var(--ocean-50)] text-[var(--ocean-600)]" title="Loc va nhom theo thoi_gian_cskh_tiep_nhan (ngay ca duoc mo)">
                      {tr("Tính toán theo thời gian mở ca")}</th>
                    <th colSpan={5} className="py-1 px-2 text-center border-l border-[var(--line)] bg-slate-100" title="Loc va nhom theo ngay_gio_thuc_hien (ngay CSKH thuc hien cuoc goi)">
                      {tr("Tính theo thời gian gọi")}</th>
                  </tr>
                  <tr className="text-left text-[var(--ink-400)] text-xs uppercase border-b border-[var(--line)]">
                    <th rowSpan={2} className="py-2 pr-3 align-bottom border-l border-[var(--line)]">
                      <ThInfo label={tr("Ca CRM mở mới")} info={tr("Số ca có 'Thời gian CSKH tiếp nhận' (ngày mở ca) nằm trong kỳ lọc.")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("Ca CRM đã đóng")} info={tr("Số ca có 'Thời gian hoàn thành' nằm trong kỳ lọc - khác mốc thời gian với cột 'Ca CRM mở mới' bên cạnh.")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo
                        label={reportDim === "ky_thuat_vien" ? tr("Loại trừ") : tr("KTV đang loại trừ")}
                        info={tr("KTV nằm trong \"Danh sách loại trừ\" tại ngày cuối kỳ báo cáo{0}. Nhóm theo KTV: trạng thái + loại lỗi được loại trừ. Nhóm theo khu vực/tỉnh: số KTV đang loại trừ trong số KTV có ca mở trong kỳ ở nhóm đó (mỗi KTV đếm 1 lần ở dòng Tổng cộng).", baoCaoKhuVuc?.moc_loai_tru ? ` (${baoCaoKhuVuc.moc_loai_tru.split("-").reverse().join("/")})` : "")}
                      />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("% KTV chủ động 120'")} info={tr("(Ca CRM mở mới − Nghi ngờ 120 phút) / Ca CRM mở mới × 100 - tỷ lệ ca KHÔNG bị nghi ngờ lỗi 120 phút.")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo
                        label={tr("Tỷ lệ % đã gọi hẹn 120'")}
                        info={tr("(Ca CRM mở mới − (Nghi ngờ 120 phút − Đã gọi hẹn thành công 120')) / Ca CRM mở mới × 100. 'Đã gọi hẹn thành công' = cuộc gọi kết quả 'Liên hệ thành công' VÀ đã chọn 'Đã hẹn KH'.")}
                      />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom bg-[var(--amber-100)] text-[var(--amber-700)]">
                      <ThInfo label={tr("Cần gọi")} info={tr("Số ca đang cần khảo sát, còn trong hạn xử lý (chưa quá hạn) = 'Chờ gọi lại' + 'Còn lỗi chưa gọi' + chưa gọi lần nào.")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("Chờ gọi lại")} info={tr("Trong số 'Cần gọi': ca có cuộc gọi GẦN NHẤT bị tích 'Cần gọi lại'.")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("Còn lỗi chưa gọi")} info={tr("Trong số 'Cần gọi': ca đã có ít nhất 1 cuộc gọi (cho loại lỗi khác) nhưng còn 1 loại lỗi khác hoàn toàn chưa từng gọi.")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("Tổng nghi ngờ")} info={tr("Tổng 4 cột 'Nghi ngờ' (120 phút + Quá 24h + Lỡ kế hoạch + Hẹn lại).")} />
                    </th>
                    <th colSpan={5} className="py-1 px-2 text-center border-l border-[var(--line)]">{tr("120 phút")}</th>
                    <th colSpan={5} className="py-1 px-2 text-center border-l border-[var(--line)]">{tr("Quá 24h")}</th>
                    <th colSpan={5} className="py-1 px-2 text-center border-l border-[var(--line)]">{tr("Lỡ kế hoạch")}</th>
                    <th colSpan={5} className="py-1 px-2 text-center border-l border-[var(--line)]">{tr("Hẹn lại")}</th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("Tổng vi phạm")} info={tr("Tổng 4 cột 'Vi phạm' (120 phút + Quá 24h + Lỡ kế hoạch + Hẹn lại).")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("KTV giải trình")} info={tr("Trong số vi phạm: có ít nhất 1 bản giải trình do KTV tự gửi qua hệ thống vipham (API).")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("GS giải trình")} info={tr("Trong số vi phạm: có ít nhất 1 bản giải trình do Giám sát nhập tay thay KTV.")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("KSNB chốt lỗi")} info={tr("Số vi phạm đã được KSNB/QC chốt là lỗi thật.")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("KSNB bỏ lỗi")} info={tr("Số vi phạm đã được KSNB/QC chốt bỏ (không tính lỗi).")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom border-l border-[var(--line)]">
                      <ThInfo label={tr("Đã khảo sát")} info={tr("Số ca PHÂN BIỆT có ít nhất 1 cuộc gọi trong kỳ - tính theo ngày THỰC HIỆN cuộc gọi, khác mốc 'mở ca' ở nhóm bên trái.")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("Khảo sát thành công")} info={tr("Số CUỘC GỌI (không phải số ca) có kết quả 'Liên hệ thành công', trên tổng số cuộc gọi trong kỳ (tỷ lệ % kèm theo).")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("Khảo sát thất bại")} info={tr("Số cuộc gọi không thuộc 3 nhóm còn lại: không phải 'Cần gọi lại', không phải 'Không cần khảo sát', không phải 'Liên hệ thành công' (vd Không nghe máy, Số sai...).")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("Đang chờ khảo sát lại")} info={tr("Số cuộc gọi bị CSKH tích 'Cần gọi lại' (chưa kết luận xong).")} />
                    </th>
                    <th rowSpan={2} className="py-2 pr-3 align-bottom">
                      <ThInfo label={tr("Bỏ qua không khảo sát")} info={tr("Số cuộc gọi có kết quả 'Không cần khảo sát'.")} />
                    </th>
                  </tr>
                  <tr className="text-left text-[var(--ink-400)] text-[10px] uppercase border-b border-[var(--line)]">
                    {[0, 1, 2, 3].map((i) => (
                      <Fragment key={i}>
                        <th className="py-1 px-2 text-center border-l border-[var(--line)] bg-[var(--ocean-100)] text-[var(--ocean-600)]">
                          <ThInfo label={tr("Nghi ngờ")} info={tr("Số ca bị hệ thống gắn cờ nghi ngờ lỗi này. Tỷ lệ % kèm theo = trên tổng 'Ca CRM mở mới'.")} />
                        </th>
                        <th className="py-1 px-2 text-center bg-slate-50 text-[var(--ink-400)]">
                          <ThInfo label={tr("Bỏ qua")} info={tr("Trong số nghi ngờ: đã gọi và CSKH kết luận 'Không cần khảo sát'.")} />
                        </th>
                        <th className="py-1 px-2 text-center bg-slate-50">
                          <ThInfo label={tr("Đã gọi")} info={tr("Trong số nghi ngờ: đã gọi và có kết luận (khác 'Không cần khảo sát'). Tỷ lệ % kèm theo = trên tổng số nghi ngờ cùng loại.")} />
                        </th>
                        <th className="py-1 px-2 text-center bg-teal-50 text-teal-700">
                          <ThInfo label={tr("Đã gọi thành công")} info={tr("Trong số đã gọi: kết quả cuộc gọi = 'Liên hệ thành công'.")} />
                        </th>
                        <th className="py-1 px-2 text-center bg-[var(--coral-100)] text-[var(--coral-600)]">
                          <ThInfo label={tr("Vi phạm")} info={tr("Trong số nghi ngờ: đã bị kết luận vi phạm (QC đã chốt lỗi, hoặc CSKH kết luận lỗi mà QC chưa xét). Tỷ lệ % kèm theo = trên số 'Đã gọi thành công' cùng loại.")} />
                        </th>
                      </Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedBaoCaoRows.length > 0 && (
                    <tr className="border-b border-[var(--line)] bg-slate-50 font-bold align-top">
                      <td className="py-2 pr-3">{tr("Tổng cộng")}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.tong_tiep_nhan}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.tong_hoan_thanh}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.so_ktv_loai_tru || ""}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.ty_le_ktv_chu_dong_toan_he_thong}%</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.ty_le_da_goi_hen_lai_toan_he_thong}%</td>
                      <td className="py-2 pr-3 font-mono bg-[var(--amber-100)] text-[var(--amber-700)]">{baoCaoTotal.cho_khao_sat}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.cho_goi_lai}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.con_loi_chua_goi}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.tong_nghi_ngo}</td>
                      {renderNghiNgoTd(baoCaoTotal.nghi_ngo_120p, baoCaoTotal.ty_le_nghi_ngo_120p)}
                      {renderBoQuaTd(baoCaoTotal.bo_qua_120p)}
                      {renderDaGoiTd(baoCaoTotal.da_goi_120p, baoCaoTotal.ty_le_da_goi_120p)}
                      {renderThanhCongTd(baoCaoTotal.thanh_cong_120p)}
                      {renderViPhamTd(baoCaoTotal.vi_pham_120p, baoCaoTotal.ty_le_vi_pham_tren_da_goi_120p)}
                      {renderNghiNgoTd(baoCaoTotal.nghi_ngo_24h, baoCaoTotal.ty_le_nghi_ngo_24h)}
                      {renderBoQuaTd(baoCaoTotal.bo_qua_24h)}
                      {renderDaGoiTd(baoCaoTotal.da_goi_24h, baoCaoTotal.ty_le_da_goi_24h)}
                      {renderThanhCongTd(baoCaoTotal.thanh_cong_24h)}
                      {renderViPhamTd(baoCaoTotal.vi_pham_24h, baoCaoTotal.ty_le_vi_pham_tren_da_goi_24h)}
                      {renderNghiNgoTd(baoCaoTotal.nghi_ngo_lkh, baoCaoTotal.ty_le_nghi_ngo_lkh)}
                      {renderBoQuaTd(baoCaoTotal.bo_qua_lkh)}
                      {renderDaGoiTd(baoCaoTotal.da_goi_lkh, baoCaoTotal.ty_le_da_goi_lkh)}
                      {renderThanhCongTd(baoCaoTotal.thanh_cong_lkh)}
                      {renderViPhamTd(baoCaoTotal.vi_pham_lkh, baoCaoTotal.ty_le_vi_pham_tren_da_goi_lkh)}
                      {renderNghiNgoTd(baoCaoTotal.nghi_ngo_hl, baoCaoTotal.ty_le_nghi_ngo_hl)}
                      {renderBoQuaTd(baoCaoTotal.bo_qua_hl)}
                      {renderDaGoiTd(baoCaoTotal.da_goi_hl, baoCaoTotal.ty_le_da_goi_hl)}
                      {renderThanhCongTd(baoCaoTotal.thanh_cong_hl)}
                      {renderViPhamTd(baoCaoTotal.vi_pham_hl, baoCaoTotal.ty_le_vi_pham_tren_da_goi_hl)}
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.tong_vi_pham}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.giai_trinh_ktv}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.giai_trinh_gs}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.ksnb_chot}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.ksnb_bo}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.da_khao_sat}</td>
                      <td className="py-2 pr-3 font-mono">
                        {baoCaoTotal.goi_thanh_cong}/{baoCaoTotal.tong_cuoc_goi} ({baoCaoTotal.ty_le_goi_thanh_cong}%)
                      </td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.khao_sat_that_bai}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.cho_khao_sat_lai}</td>
                      <td className="py-2 pr-3 font-mono">{baoCaoTotal.bo_qua_khong_khao_sat}</td>
                    </tr>
                  )}
                  {sortedBaoCaoRows.map((r) => (
                    <tr key={r.nhom} className="border-b border-[var(--line)] last:border-0 hover:bg-slate-50 align-top">
                      <td className="py-2 pr-3 font-semibold">{nhanNhomBaoCao(r.nhom)}</td>
                      <td className="py-2 pr-3 font-mono">{r.tong_tiep_nhan}</td>
                      <td className="py-2 pr-3 font-mono">{r.tong_hoan_thanh}</td>
                      <td className="py-2 pr-3 text-xs" title={(r.ktv_loai_tru ?? []).join("\n")}>
                        {reportDim === "ky_thuat_vien" ? (
                          r.loai_tru ? <span className="text-[var(--amber-700)] font-semibold">{r.loai_tru}</span> : ""
                        ) : (
                          <span className="font-mono">{r.so_ktv_loai_tru || ""}</span>
                        )}
                      </td>
                      <td className="py-2 pr-3 font-mono">{r.ty_le_ktv_chu_dong_toan_he_thong}%</td>
                      <td className="py-2 pr-3 font-mono">{r.ty_le_da_goi_hen_lai_toan_he_thong}%</td>
                      <td className="py-2 pr-3 font-mono font-semibold bg-[var(--amber-100)] text-[var(--amber-700)]">
                        {canViewDanhSach ? (
                          <button className="hover:underline" onClick={() => drillDown(r._dg ?? r.nhom, "can-khao-sat")}>
                            {r.cho_khao_sat}
                          </button>
                        ) : (
                          r.cho_khao_sat
                        )}
                      </td>
                      <td className="py-2 pr-3 font-mono">{r.cho_goi_lai}</td>
                      <td className="py-2 pr-3 font-mono">{r.con_loi_chua_goi}</td>
                      <td className="py-2 pr-3 font-mono">{r.tong_nghi_ngo}</td>
                      {renderNghiNgoTd(r.nghi_ngo_120p, r.ty_le_nghi_ngo_120p, canViewDanhSach ? () => drillDown(r._dg ?? r.nhom, "can-khao-sat") : undefined)}
                      {renderBoQuaTd(r.bo_qua_120p)}
                      {renderDaGoiTd(r.da_goi_120p, r.ty_le_da_goi_120p)}
                      {renderThanhCongTd(r.thanh_cong_120p)}
                      {renderViPhamTd(r.vi_pham_120p, r.ty_le_vi_pham_tren_da_goi_120p)}
                      {renderNghiNgoTd(r.nghi_ngo_24h, r.ty_le_nghi_ngo_24h, canViewDanhSach ? () => drillDown(r._dg ?? r.nhom, "can-khao-sat") : undefined)}
                      {renderBoQuaTd(r.bo_qua_24h)}
                      {renderDaGoiTd(r.da_goi_24h, r.ty_le_da_goi_24h)}
                      {renderThanhCongTd(r.thanh_cong_24h)}
                      {renderViPhamTd(r.vi_pham_24h, r.ty_le_vi_pham_tren_da_goi_24h)}
                      {renderNghiNgoTd(r.nghi_ngo_lkh, r.ty_le_nghi_ngo_lkh, canViewDanhSach ? () => drillDown(r._dg ?? r.nhom, "can-khao-sat") : undefined)}
                      {renderBoQuaTd(r.bo_qua_lkh)}
                      {renderDaGoiTd(r.da_goi_lkh, r.ty_le_da_goi_lkh)}
                      {renderThanhCongTd(r.thanh_cong_lkh)}
                      {renderViPhamTd(r.vi_pham_lkh, r.ty_le_vi_pham_tren_da_goi_lkh)}
                      {renderNghiNgoTd(r.nghi_ngo_hl, r.ty_le_nghi_ngo_hl, canViewDanhSach ? () => drillDown(r._dg ?? r.nhom, "can-khao-sat") : undefined)}
                      {renderBoQuaTd(r.bo_qua_hl)}
                      {renderDaGoiTd(r.da_goi_hl, r.ty_le_da_goi_hl)}
                      {renderThanhCongTd(r.thanh_cong_hl)}
                      {renderViPhamTd(r.vi_pham_hl, r.ty_le_vi_pham_tren_da_goi_hl)}
                      <td className="py-2 pr-3 font-mono">{r.tong_vi_pham}</td>
                      <td className="py-2 pr-3 font-mono">{r.giai_trinh_ktv}</td>
                      <td className="py-2 pr-3 font-mono">{r.giai_trinh_gs}</td>
                      <td className="py-2 pr-3 font-mono">{r.ksnb_chot}</td>
                      <td className="py-2 pr-3 font-mono">{r.ksnb_bo}</td>
                      <td className="py-2 pr-3 font-mono">{r.da_khao_sat}</td>
                      <td className="py-2 pr-3 font-mono">
                        {r.goi_thanh_cong}/{r.tong_cuoc_goi} ({r.ty_le_goi_thanh_cong}%)
                      </td>
                      <td className="py-2 pr-3 font-mono">{r.khao_sat_that_bai}</td>
                      <td className="py-2 pr-3 font-mono">{r.cho_khao_sat_lai}</td>
                      <td className="py-2 pr-3 font-mono">{r.bo_qua_khong_khao_sat}</td>
                    </tr>
                  ))}
                  {sortedBaoCaoRows.length === 0 && (
                    <tr>
                      <td colSpan={29} className="py-8 text-center text-[var(--ink-400)] text-sm">
                        {tr("Không có dữ liệu.")}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-4 mb-4">
            <div className="font-display font-bold text-sm mb-3">
              {tr("Top 10 Giám sát nhiều vi phạm đã xác nhận nhất")} <span className="font-normal text-xs text-[var(--ink-400)]">{tr("(tháng")} {thangReport}{tr(", tỷ lệ trên tổng số ca khu vực phụ trách trong tháng)")}</span>
            </div>
            <ChartCanvas
              type="bar"
              data={{
                labels: (giamSatBoard?.rows ?? []).map((r) => r.giam_sat ?? r.giam_sat_email ?? "—"),
                datasets: [{ label: tr("Tỷ lệ vi phạm (%)"), data: (giamSatBoard?.rows ?? []).map((r) => r.ty_le_vi_pham), backgroundColor: "#D98A1F", borderRadius: 6 }],
              }}
              options={{
                indexAxis: "y" as const,
                plugins: {
                  tooltip: {
                    callbacks: {
                      label: (ctx) => {
                        const r = (giamSatBoard?.rows ?? [])[ctx.dataIndex];
                        return `${ctx.formattedValue}% (${r?.so_vi_pham ?? 0}/${r?.tong_ca ?? 0} ca)`;
                      },
                    },
                  },
                },
              }}
            />
          </Card>
        </div>
      ) : effectiveView === "danh-sach" ? (
        <div className="mt-4">
          {(tinhFilter || quanHuyenFilter || ktvFilter) && (
            <div className="text-xs text-[var(--ink-400)] mb-2">
              {tr("Đang lọc thêm:")}{" "}
              {[tinhFilter && tr("Tỉnh \"{0}\"", tinhFilter), quanHuyenFilter && tr("Huyện/Xã \"{0}\"", diaGioi.nhanCap2Cua(tinhFilter, quanHuyenFilter)), ktvFilter && `KTV "${ktvFilter}"`].filter(Boolean).join(", ")}{" "}
              <button
                className="text-[var(--ocean-600)] underline"
                onClick={() => {
                  setTinhFilter("");
                  setQuanHuyenFilter("");
                  setKtvFilter("");
                  setPage(1);
                }}
              >
                {tr("Xóa bộ lọc")}</button>
            </div>
          )}
          <Tabs
            active={tab}
            onChange={(k) => {
              setTab(k);
              setPage(1);
            }}
            tabs={[
              { key: "can-khao-sat", label: tr("Cần gọi"), count: counts?.["can-khao-sat"] },
              { key: "qua-han-khao-sat", label: tr("Quá hạn khảo sát"), count: counts?.["qua-han-khao-sat"] },
              { key: "cho-qc", label: tr("Chờ QC chốt cấp 2"), count: counts?.["cho-qc"] },
              { key: "vi-pham-da-chot", label: tr("Vi phạm đã chốt"), count: counts?.["vi-pham-da-chot"] },
              { key: "da-xu-ly", label: tr("Đã xử lý xong") },
              { key: "lich-su-khao-sat", label: tr("Lịch sử khảo sát") },
            ]}
          />

          {bulkAssignOpen && <BulkAssignModal onClose={() => setBulkAssignOpen(false)} canKhaoSatRows={canKhaoSatRows} onDataChanged={refetchCandidates} />}

          <LocTren className="flex items-center gap-4 mb-3 flex-wrap bg-slate-50 p-2.5 rounded-lg border border-[var(--line)]">
            {(tab === "can-khao-sat" || tab === "qua-han-khao-sat" || tab === "lich-su-khao-sat") && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--ink-600)]">{tr("Tháng:")}</span>
                <Select value={thangDanhSach} onChange={(v) => { setThangDanhSach(v); setPage(1); }} options={danhSachMonthOptions} />
              </div>
            )}

            {(tab === "cho-qc" || tab === "da-xu-ly" || tab === "vi-pham-da-chot") && (
              <div className="flex items-center gap-1.5">
                {/* Nut "dat nhanh" ghi thang vao localNgayTuFilter/localNgayDenFilter (xem
                    applyThangViPham) - KHONG phai 1 filter rieng, van dung chung o vao/den ben duoi
                    nen nguoi dung van chinh tay them duoc sau khi chon thang. */}
                <span className="text-xs font-semibold text-[var(--ink-600)]">{tr("Tháng:")}</span>
                <Select
                  value={localThangViPhamFilter}
                  onChange={applyThangViPham}
                  options={[{ value: "", label: tr("Tất cả các tháng") }, ...danhSachMonthOptions]}
                />
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[var(--ink-600)]">ID/Serial:</span>
              <input
                type="text"
                value={localIdFilter}
                onChange={(e) => { setLocalIdFilter(e.target.value); setPage(1); }}
                placeholder={tr("Nhập ID/Serial...")}
                className="px-2 py-1 text-xs border border-[var(--line)] rounded bg-white text-[var(--ink-800)] w-32 focus:outline-none focus:border-[var(--ocean-500)]"
              />
            </div>

            <LocPhu dangLoc={!!localKtvFilter}>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[var(--ink-600)]">{tr("KTV trong danh sách:")}</span>
              <Select
                value={localKtvFilter}
                onChange={(v) => { setLocalKtvFilter(v); setPage(1); }}
                options={[
                  { value: "", label: tr("Tất cả KTV") },
                  ...availableKtvs.map((k) => ({ value: k, label: k }))
                ]}
              />
            </div>
            </LocPhu>

            <LocPhu dangLoc={!!localLoaiLoiFilter}>
            {tab !== "lich-su-khao-sat" && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--ink-600)]">{tr("Loại lỗi nghi ngờ:")}</span>
                <Select
                  value={localLoaiLoiFilter}
                  onChange={(v) => { setLocalLoaiLoiFilter(v); setPage(1); }}
                  options={[
                    { value: "", label: tr("Tất cả lỗi") },
                    ...LOAI_LOI_KEYS.map((k) => ({ value: k, label: LOAI_LOI_META[k].label }))
                  ]}
                />
              </div>
            )}
            </LocPhu>

            <LocPhu dangLoc={coGiaiTrinhFilter}>
            {(tab === "cho-qc" || tab === "da-xu-ly" || tab === "vi-pham-da-chot") && (
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-600)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={coGiaiTrinhFilter}
                  onChange={(e) => { setCoGiaiTrinhFilter(e.target.checked); setPage(1); }}
                />
                {tr("Danh sách đã có giải trình vi phạm")}</label>
            )}
            </LocPhu>

            <LocPhu dangLoc={!!localPhanLoaiFilter}>
            {(tab === "can-khao-sat" || tab === "qua-han-khao-sat") && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--ink-600)]">{tr("Phân loại:")}</span>
                <Select
                  value={localPhanLoaiFilter}
                  onChange={(v) => { setLocalPhanLoaiFilter(v); setPage(1); }}
                  options={[
                    { value: "", label: tr("Tất cả") },
                    { value: "chua_goi", label: tr("Chưa gọi lần nào") },
                    { value: "cho_goi_lai", label: tr("Chờ gọi lại") },
                    { value: "con_loi_chua_goi", label: tr("Còn lỗi chưa gọi") },
                  ]}
                />
              </div>
            )}
            </LocPhu>

            <LocPhu dangLoc={!!localKetQuaFilter}>
            {tab === "lich-su-khao-sat" && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--ink-600)]">{tr("Kết quả cuộc gọi:")}</span>
                <Select
                  value={localKetQuaFilter}
                  onChange={(v) => { setLocalKetQuaFilter(v); setPage(1); }}
                  options={[
                    { value: "", label: tr("Tất cả kết quả") },
                    ...KET_QUA_CUOC_GOI_OPTIONS.map((k) => ({ value: k, label: k }))
                  ]}
                />
              </div>
            )}
            </LocPhu>

            <LocPhu dangLoc={!!localNguoiGoiFilter}>
            {tab === "lich-su-khao-sat" && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--ink-600)]">{tr("Người gọi:")}</span>
                <Select
                  value={localNguoiGoiFilter}
                  onChange={(v) => { setLocalNguoiGoiFilter(v); setPage(1); }}
                  options={[
                    { value: "", label: tr("Tất cả người gọi") },
                    ...availableNguoiGoi.map((k) => ({ value: k, label: k }))
                  ]}
                />
              </div>
            )}
            </LocPhu>

            <LocPhu dangLoc={!!localLoaiKhaoSatFilter}>
            {tab === "lich-su-khao-sat" && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--ink-600)]">{tr("Loại khảo sát:")}</span>
                <Select
                  value={localLoaiKhaoSatFilter}
                  onChange={(v) => { setLocalLoaiKhaoSatFilter(v); setPage(1); }}
                  options={[
                    { value: "", label: tr("Tất cả loại") },
                    ...LOAI_LOI_KEYS.map((k) => ({ value: k, label: LOAI_LOI_META[k].label }))
                  ]}
                />
              </div>
            )}
            </LocPhu>

            <LocPhu dangLoc={!!localNgayTuFilter || !!localNgayDenFilter}>
            <div className="flex items-center gap-1.5">
              {/* CHOT 2026-08-05: 1 filter dung chung nhung loc theo 2 truong KHAC NHAU tuy tab (xem
                  filteredRows/filteredGroupedViPham/filteredCallHistory ben tren) - "Can khao sat"/
                  "Qua han khao sat" chua co cuoc goi nao nen loc theo thoi_gian_cskh_tiep_nhan (ngay
                  mo ca), con cac tab con lai da co ket qua goi nen loc theo ngay goi thuc te - nhan
                  phai doi theo tab de dung y nghia, tranh nham la "ngay tao ca". */}
              <span className="text-xs font-semibold text-[var(--ink-600)]">{tab === "can-khao-sat" || tab === "qua-han-khao-sat" ? tr("Ngày tạo nghi vấn:") : tr("Ngày gọi:")}</span>
              <span className="text-xs text-[var(--ink-400)]">{tr("Từ")}</span>
              <input
                type="date"
                value={localNgayTuFilter}
                onChange={(e) => { setLocalNgayTuFilter(e.target.value); setPage(1); }}
                className="px-2 py-1 text-xs border border-[var(--line)] rounded bg-white text-[var(--ink-800)] focus:outline-none focus:border-[var(--ocean-500)]"
              />
              <span className="text-xs text-[var(--ink-400)]">{tr("đến")}</span>
              <input
                type="date"
                value={localNgayDenFilter}
                onChange={(e) => { setLocalNgayDenFilter(e.target.value); setPage(1); }}
                className="px-2 py-1 text-xs border border-[var(--line)] rounded bg-white text-[var(--ink-800)] focus:outline-none focus:border-[var(--ocean-500)]"
              />
            </div>
            </LocPhu>

            {(localKtvFilter || localLoaiLoiFilter || localPhanLoaiFilter || localNgayTuFilter || localNgayDenFilter || localThangViPhamFilter || localIdFilter || localKetQuaFilter || localNguoiGoiFilter || localLoaiKhaoSatFilter || coGiaiTrinhFilter) && (
              <button
                className="text-xs text-[var(--ocean-600)] hover:underline ml-auto font-medium"
                onClick={() => {
                  setLocalKtvFilter("");
                  setLocalLoaiLoiFilter("");
                  setLocalPhanLoaiFilter("");
                  setLocalNgayTuFilter("");
                  setLocalNgayDenFilter("");
                  setLocalThangViPhamFilter("");
                  setLocalIdFilter("");
                  setLocalKetQuaFilter("");
                  setLocalNguoiGoiFilter("");
                  setLocalLoaiKhaoSatFilter("");
                  setCoGiaiTrinhFilter(false);
                  setPage(1);
                }}
              >
                {tr("Xóa lọc nhanh")}</button>
            )}

            <div className="flex items-center gap-2 ml-auto">
              {!KHUNG_MOI && tab === "can-khao-sat" && isLead && (
                <Btn variant="ghost" size="sm" onClick={() => setBulkAssignOpen(true)}>
                  {tr("⇄ Gán CSKH hàng loạt")}</Btn>
              )}
              {!KHUNG_MOI && nutExcelKs}
            </div>
          </LocTren>
          {tab === "qua-han-khao-sat" && (
            <div className="text-xs text-[var(--ink-400)] mb-2">{tr("Ca đã hoàn thành quá 3 ngày mà chưa khảo sát — có thể gọi hoặc bỏ qua nếu đã quá muộn.")}</div>
          )}

          {(tab === "can-khao-sat" || tab === "qua-han-khao-sat") &&
            (() => {
              const fullRows = filteredRows;
              const columns: Column<CanKhaoSatRow>[] = [
                { key: "id", header: "Ca", render: (row) => (
                  <span className="font-mono text-[var(--ocean-600)] font-semibold cursor-pointer" onClick={() => openCase(row.id, "vi-pham")}>
                    {row.id}
                  </span>
                ) },
                { key: "khach_hang", header: tr("Khách hàng"), render: (row) => row.khach_hang },
                { key: "ky_thuat_vien", header: tr("Kỹ thuật viên"), render: (row) => <span className="text-xs"><KtvNameWithPhone kyThuatVien={row.ky_thuat_vien} canEdit={!!role && KTV_PHONE_EDIT_ROLES.includes(role)} /></span> },
                { key: "loai_loi", header: tr("Loại lỗi nghi ngờ"), render: (row) => (
                  <div className="flex flex-wrap gap-1">
                    {neededLoaiLoi(row).map((loai) =>
                      loaiTruLoaiLoi(row).has(loai) ? (
                        <span key={loai} title={LOAI_TRU_CANH_BAO} className="opacity-50 line-through">
                          <Badge tone="gray">{LOAI_LOI_META[loai].short}  {tr("· loại trừ")}</Badge>
                        </span>
                      ) : (
                        <Badge key={loai} tone="ocean">
                          {LOAI_LOI_META[loai].short}
                        </Badge>
                      ),
                    )}
                  </div>
                ) },
                { key: "trang_thai_goi", header: tr("Trạng thái"), render: (row) => (
                  row.trang_thai_goi === "cho_goi_lai" ? <Badge tone="amber">{tr("Chờ gọi lại")}</Badge> :
                  row.trang_thai_goi === "con_loi_chua_goi" ? <Badge tone="ocean">{tr("Còn lỗi chưa gọi")}</Badge> :
                  <Badge tone="gray">{tr("Chưa gọi lần nào")}</Badge>
                ) },
                { key: "assigned_to", header: tr("Phân công"), render: (row) => <span className="text-xs">{row.assigned_to || <span className="italic text-[var(--ink-400)]">{tr("Chưa phân công")}</span>}</span> },
                { key: "khu_vuc", header: tr("Khu vực"), render: (row) => shortKhuVuc(row.khu_vuc) },
                {
                  key: "action",
                  header: "",
                  className: "text-right whitespace-nowrap",
                  render: (row) => {
                    const hasAction = canSurvey || isLead;
                    if (!hasAction) return null;
                    return (
                      <div className="flex gap-1.5 justify-end">
                        {canSurvey && (
                          <Btn
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              setWorkspaceInitialAdHocId(row.id);
                              setWorkspaceOpen(true);
                            }}
                          >
                            {tr("☎ Báo cáo cuộc gọi")}</Btn>
                        )}
                        {isLead && (
                          <Btn size="sm" variant="ghost" onClick={() => setAssignModal(row)}>
                            {tr("Phân công")}</Btn>
                        )}
                      </div>
                    );
                  },
                },
              ];
              return (
                <PaginatedTable
                  columns={columns}
                  rows={fullRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
                  isLoading={false}
                  isError={false}
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={fullRows.length}
                  onPageChange={setPage}
                  rowKey={(row) => row.id}
                  emptyText={tr("Không có mục nào.")}
                  storageKey="survey-can-khao-sat"
                  congCuTren={KHUNG_MOI ? nutExcelKs : undefined}
                />
              );
            })()}

          {(tab === "cho-qc" || tab === "da-xu-ly" || tab === "vi-pham-da-chot") &&
            (() => {
              // "Giai trinh cua KTV"/"Giai trinh cua Giam sat" (CHOT 2026-09-11, mo rong sang "da-xu-ly"
              // 2026-09-14 de khop filter "co_giai_trinh" moi - backend gio tra 4 cot giai_trinh_* cho
              // CA 3 tab, xem giaiTrinhCols trong backend/src/routes/survey.ts). "Ket qua QC chot" GIU
              // RIENG chi "cho-qc"/"vi-pham-da-chot" - "da-xu-ly" gom ca ket luan "Khong loi" (khong
              // qua QC) nen nhan "Chờ QC" cua cot do se gay hieu nham cho nhung dong nay.
              const showGiaiTrinhCols = tab === "cho-qc" || tab === "da-xu-ly" || tab === "vi-pham-da-chot";
              const showKetQuaQcChotCol = tab === "cho-qc" || tab === "vi-pham-da-chot";
              const giaiTrinhCol = (field: "ktv" | "gs"): Column<(typeof groupedViPham)[number]> => ({
                key: `giai_trinh_${field}`,
                header: field === "ktv" ? tr("Giải trình của KTV") : tr("Giải trình của Giám sát"),
                render: ({ vs }) => (
                  <div className="flex flex-col gap-0.5 max-w-[220px]">
                    {vs.map((v) => {
                      const noiDung = field === "ktv" ? v.giai_trinh_ktv_noi_dung : v.giai_trinh_gs_noi_dung;
                      const ngay = field === "ktv" ? v.giai_trinh_ktv_ngay : v.giai_trinh_gs_ngay;
                      if (!noiDung) return <span key={v.id} className="text-xs text-[var(--ink-300)] italic">{tr("Chưa có")}</span>;
                      const rutGon = noiDung.length > 40 ? `${noiDung.slice(0, 40)}…` : noiDung;
                      return (
                        <div key={v.id} className="text-xs truncate" title={noiDung}>
                          {rutGon}
                          {ngay && <span className="text-[var(--ink-400)]"> ({ngay.slice(0, 10)})</span>}
                        </div>
                      );
                    })}
                  </div>
                ),
              });
              const ketQuaQcChotCol: Column<(typeof groupedViPham)[number]> = {
                key: "ket_qua_qc_chot",
                header: tr("Kết quả QC chốt"),
                render: ({ vs }) => (
                  <div className="flex flex-wrap gap-1">
                    {vs.map((v) => (
                      <Badge key={v.id} tone={statusTone(v.chot_bo_cap_2 !== null ? (v.chot_bo_cap_2 ? tr("đã xác nhận") : tr("Không vi phạm")) : tr("chờ QC"))}>
                        {v.chot_bo_cap_2 !== null ? (v.chot_bo_cap_2 ? tr("Đã xác nhận") : tr("Không vi phạm")) : tr("Chờ QC")}
                      </Badge>
                    ))}
                  </div>
                ),
              };
              const columns: Column<(typeof groupedViPham)[number]>[] = [
                {
                  key: "caseId",
                  header: "Ca",
                  render: ({ caseId }) => (
                    <span className="font-mono text-[var(--ocean-600)] font-semibold cursor-pointer" onClick={() => openCase(caseId, "vi-pham")}>
                      #{caseId}
                    </span>
                  ),
                },
                {
                  key: "khach_hang",
                  header: tr("Khách hàng"),
                  render: ({ vs }) => vs[0].khach_hang,
                },
                {
                  key: "ky_thuat_vien",
                  header: tr("Kỹ thuật viên"),
                  render: ({ vs }) => <span className="text-xs"><KtvNameWithPhone kyThuatVien={vs[0].ky_thuat_vien} canEdit={!!role && KTV_PHONE_EDIT_ROLES.includes(role)} /></span>,
                },
                {
                  key: "ket_qua",
                  header: tr("Kết quả khảo sát"),
                  render: ({ vs }) => (
                    <div className="flex flex-wrap gap-1.5">
                      {vs.map((v) => {
                        // "Khong loi" (CHOT 2026-09-14, xem CaseDetail.tsx cung fix): da tinh la
                        // "khong vi pham" mac dinh, khong con "cho QC" - cot nay xuat hien o CA tab
                        // "da-xu-ly" (backend cho phep ket_qua_cap_1='Khong loi' vao tab do), khac
                        // ketQuaQcChotCol o tren (chi cho-qc/vi-pham-da-chot, khong bao gio gap Khong loi).
                        const trangThai = v.chot_bo_cap_2 !== null ? (v.chot_bo_cap_2 ? tr("đã xác nhận") : tr("Không vi phạm")) : v.ket_qua_cap_1 === "Khong loi" ? tr("Không vi phạm") : tr("chờ QC");
                        // Tab "cho-qc" (QC dang xu ly, chua chot/bo): cho sua lai loai loi thuc te
                        // truoc khi bam Chot/Bo (migration 0112, CHOT 2026-09-16) - xem CaseDetail.tsx
                        // cung tinh nang nay o popup chi tiet ca.
                        if (tab === "cho-qc" && isQC) {
                          const effectiveKetQuaCap1 = qcKetQuaCap1Override[v.id] ?? v.ket_qua_cap_1 ?? "";
                          const optionsWithCurrent = ketQuaCap1OptionsForQc.some((o) => o.value === effectiveKetQuaCap1)
                            ? ketQuaCap1OptionsForQc
                            : [{ value: effectiveKetQuaCap1, label: effectiveKetQuaCap1 }, ...ketQuaCap1OptionsForQc];
                          return (
                            <div key={v.id} className="flex items-center gap-1">
                              <span className="text-[11px] font-semibold text-[var(--ink-400)]">{v.loai_loi_chi_tiet || (LOAI_LOI_META[v.loai_loi]?.short ?? v.loai_loi)}</span>
                              <Select
                                value={effectiveKetQuaCap1}
                                onChange={(val) => setQcKetQuaCap1Override({ ...qcKetQuaCap1Override, [v.id]: val })}
                                options={optionsWithCurrent}
                                className="min-w-[180px]"
                              />
                            </div>
                          );
                        }
                        return (
                          <Badge key={v.id} tone={statusTone(trangThai)}>
                            {v.loai_loi_chi_tiet || (LOAI_LOI_META[v.loai_loi]?.short ?? v.loai_loi)} · {dl(v.ket_qua_cap_1)}
                          </Badge>
                        );
                      })}
                    </div>
                  ),
                },
                {
                  key: "khu_vuc",
                  header: tr("Khu vực"),
                  render: ({ vs }) => shortKhuVuc(vs[0].khu_vuc),
                },
                ...(showGiaiTrinhCols ? [giaiTrinhCol("ktv"), giaiTrinhCol("gs")] : []),
                ...(showKetQuaQcChotCol ? [ketQuaQcChotCol] : []),
                {
                  key: "action",
                  header: "",
                  className: "text-right",
                  render: ({ caseId, vs }) => (
                    <div className="text-right">
                      {tab === "cho-qc" && isQC && (
                        <div className="flex gap-1.5 justify-end flex-wrap">
                          {vs.map((v) => {
                            const effectiveKetQuaCap1 = qcKetQuaCap1Override[v.id] ?? v.ket_qua_cap_1 ?? undefined;
                            return (
                              <span key={v.id} className="flex gap-1">
                                <Btn size="sm" variant="success" onClick={() => qcDecide.mutate({ id: v.id, chot: true, ket_qua_cap_1: effectiveKetQuaCap1 })}>
                                  {tr("Chốt")} {LOAI_LOI_META[v.loai_loi]?.short}
                                </Btn>
                                <Btn size="sm" variant="danger" onClick={() => qcDecide.mutate({ id: v.id, chot: false, ket_qua_cap_1: effectiveKetQuaCap1 })}>
                                  {tr("Bỏ")} {LOAI_LOI_META[v.loai_loi]?.short}
                                </Btn>
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {tab === "cho-qc" && !isQC && <span className="text-xs text-[var(--ink-400)] italic">{tr("Chờ QC xử lý")}</span>}
                      {(tab === "da-xu-ly" || tab === "vi-pham-da-chot") && (
                        <Btn size="sm" variant="ghost" onClick={() => openCase(caseId, "vi-pham")}>
                          {tr("Xem chi tiết")}</Btn>
                      )}
                    </div>
                  ),
                },
              ];
              return (
                <>
                  {viPhamListTruncated && (
                    <div className="text-xs text-[var(--amber-600)] bg-[var(--amber-50)] border border-[var(--amber-200)] rounded-lg px-3 py-1.5 mb-2">
                      {tr("Đang hiển thị")} {groupedViPham.length}/{viPhamTotalCases}  {tr("ca khớp bộ lọc — danh sách chỉ hiển thị tối đa 200 ca gần nhất để tối ưu tốc độ tải. Bấm")} <b>{tr("⬇ Xuất Excel")}</b>  {tr("để xem đầy đủ")} {viPhamTotalCases} ca.
                    </div>
                  )}
                  <PaginatedTable
                    columns={columns}
                    rows={filteredGroupedViPham.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
                    isLoading={false}
                    isError={false}
                    page={page}
                    pageSize={PAGE_SIZE}
                    total={filteredGroupedViPham.length}
                    onPageChange={setPage}
                    rowKey={({ caseId }) => caseId}
                    emptyText={tr("Không có mục nào.")}
                    storageKey="survey-cho-qc-da-xu-ly"
                    congCuTren={KHUNG_MOI ? nutExcelKs : undefined}
                  />
                </>
              );
            })()}

          {tab === "lich-su-khao-sat" &&
            (() => {
              const columns: Column<KetQuaGoiRow>[] = [
                {
                  key: "ngay_gio_thuc_hien",
                  header: tr("Ngày giờ gọi"),
                  render: (r) => <span className="text-xs whitespace-nowrap">{r.ngay_gio_thuc_hien}</span>,
                },
                {
                  key: "case_id",
                  header: "Ca",
                  render: (r) => (
                    <span className="font-mono text-[var(--ocean-600)] font-semibold cursor-pointer" onClick={() => openCase(r.case_id, "vi-pham")}>
                      {r.case_id}
                    </span>
                  ),
                },
                { key: "khach_hang", header: tr("Khách hàng"), render: (r) => r.khach_hang ?? "—" },
                {
                  key: "ky_thuat_vien",
                  header: tr("Kỹ thuật viên"),
                  render: (r) => <span className="text-xs"><KtvNameWithPhone kyThuatVien={r.ky_thuat_vien} canEdit={!!role && KTV_PHONE_EDIT_ROLES.includes(role)} /></span>,
                },
                {
                  key: "loai_khao_sat",
                  header: tr("Loại khảo sát"),
                  render: (r) => {
                    const loaiList = parseLoaiKhaoSat(r.loai_khao_sat);
                    return loaiList.length === 0 ? (
                      <span className="text-xs text-[var(--ink-400)] italic">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {loaiList.map((loai) => (
                          <Badge key={loai} tone="ocean">
                            {LOAI_LOI_META[loai]?.short ?? loai}
                          </Badge>
                        ))}
                      </div>
                    );
                  },
                },
                { key: "ket_qua_cuoc_goi", header: tr("Kết quả cuộc gọi"), render: (r) => r.ket_qua_cuoc_goi ?? "—" },
                {
                  key: "can_goi_lai",
                  header: tr("Cần gọi lại"),
                  render: (r) => (r.can_goi_lai === null ? "—" : <Badge tone={r.can_goi_lai ? "amber" : "gray"}>{r.can_goi_lai ? tr("Có") : tr("Không")}</Badge>),
                },
                { key: "nguoi_thuc_hien", header: tr("Người thực hiện"), render: (r) => <span className="text-xs">{formatPersonDisplay(r.nguoi_thuc_hien, personDir)}</span> },
              ];
              return (
                <PaginatedTable
                  columns={columns}
                  rows={filteredCallHistory.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
                  isLoading={false}
                  isError={false}
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={filteredCallHistory.length}
                  onPageChange={setPage}
                  rowKey={(r) => r.id}
                  emptyText={tr("Không có cuộc gọi nào trong tháng này.")}
                  storageKey="survey-lich-su-khao-sat"
                  congCuTren={KHUNG_MOI ? nutExcelKs : undefined}
                />
              );
            })()}
        </div>
      ) : effectiveView === "theo-doi-loai-tru" ? (
        <KhaoSatTheoDoiLoaiTruTab khuVucFilter={khuVucFilter} />
      ) : effectiveView === "loai-tru" ? (
        <KhaoSatLoaiTruTab kyThuatVienOptions={khuVucOptions?.kyThuatVien ?? []} />
      ) : (
        <div className="mt-4 max-w-xl">
          <ImportUploader<ImportViPhamSummary>
            description={
              <>
                {tr("Ghi nhận vi phạm hàng loạt từ Excel. Mỗi dòng cần")} <b className="font-mono">ID case</b>  {tr("HOẶC")} <b className="font-mono">ID KTV</b>  {tr("(nếu không có ID case - gắn thẳng vào KTV theo ngày, không qua case) +")} <b className="font-mono">{tr("Ngày ghi nhận")}</b> + <b className="font-mono">{tr("Kết quả cấp 1")}</b>  {tr("(theo danh mục \"Loại lỗi vi phạm\" trong Settings). Cột")} <b className="font-mono">{tr("Loại lỗi")}</b>  {tr("nhập tự do (vd \"GQKN - Vi phạm có khiếu nại\"), được lưu nguyên văn và hiển thị ở danh sách vi phạm. Vi phạm import vẫn vào hàng chờ QC chốt cấp 2 như bình thường (xem tab \"Tất cả vi phạm\" của module Báo cáo vi phạm). Dòng có Kết quả cấp 1 =")} <b className="font-mono">{tr("Không có lỗi")}</b>  {tr("vẫn được ghi nhận nhưng tự động chốt QC bỏ lỗi, không gửi KTV giải trình.")}</>
            }
            templateUrl="/api/import/vi-pham/template"
            previewUrl="/import/vi-pham/preview"
            commitUrl="/import/vi-pham/commit"
            columnMapUrl="/import/vi-pham/column-map"
            buildBody={(rows, filename) => ({ rows, filename })}
            renderSummary={(s) => (
              <div className="grid grid-cols-3 gap-3 mb-2">
                <StatCard label={tr("Hợp lệ, sẽ ghi mới")} value={s.thanhCong} tone="teal" />
                <StatCard label={tr("Đã có (sẽ bỏ qua)")} value={s.boQuaTrung ?? 0} tone="gray" />
                <StatCard label={tr("Lỗi định dạng")} value={s.loi} tone={s.loi > 0 ? "coral" : "gray"} />
              </div>
            )}
            getErrors={(s) => s.errors}
            successMessage={(s) => tr("Import thành công: {0} vi phạm mới{1}", s.thanhCong, s.boQuaTrung ? " " + tr("· bỏ qua {0} dòng đã có trước đó", s.boQuaTrung) : "")}
            invalidateKeys={[
              ["survey"],
              ["survey-counts"],
              ["bao-cao-vi-pham-tong-quan"],
              ["bao-cao-vi-pham-danh-sach"],
              ["bao-cao-vi-pham-diem-the"],
            ]}
          />
        </div>
      )}

      {assignModal && <AssignModal row={assignModal} onClose={() => setAssignModal(null)} onDataChanged={refetchCandidates} />}
      {workspaceOpen && (
        <SurveyCallWorkspace
          initialAdHocId={workspaceInitialAdHocId ?? undefined}
          onExit={() => {
            setWorkspaceOpen(false);
            setWorkspaceInitialAdHocId(null);
            refetchCandidates();
          }}
          openCase={openCase}
          initialKhuVuc={khuVucFilter}
        />
      )}
    </div>
  );
}

function AssignModal({ row, onClose, onDataChanged }: { row: CanKhaoSatRow; onClose: () => void; onDataChanged: () => void }) {
  const { data: cskhList } = useQuery({
    queryKey: ["cskh-list"],
    queryFn: () => api.get<{ rows: { email: string; ten: string | null }[] }>("/survey/cskh-list"),
  });
  const [cskh, setCskh] = useState("");
  const [openAll, setOpenAll] = useState(false);
  const addToast = useToast();
  const qc = useQueryClient();

  const submit = useMutation({
    mutationFn: () => api.post("/survey/assign", { case_id: row.id, assigned_to: openAll ? null : cskh || null }),
    onSuccess: () => {
      addToast(tr("Đã phân công khảo sát ca {0}", row.id));
      qc.invalidateQueries({ queryKey: ["survey"] });
      qc.invalidateQueries({ queryKey: ["survey-counts"] });
      onDataChanged();
      onClose();
    },
  });

  return (
    <Modal open onClose={onClose} title={tr("Phân công khảo sát — Ca {0}", row.id)}>
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={openAll} onChange={(e) => setOpenAll(e.target.checked)} />  {tr("Mở cho tất cả CSKH cùng nhận (ai gọi trước được tính năng suất)")}</label>
        {!openAll && (
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Phân công cho CSKH cụ thể")}</label>
            <Select
              value={cskh}
              onChange={setCskh}
              options={[{ value: "", label: tr("— Chọn CSKH —") }, ...(cskhList?.rows ?? []).map((u) => ({ value: u.email, label: u.ten ?? u.email }))]}
              className="w-full mt-1"
            />
          </div>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={onClose}>
            {tr("Hủy")}</Btn>
          <Btn onClick={() => submit.mutate()} disabled={submit.isPending || (!openAll && !cskh)}>
            {tr("Xác nhận phân công")}</Btn>
        </div>
      </div>
    </Modal>
  );
}

interface BulkAssignSummary {
  capNhat: number;
  loi: number;
  errors: string[];
}

function BulkAssignModal({
  onClose,
  canKhaoSatRows,
  onDataChanged,
}: {
  onClose: () => void;
  canKhaoSatRows: CanKhaoSatRow[];
  onDataChanged: () => void;
}) {
  const [step, setStep] = useState<"idle" | "preview">("idle");
  const [preview, setPreview] = useState<BulkAssignSummary | null>(null);
  const [rows, setRows] = useState<{ id?: string; assigned_to?: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addToast = useToast();
  const qc = useQueryClient();

  async function handleDownload() {
    await exportRowsToExcel(canKhaoSatRows, "can_khao_sat_gan_cskh.xlsx", "Data", SURVEY_EXPORT_LABELS);
  }

  const previewMutation = useMutation({
    mutationFn: (rows: { id?: string; assigned_to?: string }[]) => api.post<BulkAssignSummary>("/survey/assign-bulk/preview", { rows }),
    onSuccess: (summary) => {
      setPreview(summary);
      setStep("preview");
    },
    onError: () => addToast(tr("Không đọc được file, kiểm tra lại định dạng.")),
  });

  const commitMutation = useMutation({
    mutationFn: () => api.post<BulkAssignSummary>("/survey/assign-bulk/commit", { rows }),
    onSuccess: (summary) => {
      addToast(tr("Đã gán CSKH cho {0} ca", summary.capNhat));
      qc.invalidateQueries({ queryKey: ["survey"] });
      qc.invalidateQueries({ queryKey: ["survey-counts"] });
      onDataChanged();
      onClose();
    },
    onError: () => addToast(tr("Gán CSKH hàng loạt thất bại, thử lại sau.")),
  });

  async function handleFileChosen(file: File) {
    const XLSX = await import("xlsx");
    const banDichPromise = napCacBanDichTieuDe();
    const reader = new FileReader();
    reader.onload = async (e) => {
      const data = e.target?.result;
      const workbook = XLSX.read(data, { type: "binary" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      // File tai ve co tieu de da doi nhan + dich theo ngon ngu nguoi tai ("ID", "Phân công"/"Assigned"...) - doi ve
      // khoa id / assigned_to ma backend can (CHOT 2026-11-03); van nhan file go tay voi cot "id" / "assigned_to".
      const banDich = await banDichPromise;
      const KHOA = new Map<string, "id" | "assigned_to">([["id", "id"], ["assigned_to", "assigned_to"]]);
      for (const s of banDich("ID")) KHOA.set(s, "id");
      for (const s of banDich("Phân công")) KHOA.set(s, "assigned_to");
      const parsed = raw.map((r) => {
        const o: { id?: string; assigned_to?: string } = {};
        for (const [h, v] of Object.entries(r)) {
          const k = KHOA.get(h.trim());
          if (k && o[k] === undefined) o[k] = String(v ?? "");
        }
        return o;
      });
      setRows(parsed);
      previewMutation.mutate(parsed);
    };
    reader.readAsBinaryString(file);
  }

  return (
    <Modal open onClose={onClose} title={tr("Gán CSKH hàng loạt")} width="max-w-xl">
      <div className="text-sm text-[var(--ink-600)] mb-4">
        {tr("1. Tải danh sách hiện tại (có cột")} <b className="font-mono">assigned_to</b>{tr(") → 2. Điền email CSKH phụ trách cho từng dòng trong Excel → 3. Tải file đã điền lên đây để cập nhật hàng loạt.")}</div>
      <Btn variant="ghost" size="sm" onClick={handleDownload} className="mb-4">
        {tr("⬇ Tải danh sách hiện tại")}</Btn>

      {step === "idle" && (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="cursor-pointer border-2 border-dashed border-[var(--ocean-100)] rounded-2xl p-8 text-center hover:border-[var(--ocean-400)] hover:bg-[var(--ocean-100)]/20 transition-colors"
        >
          <div className="text-2xl mb-2">⇩</div>
          <div className="font-semibold text-sm text-[var(--ink-900)]">{previewMutation.isPending ? tr("Đang phân tích file…") : tr("Bấm để chọn file đã điền")}</div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileChosen(file);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {step === "preview" && preview && (
        <div className="anim-in">
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="rounded-xl bg-[var(--teal-500)]/10 p-3">
              <div className="text-xs text-[var(--ink-400)]">{tr("Sẽ cập nhật")}</div>
              <div className="text-xl font-bold text-[var(--teal-500)]">{preview.capNhat}</div>
            </div>
            <div className="rounded-xl bg-[var(--coral-500)]/10 p-3">
              <div className="text-xs text-[var(--ink-400)]">{tr("Lỗi")}</div>
              <div className="text-xl font-bold text-[var(--coral-500)]">{preview.loi}</div>
            </div>
          </div>
          {preview.errors.length > 0 && (
            <div className="text-xs text-[var(--coral-500)] mb-4 max-h-24 overflow-y-auto">
              {preview.errors.map((e, i) => (
                <div key={i}>{e}</div>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <Btn onClick={() => commitMutation.mutate()} disabled={commitMutation.isPending || preview.capNhat === 0}>
              {commitMutation.isPending ? tr("Đang cập nhật…") : tr("Xác nhận gán CSKH")}
            </Btn>
            <Btn
              variant="ghost"
              onClick={() => {
                setStep("idle");
                setPreview(null);
              }}
            >
              {tr("Hủy")}</Btn>
          </div>
        </div>
      )}
    </Modal>
  );
}
