import { PhReportGroupSettings } from "../components/PhReportGroupSettings";
import { chayThuChucMungGiaiTrinh, thongTinFileChucMung } from "../lib/hieuUngChucMung";
import { MucConHoacTab } from "../components/MucCon";
import { useQuocGiaDangXem } from "../lib/phamVi";
import { useQuocGia } from "../lib/quocGia";
import { dsNuocLyDo } from "../lib/lyDoQuocGia";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { ThanhViec } from "../components/ThanhViec";
import { BanDichCell } from "../components/BanDichCell";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Tabs } from "../components/ui/Tabs";
import { Select } from "../components/ui/Select";
import { Card } from "../components/ui/Card";
import { Btn } from "../components/ui/Btn";
import { Modal } from "../components/ui/Modal";
import { ToggleSwitch } from "../components/ui/ToggleSwitch";
import { PaginatedTable, type Column } from "../components/ui/PaginatedTable";
import { StatCard } from "../components/ui/StatCard";
import { ImportUploader } from "../components/ImportUploader";
import { TinhQuyDoiSettings } from "../components/TinhQuyDoiSettings";
import { QuocGiaSettings } from "../components/QuocGiaSettings";
import { api } from "../api/client";
import { useToast } from "../components/ui/Toast";
import {
  type LyDoRow,
  type LyDoChamMuaLkRow,
  type LoaiViPhamRow,
  type PhanLoaiTranhChapRow,
  type KetQuaXuLyTranhChapRow,
  type LyDoTonTranhChapRow,
  type LoaiYeuCauBoQuaLapRow,
  type LoaiYeuCauDoiTraRow,
  type LuuYLoiLinhKienDoiTraRow,
  type GreetingGifRow,
  type GreetingMessageRow,
  type GiaiTrinhExcludeNgayRow,
  type PartnerApiKeyRow,
  type KtvLienHeRow,
  type EtxSyncLogRow,
} from "../types";
import { exportRowsToExcel } from "../lib/exportExcel";
import { fetchWithHashCache } from "../lib/staticListCache";
import { KTV_PHONE_QUERY_KEY } from "../lib/ktvPhone";
import { shortKhuVuc } from "../lib/khuVucShortLabel";
import { usePersonDirectory, formatPersonDisplay } from "../lib/personDisplay";
import { tr } from "../i18n/tr";

/** "YYYY-MM-DD HH:MM:SS" gio UTC (DEFAULT datetime('now')) -> "dd/mm/yyyy HH:MM" gio VN. */
function gioVnTuUtc(s: string | null | undefined): string {
  if (!s) return "—";
  const t = Date.parse(`${s.replace(" ", "T")}Z`);
  if (Number.isNaN(t)) return s;
  const d = new Date(t + 7 * 3600000).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)} ${d.slice(11, 16)}`;
}

interface KtvImportSummary {
  thanhCong: number;
  loi: number;
  errors: string[];
}

const PAGE_SIZE = 20;

// KHOA CHINH SUA (2026-09-04): ktv_lien_he (tru popup KtvNameWithPhone.tsx o cac man CSKH - muc dich
// khac, giu nguyen theo yeu cau) chuyen sang dong bo tu he "linh-kien-app" doc lap qua POST
// /api/partner/sync/ktv (cron 1h/lan, ghi de khong merge - xem routes/partnerApi.ts). Sua tay o tab
// "Danh sách KTV" nay se bi ghi de trong toi da 1h nen khoa het duong ghi qua UI (giu nguyen route
// backend - chi khoa frontend, xem feedback nguoi dung).
const KTV_LIST_LOCKED = true;

interface SheetUrlRow {
  loai_dong_bo: string;
  url: string | null;
  updated_at: string;
  updated_by: string | null;
}

interface LdeNhomRow {
  id: number;
  ten_nhom: string;
  vai_tro_json: string;
  bat_tat: number;
  nguoi_cap_nhat: string | null;
  ngay_cap_nhat: string;
}

interface LdeOptionRow {
  id: number;
  nhom_id: number;
  ten_option: string;
  bat_tat: number;
  stt: number;
  nguoi_cap_nhat: string | null;
  ngay_cap_nhat: string;
}

const LDE_VAI_TRO_FLAGS = [
  { flag: "la_ktv_dvbh", label: "KTV DVBH" },
  { flag: "la_ve_tinh", label: tr("Vệ tinh") },
  { flag: "vai_tro:Admin", label: "Admin" },
  { flag: "vai_tro:Viewer", label: "Viewer" },
  { flag: "vai_tro:QC", label: "QC" },
  { flag: "vai_tro:Giam sat", label: tr("Giám sát") },
  { flag: "vai_tro:TBP DVBH", label: "TBP DVBH" },
  { flag: "vai_tro:CSKH", label: "CSKH" },
  { flag: "vai_tro:TN CSKH", label: "TN CSKH" },
  { flag: "vai_tro:TBP CSKH", label: "TBP CSKH" },
  { flag: "vai_tro:KSNB Doi tac", label: tr("KSNB Đối tác") },
];

const LOAI_DONG_BO_LABELS: Record<string, string> = {
  case: tr("Ca mới (import CRM hàng ngày)"),
  linh_kien: tr("Bảng giá linh kiện"),
  giai_trinh_cu: tr("Giải trình cũ"),
  giai_trinh_lap_cu: tr("Giải trình lặp cũ"),
  khao_sat_cu: tr("Khảo sát cũ"),
  nap_gas_danh_gia_cu: tr("Đánh giá nạp gas cũ"),
  vi_pham_ngoai: tr("Vi phạm QC tự ghi (Sheet ngoài, đồng bộ 03:00 hàng ngày)"),
};


// Cot "Bản dịch (EN / ID)" cho cac bang lua chon (2026-10-29, migration 0150, "Đa quốc gia" Q3 - xem components/BanDichCell.tsx).
type CoBanDich = { id: number; ban_dich_en?: string | null; ban_dich_id?: string | null; nhom_loi_en?: string | null; nhom_loi_id?: string | null };
// Phan loai ly do qua han (migration 0183) - khop PHAN_LOAI_LY_DO o backend/src/routes/settings.ts.
const PHAN_LOAI_LY_DO = ["Chủ quan", "Khách quan"];

function cotBanDich<T>(bang: string, queryKey: string[], truong: "ban_dich" | "nhom_loi" = "ban_dich"): Column<T> {
  return {
    key: `${truong}_dich`,
    header: truong === "nhom_loi" ? tr("Bản dịch nhóm lỗi (EN / ID)") : tr("Bản dịch (EN / ID)"),
    render: (r) => {
      const x = r as unknown as CoBanDich;
      return truong === "nhom_loi" ? (
        <BanDichCell bang={bang} id={x.id} en={x.nhom_loi_en} idn={x.nhom_loi_id} truong="nhom_loi" queryKey={queryKey} />
      ) : (
        <BanDichCell bang={bang} id={x.id} en={x.ban_dich_en} idn={x.ban_dich_id} queryKey={queryKey} />
      );
    },
  };
}

// Đợt B (v1.719): khung mới -> các nút "+ Thêm …" của tab đang mở xuống THANH VIỆC ĐÁY (nút đầu = nút chính vàng, còn lại = thao tác phụ).
// Mỗi NutThem tự đăng ký vào SettingsModule qua context; bản cũ (không có context) vẽ nút tại chỗ như trước.
type ViecThem = { id: string; label: string; onClick: () => void };
const ThemCtx = createContext<((id: string, v: ViecThem | null) => void) | null>(null);
function NutThem({ label, onClick }: { label: string; onClick: () => void }) {
  const dk = useContext(ThemCtx);
  const id = useId();
  const ref = useRef(onClick);
  ref.current = onClick;
  useEffect(() => {
    if (!dk) return;
    dk(id, { id, label, onClick: () => ref.current() });
    return () => dk(id, null);
  }, [dk, id, label]);
  if (dk) return null;
  return (
    <Btn size="sm" onClick={onClick}>
      {label}
    </Btn>
  );
}

export function SettingsModule() {
  const [dsThem, setDsThem] = useState<ViecThem[]>([]);
  const dangKyThem = useCallback((id: string, v: ViecThem | null) => setDsThem((ds) => (v ? [...ds.filter((x) => x.id !== id), v] : ds.filter((x) => x.id !== id))), []);
  const quocGiaDangXem = useQuocGiaDangXem();
  const isPH = quocGiaDangXem === "PH";
  const [tab, setTab] = useState("ly-do");
  const addToast = useToast();
  const qc = useQueryClient();
  const personDir = usePersonDirectory();
  const [addOpen, setAddOpen] = useState(false);
  const [newReason, setNewReason] = useState({ ten: "", thieu: false, tranhChap: false, phanLoai: "" });
  const [addPhanLoaiOpen, setAddPhanLoaiOpen] = useState(false);
  const [newPhanLoai, setNewPhanLoai] = useState("");
  const [addLyDoTonOpen, setAddLyDoTonOpen] = useState(false);
  const [newLyDoTon, setNewLyDoTon] = useState("");
  const [addKetQuaOpen, setAddKetQuaOpen] = useState(false);
  const [newKetQua, setNewKetQua] = useState("");
  const [addLoaiYeuCauBoQuaLapOpen, setAddLoaiYeuCauBoQuaLapOpen] = useState(false);
  const [newLoaiYeuCauBoQuaLap, setNewLoaiYeuCauBoQuaLap] = useState("");
  const [ddSettingsSub, setDdSettingsSub] = useState<"loai-yeu-cau" | "luu-y-loi-linh-kien">("loai-yeu-cau");
  const [addLoaiYeuCauDoiTraOpen, setAddLoaiYeuCauDoiTraOpen] = useState(false);
  const [newLoaiYeuCauDoiTra, setNewLoaiYeuCauDoiTra] = useState("");
  const [addLuuYLoiLinhKienDoiTraOpen, setAddLuuYLoiLinhKienDoiTraOpen] = useState(false);
  const [newLuuYLoiLinhKienDoiTra, setNewLuuYLoiLinhKienDoiTra] = useState("");
  const [addGreetingGifOpen, setAddGreetingGifOpen] = useState(false);
  const [newGreetingGif, setNewGreetingGif] = useState("");
  const [addGreetingMessageOpen, setAddGreetingMessageOpen] = useState(false);
  const [newGreetingMessage, setNewGreetingMessage] = useState("");
  const [addExcludeNgayOpen, setAddExcludeNgayOpen] = useState(false);
  const [newExcludeNgay, setNewExcludeNgay] = useState<{ ngay: string; khuVucList: string[]; toanBo: boolean; ghiChu: string }>({
    ngay: "",
    khuVucList: [],
    toanBo: false,
    ghiChu: "",
  });
  const [addPartnerKeyOpen, setAddPartnerKeyOpen] = useState(false);
  const [newPartnerKey, setNewPartnerKey] = useState({ tenDoiTac: "", ghiChu: "" });
  const [createdPartnerKey, setCreatedPartnerKey] = useState<{ tenDoiTac: string; apiKey: string } | null>(null);
  const [partnerKeyPage, setPartnerKeyPage] = useState(1);
  const [etxSyncLogPage, setEtxSyncLogPage] = useState(1);
  // "Mua hàng" (phản hồi 2026-08-19: gộp settings liên quan module Đặt mua linh kiện vào 1 thẻ
  // chung) - sub-tab con giữa "Lý do chậm (Đặt mua LK)" (mới, bảng settings_ly_do_cham - KHÁC
  // "Lý do chậm" ở trên dùng cho giải trình ca tồn) và "Loại đề xuất" (dời nguyên từ tab riêng cũ).
  const [muaHangSub, setMuaHangSub] = useState<"ly-do-cham" | "loai-de-xuat">("ly-do-cham");
  const [lyDoChamOpen, setLyDoChamOpen] = useState(false);
  const [editingLyDoChamId, setEditingLyDoChamId] = useState<number | null>(null);
  const [lyDoChamForm, setLyDoChamForm] = useState({
    ten_ly_do: "", muaHang: true, baoHanh: false, quan_ly_don_thieu_linh_kien: false, bat_tat: true, stt: "0",
  });
  const [lyDoChamPage, setLyDoChamPage] = useState(1);
  const [loaiViPhamOpen, setLoaiViPhamOpen] = useState(false);
  const [editingLoaiViPhamId, setEditingLoaiViPhamId] = useState<number | null>(null);
  const [loaiViPhamForm, setLoaiViPhamForm] = useState({
    ten_loi: "", nhom_loi: "", diem_the: "0", bat_buoc_ghi_chu: false, bat_tat: true, stt: "0",
  });
  const [loaiViPhamPage, setLoaiViPhamPage] = useState(1);
  const [ldeNhomOpen, setLdeNhomOpen] = useState(false);
  const [editingNhomId, setEditingNhomId] = useState<number | null>(null);
  const [nhomForm, setNhomForm] = useState({ ten_nhom: "", vai_tro_flags: [] as string[], bat_tat: true });
  const [ldeOptionOpen, setLdeOptionOpen] = useState(false);
  const [editingOptionId, setEditingOptionId] = useState<number | null>(null);
  const [optionNhomId, setOptionNhomId] = useState<number | null>(null);
  const [optionForm, setOptionForm] = useState({ ten_option: "", stt: "0", bat_tat: true });
  const [editingUrls, setEditingUrls] = useState<Record<string, string>>({});
  const [lyDoPage, setLyDoPage] = useState(1);
  const [phanLoaiPage, setPhanLoaiPage] = useState(1);
  const [lyDoTonPage, setLyDoTonPage] = useState(1);
  const [ketQuaPage, setKetQuaPage] = useState(1);
  const [loaiYeuCauBoQuaLapPage, setLoaiYeuCauBoQuaLapPage] = useState(1);
  const [loaiYeuCauDoiTraPage, setLoaiYeuCauDoiTraPage] = useState(1);
  const [luuYLoiLinhKienDoiTraPage, setLuuYLoiLinhKienDoiTraPage] = useState(1);
  const [greetingGifPage, setGreetingGifPage] = useState(1);
  const [greetingMessagePage, setGreetingMessagePage] = useState(1);
  const [ktvPage, setKtvPage] = useState(1);
  const [ktvModalOpen, setKtvModalOpen] = useState(false);
  const [editingKtvMa, setEditingKtvMa] = useState<string | null>(null);
  const [ktvForm, setKtvForm] = useState({
    ma_ktv: "", ten_hien_thi: "", sdt: "", ghi_chu: "",
    gmail: "", vai_tro_ktv: "", giam_sat_quan_ly: "", email_dang_nhap: "",
  });

  const { data: driveStatus } = useQuery({
    queryKey: ["settings-google-drive-status"],
    queryFn: () => api.get<{ connected: boolean; google_email?: string; authorized_by?: string; authorized_at?: string }>("/settings/google-drive/status"),
  });

  const { data: reasons } = useQuery({
    queryKey: ["settings-ly-do"],
    queryFn: () => fetchWithHashCache<{ rows: LyDoRow[] }>("settings-ly-do", "/settings/ly-do/version", "/settings/ly-do"),
  });
  const { data: lyDoChamRows } = useQuery({
    queryKey: ["settings-ly-do-cham"],
    queryFn: () => api.get<{ rows: LyDoChamMuaLkRow[] }>("/settings/ly-do-cham"),
  });
  const { data: loaiViPhamRows } = useQuery({
    queryKey: ["settings-loai-vi-pham"],
    queryFn: () => api.get<{ rows: LoaiViPhamRow[] }>("/settings/loai-vi-pham"),
  });
  const { data: ktvLienHe } = useQuery({
    queryKey: KTV_PHONE_QUERY_KEY,
    queryFn: () => fetchWithHashCache<{ rows: KtvLienHeRow[] }>("settings-ktv-lien-he", "/settings/ktv-lien-he/version", "/settings/ktv-lien-he"),
  });
  const { data: sheetUrls } = useQuery({
    queryKey: ["settings-sheet-urls"],
    queryFn: () => api.get<{ rows: SheetUrlRow[] }>("/settings/sheet-urls"),
  });
  const { data: phanLoaiTranhChap } = useQuery({
    queryKey: ["settings-phan-loai-tranh-chap"],
    queryFn: () => api.get<{ rows: PhanLoaiTranhChapRow[] }>("/settings/phan-loai-tranh-chap"),
  });
  const { data: ketQuaXuLyTranhChap } = useQuery({
    queryKey: ["settings-ket-qua-xu-ly-tranh-chap"],
    queryFn: () => api.get<{ rows: KetQuaXuLyTranhChapRow[] }>("/settings/ket-qua-xu-ly-tranh-chap"),
  });
  const { data: lyDoTonTranhChap } = useQuery({
    queryKey: ["settings-ly-do-ton-tranh-chap"],
    queryFn: () => api.get<{ rows: LyDoTonTranhChapRow[] }>("/settings/ly-do-ton-tranh-chap"),
  });
  const { data: loaiYeuCauBoQuaLap } = useQuery({
    queryKey: ["settings-loai-yeu-cau-bo-qua-lap"],
    queryFn: () => api.get<{ rows: LoaiYeuCauBoQuaLapRow[] }>("/settings/loai-yeu-cau-bo-qua-lap"),
  });
  // Goi y DISTINCT loai_yeu_cau tu case_dvbh - chi tai khi mo modal "Them" (tranh quet ca bang moi lan
  // vao Settings, xem routes/settings.ts GET /loai-yeu-cau-bo-qua-lap/goi-y).
  const { data: loaiYeuCauGoiY } = useQuery({
    queryKey: ["settings-loai-yeu-cau-goi-y"],
    queryFn: () => api.get<{ rows: string[] }>("/settings/loai-yeu-cau-bo-qua-lap/goi-y"),
    enabled: addLoaiYeuCauBoQuaLapOpen,
  });
  const { data: loaiYeuCauDoiTra } = useQuery({
    queryKey: ["settings-loai-yeu-cau-doi-tra"],
    queryFn: () => api.get<{ rows: LoaiYeuCauDoiTraRow[] }>("/settings/loai-yeu-cau-doi-tra"),
  });
  const { data: loaiYeuCauDoiTraGoiY } = useQuery({
    queryKey: ["settings-loai-yeu-cau-doi-tra-goi-y"],
    queryFn: () => api.get<{ rows: string[] }>("/settings/loai-yeu-cau-doi-tra/goi-y"),
    enabled: addLoaiYeuCauDoiTraOpen,
  });
  const { data: luuYLoiLinhKienDoiTra } = useQuery({
    queryKey: ["settings-luu-y-loi-linh-kien-doi-tra"],
    queryFn: () => api.get<{ rows: LuuYLoiLinhKienDoiTraRow[] }>("/settings/luu-y-loi-linh-kien-doi-tra"),
  });
  const { data: luuYLoiLinhKienDoiTraGoiY } = useQuery({
    queryKey: ["settings-luu-y-loi-linh-kien-doi-tra-goi-y"],
    queryFn: () => api.get<{ rows: string[] }>("/settings/luu-y-loi-linh-kien-doi-tra/goi-y"),
    enabled: addLuuYLoiLinhKienDoiTraOpen,
  });
  const { data: greetingGifs } = useQuery({
    queryKey: ["settings-greeting-gif"],
    queryFn: () => api.get<{ rows: GreetingGifRow[] }>("/settings/greeting-gif"),
  });
  const { data: greetingMessages } = useQuery({
    queryKey: ["settings-greeting-message"],
    queryFn: () => api.get<{ rows: GreetingMessageRow[] }>("/settings/greeting-message"),
  });
  const [excludeNgaySort, setExcludeNgaySort] = useState<{ by: "ngay" | "created_at"; dir: "asc" | "desc" }>({ by: "created_at", dir: "desc" });
  const { data: excludeNgayRows } = useQuery({
    queryKey: ["settings-giai-trinh-exclude-ngay"],
    queryFn: () => api.get<{ rows: GiaiTrinhExcludeNgayRow[] }>("/settings/giai-trinh-exclude-ngay"),
  });
  const excludeNgayRowsDaSap = useMemo(() => {
    const { by, dir } = excludeNgaySort;
    const k = dir === "asc" ? 1 : -1;
    return [...(excludeNgayRows?.rows ?? [])].sort((a, b) => ((a[by] ?? "") < (b[by] ?? "") ? -k : (a[by] ?? "") > (b[by] ?? "") ? k : b.id - a.id));
  }, [excludeNgayRows, excludeNgaySort]);
  const { data: dashboardFilters } = useQuery({
    queryKey: ["dashboard-filters"],
    queryFn: () => api.get<{ khuVuc: string[] }>("/dashboard/filters"),
  });
  const { data: partnerKeys } = useQuery({
    queryKey: ["settings-partner-keys"],
    queryFn: () => api.get<{ rows: PartnerApiKeyRow[] }>("/settings/partner-keys"),
  });
  const { data: etxSyncLog } = useQuery({
    queryKey: ["settings-etx-giai-trinh-sync-log"],
    queryFn: () => api.get<{ rows: EtxSyncLogRow[] }>("/settings/etx-giai-trinh-sync-log"),
    enabled: tab === "etx-giai-trinh-sync-log",
  });
  const { data: ldeNhomData } = useQuery({
    queryKey: ["settings-lde-nhom"],
    queryFn: () => api.get<{ rows: LdeNhomRow[] }>("/settings/loai-de-xuat/nhom"),
  });
  const { data: ldeOptionsData } = useQuery({
    queryKey: ["settings-lde-options"],
    queryFn: () => api.get<{ rows: LdeOptionRow[] }>("/settings/loai-de-xuat"),
  });

  const toggleReason = useMutation({
    mutationFn: ({ id, field, value }: { id: number; field: "bat_tat" | "thuoc_thieu_linh_kien" | "thuoc_tranh_chap"; value: boolean }) =>
      api.patch(`/settings/ly-do/${id}`, { [field]: value }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật cài đặt lý do chậm"));
      qc.invalidateQueries({ queryKey: ["settings-ly-do"] });
    },
  });

  const doiPhanLoai = useMutation({
    mutationFn: ({ id, phan_loai }: { id: number; phan_loai: string | null }) => api.patch(`/settings/ly-do/${id}`, { phan_loai }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật cài đặt lý do chậm"));
      qc.invalidateQueries({ queryKey: ["settings-ly-do"] });
    },
  });

  // v1.786 (migration 0199): pham vi quoc gia cua ly do ton - bam chip nuoc de bat / tat; ly do moi mac dinh thuoc nuoc dang xem.
  const { data: quocGiaLyDoData } = useQuocGia();
  const nuocLyDo = (quocGiaLyDoData?.quoc_gia ?? []).filter((q) => q.kich_hoat).map((q) => q.ma);
  const nuocDangXemLyDo = useQuocGiaDangXem();
  const doiQuocGiaLyDo = useMutation({
    mutationFn: ({ id, quoc_gia }: { id: number; quoc_gia: string }) => api.patch(`/settings/ly-do/${id}`, { quoc_gia }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật cài đặt lý do chậm"));
      qc.invalidateQueries({ queryKey: ["settings-ly-do"] });
    },
  });
  const batTatNuocLyDo = (r: LyDoRow, ma: string) => {
    const cu = dsNuocLyDo(r.quoc_gia);
    const ds = cu.length ? cu : nuocLyDo;
    const moi = ds.includes(ma) ? ds.filter((m) => m !== ma) : [...ds, ma];
    if (!moi.length) {
      addToast(tr("Lý do phải áp dụng cho ít nhất 1 quốc gia (muốn ẩn hẳn thì tắt lý do)"));
      return;
    }
    doiQuocGiaLyDo.mutate({ id: r.id, quoc_gia: moi.join(",") });
  };

  const addReasonMutation = useMutation({
    mutationFn: () =>
      api.post("/settings/ly-do", {
        ten_ly_do: newReason.ten,
        thuoc_thieu_linh_kien: newReason.thieu,
        thuoc_tranh_chap: newReason.tranhChap,
        phan_loai: newReason.phanLoai || null,
        quoc_gia: nuocDangXemLyDo ?? null,
      }),
    onSuccess: () => {
      addToast(tr("Đã thêm lý do chậm mới"));
      setNewReason({ ten: "", thieu: false, tranhChap: false, phanLoai: "" });
      setAddOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-ly-do"] });
    },
  });

  // Toggle nhanh 1 cot boolean (bat_tat / quan_ly_don_thieu_linh_kien) ngay trong bang, khong can
  // mo modal "Sửa" - giong pattern toggleReason o tren.
  const toggleLyDoChamMutation = useMutation({
    mutationFn: ({ id, field, value }: { id: number; field: "bat_tat" | "quan_ly_don_thieu_linh_kien"; value: boolean }) =>
      api.patch(`/settings/ly-do-cham/${id}`, { [field]: value }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật lý do chậm"));
      qc.invalidateQueries({ queryKey: ["settings-ly-do-cham"] });
      qc.invalidateQueries({ queryKey: ["dat-mua-lk-ly-do-cham"] });
    },
    onError: () => addToast(tr("Không thể cập nhật, thử lại sau.")),
  });

  function openAddLyDoCham() {
    setEditingLyDoChamId(null);
    setLyDoChamForm({ ten_ly_do: "", muaHang: true, baoHanh: false, quan_ly_don_thieu_linh_kien: false, bat_tat: true, stt: String((lyDoChamRows?.rows ?? []).length) });
    setLyDoChamOpen(true);
  }
  function openEditLyDoCham(r: LyDoChamMuaLkRow) {
    setEditingLyDoChamId(r.id);
    setLyDoChamForm({
      ten_ly_do: r.ten_ly_do,
      muaHang: r.he_thong_su_dung.includes("Mua hàng"),
      baoHanh: r.he_thong_su_dung.includes("Bảo hành"),
      quan_ly_don_thieu_linh_kien: !!r.quan_ly_don_thieu_linh_kien,
      bat_tat: !!r.bat_tat,
      stt: String(r.stt),
    });
    setLyDoChamOpen(true);
  }

  const saveLyDoChamMutation = useMutation({
    mutationFn: () => {
      const heThong = [lyDoChamForm.muaHang && "Mua hàng", lyDoChamForm.baoHanh && "Bảo hành"].filter(Boolean).join(", ");
      const body = {
        ten_ly_do: lyDoChamForm.ten_ly_do.trim(),
        he_thong_su_dung: heThong,
        quan_ly_don_thieu_linh_kien: lyDoChamForm.quan_ly_don_thieu_linh_kien,
        bat_tat: lyDoChamForm.bat_tat,
        stt: Number(lyDoChamForm.stt) || 0,
      };
      return editingLyDoChamId ? api.patch(`/settings/ly-do-cham/${editingLyDoChamId}`, body) : api.post("/settings/ly-do-cham", body);
    },
    onSuccess: () => {
      addToast(editingLyDoChamId ? tr("Đã cập nhật lý do chậm") : tr("Đã thêm lý do chậm mới"));
      setLyDoChamOpen(false);
      setEditingLyDoChamId(null);
      qc.invalidateQueries({ queryKey: ["settings-ly-do-cham"] });
      qc.invalidateQueries({ queryKey: ["dat-mua-lk-ly-do-cham"] });
    },
    onError: () => addToast(tr("Không thể lưu, thử lại sau.")),
  });

  // "Loại lỗi vi phạm" (migration 0112) - CSKH chon tu day khi ket luan cap 1 tung loi trong
  // SurveyCallWorkspace.tsx (xem qua GET /settings/loai-vi-pham, khong cache hash vi bang nho/it doi).
  const toggleLoaiViPhamMutation = useMutation({
    mutationFn: ({ id, field, value }: { id: number; field: "bat_tat" | "bat_buoc_ghi_chu"; value: boolean }) =>
      api.patch(`/settings/loai-vi-pham/${id}`, { [field]: value }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật loại lỗi vi phạm"));
      qc.invalidateQueries({ queryKey: ["settings-loai-vi-pham"] });
    },
    onError: () => addToast(tr("Không thể cập nhật, thử lại sau.")),
  });

  function openAddLoaiViPham() {
    setEditingLoaiViPhamId(null);
    setLoaiViPhamForm({ ten_loi: "", nhom_loi: "", diem_the: "0", bat_buoc_ghi_chu: false, bat_tat: true, stt: String((loaiViPhamRows?.rows ?? []).length) });
    setLoaiViPhamOpen(true);
  }
  function openEditLoaiViPham(r: LoaiViPhamRow) {
    setEditingLoaiViPhamId(r.id);
    setLoaiViPhamForm({
      ten_loi: r.ten_loi,
      nhom_loi: r.nhom_loi,
      diem_the: String(r.diem_the),
      bat_buoc_ghi_chu: !!r.bat_buoc_ghi_chu,
      bat_tat: !!r.bat_tat,
      stt: String(r.stt),
    });
    setLoaiViPhamOpen(true);
  }

  const saveLoaiViPhamMutation = useMutation({
    mutationFn: () => {
      const body = {
        ten_loi: loaiViPhamForm.ten_loi.trim(),
        nhom_loi: loaiViPhamForm.nhom_loi.trim(),
        diem_the: Number(loaiViPhamForm.diem_the) || 0,
        bat_buoc_ghi_chu: loaiViPhamForm.bat_buoc_ghi_chu,
        bat_tat: loaiViPhamForm.bat_tat,
        stt: Number(loaiViPhamForm.stt) || 0,
      };
      return editingLoaiViPhamId ? api.patch(`/settings/loai-vi-pham/${editingLoaiViPhamId}`, body) : api.post("/settings/loai-vi-pham", body);
    },
    onSuccess: () => {
      addToast(editingLoaiViPhamId ? tr("Đã cập nhật loại lỗi vi phạm") : tr("Đã thêm loại lỗi vi phạm mới"));
      setLoaiViPhamOpen(false);
      setEditingLoaiViPhamId(null);
      qc.invalidateQueries({ queryKey: ["settings-loai-vi-pham"] });
    },
    onError: () => addToast(tr("Không thể lưu, thử lại sau.")),
  });

  const saveUrlMutation = useMutation({
    mutationFn: ({ loai, url }: { loai: string; url: string }) => api.patch(`/settings/sheet-urls/${loai}`, { url: url || null }),
    onSuccess: () => {
      addToast(tr("Đã lưu link đồng bộ"));
      qc.invalidateQueries({ queryKey: ["settings-sheet-urls"] });
    },
    onError: () => addToast(tr("Không lưu được link, thử lại sau.")),
  });

  const togglePhanLoai = useMutation({
    mutationFn: ({ id, bat_tat }: { id: number; bat_tat: boolean }) => api.patch(`/settings/phan-loai-tranh-chap/${id}`, { bat_tat }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật phân loại tranh chấp"));
      qc.invalidateQueries({ queryKey: ["settings-phan-loai-tranh-chap"] });
    },
  });

  const addPhanLoaiMutation = useMutation({
    mutationFn: () => api.post("/settings/phan-loai-tranh-chap", { ten_phan_loai: newPhanLoai }),
    onSuccess: () => {
      addToast(tr("Đã thêm phân loại tranh chấp mới"));
      setNewPhanLoai("");
      setAddPhanLoaiOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-phan-loai-tranh-chap"] });
    },
    onError: () => addToast(tr("Không thể thêm (tên có thể đã tồn tại).")),
  });

  const toggleLyDoTon = useMutation({
    mutationFn: ({ id, bat_tat }: { id: number; bat_tat: boolean }) => api.patch(`/settings/ly-do-ton-tranh-chap/${id}`, { bat_tat }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật lý do tồn tranh chấp"));
      qc.invalidateQueries({ queryKey: ["settings-ly-do-ton-tranh-chap"] });
    },
  });

  const addLyDoTonMutation = useMutation({
    mutationFn: () => api.post("/settings/ly-do-ton-tranh-chap", { ten_ly_do: newLyDoTon }),
    onSuccess: () => {
      addToast(tr("Đã thêm lý do tồn tranh chấp mới"));
      setNewLyDoTon("");
      setAddLyDoTonOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-ly-do-ton-tranh-chap"] });
    },
    onError: () => addToast(tr("Không thể thêm (tên có thể đã tồn tại).")),
  });

  const toggleKetQua = useMutation({
    mutationFn: ({ id, bat_tat }: { id: number; bat_tat: boolean }) => api.patch(`/settings/ket-qua-xu-ly-tranh-chap/${id}`, { bat_tat }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật kết quả xử lý tranh chấp"));
      qc.invalidateQueries({ queryKey: ["settings-ket-qua-xu-ly-tranh-chap"] });
    },
  });

  const addKetQuaMutation = useMutation({
    mutationFn: () => api.post("/settings/ket-qua-xu-ly-tranh-chap", { ten_ket_qua: newKetQua }),
    onSuccess: () => {
      addToast(tr("Đã thêm kết quả xử lý tranh chấp mới"));
      setNewKetQua("");
      setAddKetQuaOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-ket-qua-xu-ly-tranh-chap"] });
    },
    onError: () => addToast(tr("Không thể thêm (tên có thể đã tồn tại).")),
  });

  const toggleLoaiYeuCauBoQuaLap = useMutation({
    mutationFn: ({ id, bat_tat }: { id: number; bat_tat: boolean }) => api.patch(`/settings/loai-yeu-cau-bo-qua-lap/${id}`, { bat_tat }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật danh sách bỏ qua đánh giá lặp"));
      qc.invalidateQueries({ queryKey: ["settings-loai-yeu-cau-bo-qua-lap"] });
    },
  });

  const addLoaiYeuCauBoQuaLapMutation = useMutation({
    mutationFn: () => api.post("/settings/loai-yeu-cau-bo-qua-lap", { loai_yeu_cau: newLoaiYeuCauBoQuaLap }),
    onSuccess: () => {
      addToast(tr("Đã thêm loại yêu cầu bỏ qua đánh giá lặp"));
      setNewLoaiYeuCauBoQuaLap("");
      setAddLoaiYeuCauBoQuaLapOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-loai-yeu-cau-bo-qua-lap"] });
    },
    onError: () => addToast(tr("Không thể thêm (loại yêu cầu này có thể đã có trong danh sách).")),
  });

  const toggleLoaiYeuCauDoiTra = useMutation({
    mutationFn: ({ id, bat_tat }: { id: number; bat_tat: boolean }) => api.patch(`/settings/loai-yeu-cau-doi-tra/${id}`, { bat_tat }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật danh sách Loại yêu cầu (Theo dõi đổi trả)"));
      qc.invalidateQueries({ queryKey: ["settings-loai-yeu-cau-doi-tra"] });
    },
  });

  const addLoaiYeuCauDoiTraMutation = useMutation({
    mutationFn: () => api.post("/settings/loai-yeu-cau-doi-tra", { loai_yeu_cau: newLoaiYeuCauDoiTra }),
    onSuccess: () => {
      addToast(tr("Đã thêm loại yêu cầu"));
      setNewLoaiYeuCauDoiTra("");
      setAddLoaiYeuCauDoiTraOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-loai-yeu-cau-doi-tra"] });
    },
    onError: () => addToast(tr("Không thể thêm (loại yêu cầu này có thể đã có trong danh sách).")),
  });

  const toggleLuuYLoiLinhKienDoiTra = useMutation({
    mutationFn: ({ id, bat_tat }: { id: number; bat_tat: boolean }) => api.patch(`/settings/luu-y-loi-linh-kien-doi-tra/${id}`, { bat_tat }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật danh sách Lưu ý lỗi linh kiện (Theo dõi đổi trả)"));
      qc.invalidateQueries({ queryKey: ["settings-luu-y-loi-linh-kien-doi-tra"] });
    },
  });

  const addLuuYLoiLinhKienDoiTraMutation = useMutation({
    mutationFn: () => api.post("/settings/luu-y-loi-linh-kien-doi-tra", { luu_y_loi_linh_kien: newLuuYLoiLinhKienDoiTra }),
    onSuccess: () => {
      addToast(tr("Đã thêm giá trị"));
      setNewLuuYLoiLinhKienDoiTra("");
      setAddLuuYLoiLinhKienDoiTraOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-luu-y-loi-linh-kien-doi-tra"] });
    },
    onError: () => addToast(tr("Không thể thêm (giá trị này có thể đã có trong danh sách).")),
  });

  const toggleGreetingGif = useMutation({
    mutationFn: ({ id, bat_tat }: { id: number; bat_tat: boolean }) => api.patch(`/settings/greeting-gif/${id}`, { bat_tat }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật GIF chào mừng"));
      qc.invalidateQueries({ queryKey: ["settings-greeting-gif"] });
    },
  });

  const addGreetingGifMutation = useMutation({
    mutationFn: () => api.post("/settings/greeting-gif", { gif_url: newGreetingGif }),
    onSuccess: () => {
      addToast(tr("Đã thêm GIF chào mừng mới"));
      setNewGreetingGif("");
      setAddGreetingGifOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-greeting-gif"] });
    },
    onError: () => addToast(tr("Không thể thêm (link có thể đã tồn tại).")),
  });

  const toggleGreetingMessage = useMutation({
    mutationFn: ({ id, bat_tat }: { id: number; bat_tat: boolean }) => api.patch(`/settings/greeting-message/${id}`, { bat_tat }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật lời chào"));
      qc.invalidateQueries({ queryKey: ["settings-greeting-message"] });
    },
  });

  const addGreetingMessageMutation = useMutation({
    mutationFn: () => api.post("/settings/greeting-message", { noi_dung: newGreetingMessage }),
    onSuccess: () => {
      addToast(tr("Đã thêm lời chào mới"));
      setNewGreetingMessage("");
      setAddGreetingMessageOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-greeting-message"] });
    },
    onError: () => addToast(tr("Không thể thêm (nội dung có thể đã tồn tại).")),
  });

  const addExcludeNgayMutation = useMutation({
    mutationFn: () =>
      api.post("/settings/giai-trinh-exclude-ngay", {
        ngay: newExcludeNgay.ngay,
        khuVucList: newExcludeNgay.toanBo ? ["__ALL__"] : newExcludeNgay.khuVucList,
        ghiChu: newExcludeNgay.ghiChu || undefined,
        // "Tất cả khu vực" chi ap cho nuoc dang xem (2026-11-25) - server luu '__ALL__:<nuoc>'.
        quocGia: quocGiaDangXem ?? undefined,
      }),
    onSuccess: () => {
      addToast(tr("Đã thêm ngày loại trừ"));
      setNewExcludeNgay({ ngay: "", khuVucList: [], toanBo: false, ghiChu: "" });
      setAddExcludeNgayOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-giai-trinh-exclude-ngay"] });
    },
    onError: () => addToast(tr("Không thể thêm ngày loại trừ.")),
  });

  // Tu them ngay le PH (lib/ngayLeTuDong.ts backend, 2026-11-27) - cron 03:00 VN da chay hang ngay, nut nay de chay ngay.
  const ngayLeTuDongMutation = useMutation({
    mutationFn: () =>
      api.post<{ ket_qua: { nuoc: string; ok: boolean; so_ngay_le: number; them_moi: string[]; loi: string | null }[] }>(
        "/settings/giai-trinh-exclude-ngay/ngay-le-tu-dong",
        {},
      ),
    onSuccess: (d) => {
      for (const r of d.ket_qua)
        addToast(r.ok ? tr("Ngày lễ {0}: thêm {1} ngày mới ({2} ngày lễ năm nay + năm sau)", r.nuoc, r.them_moi.length, r.so_ngay_le) : tr("Ngày lễ {0}: lỗi {1}", r.nuoc, r.loi ?? ""));
      qc.invalidateQueries({ queryKey: ["settings-giai-trinh-exclude-ngay"] });
    },
    onError: () => addToast(tr("Không cập nhật được ngày lễ.")),
  });

  const deleteExcludeNgayMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/settings/giai-trinh-exclude-ngay/${id}`),
    onSuccess: () => {
      addToast(tr("Đã xóa ngày loại trừ"));
      qc.invalidateQueries({ queryKey: ["settings-giai-trinh-exclude-ngay"] });
    },
  });

  const addPartnerKeyMutation = useMutation({
    mutationFn: () =>
      api.post<PartnerApiKeyRow>("/settings/partner-keys", {
        ten_doi_tac: newPartnerKey.tenDoiTac,
        ghi_chu: newPartnerKey.ghiChu || undefined,
      }),
    onSuccess: (row) => {
      setCreatedPartnerKey({ tenDoiTac: row.ten_doi_tac, apiKey: row.api_key });
      setNewPartnerKey({ tenDoiTac: "", ghiChu: "" });
      setAddPartnerKeyOpen(false);
      qc.invalidateQueries({ queryKey: ["settings-partner-keys"] });
    },
    onError: () => addToast(tr("Không thể tạo key (tên đối tác trống?).")),
  });

  const togglePartnerKeyMutation = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) => api.patch(`/settings/partner-keys/${id}`, { active }),
    onSuccess: (_data, vars) => {
      addToast(vars.active ? tr("Đã cấp lại key") : tr("Đã thu hồi key"));
      qc.invalidateQueries({ queryKey: ["settings-partner-keys"] });
    },
  });

  // SUA 2026-10-26: 1 luot dong bo day du mat 2-3,5 phut, vuot nguong 100s cua 1 request web (Cloudflare cat, Worker dung
  // giua chung, khong ghi log) -> chay theo DOT (~50s/dot): goi lap lai voi tu_doi_tac/tich_luy toi khi done.
  const [etxTienDo, setEtxTienDo] = useState<string | null>(null);
  const runEtxSyncNowMutation = useMutation({
    // chiLienKetLada (2026-11-03): nut "Lấy ID Lada 60 ngày" - cung co che theo dot, chi ghi lien ket ca <-> ID Lada.
    mutationFn: async (chiLienKetLada: boolean) => {
      type Res = { ok: true; soCaseCapNhat: number; soLichSuMoi: number; soLichSuTrung: number; soLienKetLada: number; done: boolean; nextDoiTac: number; tongDoiTac: number; loi?: string[] };
      let tuDoiTac = 0;
      let tichLuy: { soCaseCapNhat: number; soLichSuMoi: number; soLichSuTrung: number; soLienKetLada: number; loi: string[] } | undefined;
      try {
        for (let dot = 0; dot < 60; dot++) {
          const res = await api.post<Res>("/settings/etx-giai-trinh-sync-log/chay-ngay", { tu_doi_tac: tuDoiTac, tich_luy: tichLuy, chi_lien_ket_lada: chiLienKetLada });
          if (res.done) return res;
          tuDoiTac = res.nextDoiTac;
          tichLuy = { soCaseCapNhat: res.soCaseCapNhat, soLichSuMoi: res.soLichSuMoi, soLichSuTrung: res.soLichSuTrung, soLienKetLada: res.soLienKetLada, loi: res.loi ?? [] };
          setEtxTienDo(tr("Đang chạy… đối tác {0}/{1}", tuDoiTac, res.tongDoiTac));
        }
        throw new Error("QUA_NHIEU_DOT");
      } finally {
        setEtxTienDo(null);
      }
    },
    onSuccess: (res, chiLienKetLada) => {
      if (chiLienKetLada) {
        addToast(tr("Đã lấy xong ID Lada 60 ngày: {0} đơn Lada mới/cập nhật", res.soLienKetLada) + (res.loi?.length ? ` — ${tr("lỗi")}: ${res.loi.join("; ")}` : ""));
        return;
      }
      addToast(tr("Đã chạy xong: {0} case cập nhật, {1} lịch sử mới, {2} trùng", res.soCaseCapNhat, res.soLichSuMoi, res.soLichSuTrung));
      qc.invalidateQueries({ queryKey: ["settings-etx-giai-trinh-sync-log"] });
    },
    onError: () => addToast(tr("Chạy thất bại — xem chi tiết trong bảng log bên dưới.")),
  });

  const saveNhomMutation = useMutation({
    mutationFn: () => {
      const body = { ten_nhom: nhomForm.ten_nhom.trim(), vai_tro_json: JSON.stringify(nhomForm.vai_tro_flags), bat_tat: nhomForm.bat_tat };
      return editingNhomId
        ? api.patch(`/settings/loai-de-xuat/nhom/${editingNhomId}`, body)
        : api.post("/settings/loai-de-xuat/nhom", body);
    },
    onSuccess: () => {
      addToast(editingNhomId ? tr("Đã cập nhật nhóm") : tr("Đã thêm nhóm mới"));
      setLdeNhomOpen(false);
      setEditingNhomId(null);
      setNhomForm({ ten_nhom: "", vai_tro_flags: [], bat_tat: true });
      qc.invalidateQueries({ queryKey: ["settings-lde-nhom"] });
    },
    onError: () => addToast(tr("Không thể lưu nhóm.")),
  });

  const saveOptionMutation = useMutation({
    mutationFn: () => {
      const body = { ten_option: optionForm.ten_option.trim(), stt: Number(optionForm.stt) || 0, bat_tat: optionForm.bat_tat };
      return editingOptionId
        ? api.patch(`/settings/loai-de-xuat/${editingOptionId}`, body)
        : api.post("/settings/loai-de-xuat", { nhom_id: optionNhomId, ...body });
    },
    onSuccess: () => {
      addToast(editingOptionId ? tr("Đã cập nhật option") : tr("Đã thêm option mới"));
      setLdeOptionOpen(false);
      setEditingOptionId(null);
      setOptionNhomId(null);
      setOptionForm({ ten_option: "", stt: "0", bat_tat: true });
      qc.invalidateQueries({ queryKey: ["settings-lde-options"] });
    },
    onError: () => addToast(tr("Không thể lưu option.")),
  });

  const deleteOptionMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/settings/loai-de-xuat/${id}`),
    onSuccess: () => {
      addToast(tr("Đã xóa option"));
      qc.invalidateQueries({ queryKey: ["settings-lde-options"] });
    },
    onError: () => addToast(tr("Không thể xóa option.")),
  });

  const saveKtvMutation = useMutation({
    // 2 loi goi: POST goc (ten_hien_thi/sdt/ghi_chu, dung chung voi CSKH) upsert truoc de dam bao
    // dong ton tai, roi PATCH rieng .../dat-mua-lk (Admin-only, 4 cot moi migration 0067) - man
    // hinh Settings chi Admin vao duoc (xem ROLE_MODULES) nen gop 1 form/1 nut Luu duy nhat cho don
    // gian, khong can tach UI theo quyen.
    mutationFn: async () => {
      await api.post("/settings/ktv-lien-he", {
        ma_ktv: ktvForm.ma_ktv,
        ten_hien_thi: ktvForm.ten_hien_thi || undefined,
        sdt: ktvForm.sdt,
        ghi_chu: ktvForm.ghi_chu || undefined,
      });
      await api.patch(`/settings/ktv-lien-he/${encodeURIComponent(ktvForm.ma_ktv.trim())}/dat-mua-lk`, {
        gmail: ktvForm.gmail || null,
        vai_tro_ktv: ktvForm.vai_tro_ktv || null,
        giam_sat_quan_ly: ktvForm.giam_sat_quan_ly || null,
        email_dang_nhap: ktvForm.email_dang_nhap || null,
      });
    },
    onSuccess: () => {
      addToast(editingKtvMa ? tr("Đã cập nhật KTV") : tr("Đã thêm KTV"));
      setKtvModalOpen(false);
      setEditingKtvMa(null);
      setKtvForm({ ma_ktv: "", ten_hien_thi: "", sdt: "", ghi_chu: "", gmail: "", vai_tro_ktv: "", giam_sat_quan_ly: "", email_dang_nhap: "" });
      qc.invalidateQueries({ queryKey: KTV_PHONE_QUERY_KEY });
    },
    onError: () => addToast(tr("Không thể lưu, thử lại sau.")),
  });

  // Cap tai khoan placeholder cho KTV da ghep "Email đăng nhập" TU TRUOC nhung chua tung dang nhap
  // Google that (2026-08-15: phat hien "Người nhận hàng" chỉ hiện 4/460 KTV vì dat_don_hang/
  // phieu_xuat_kho.nguoi_nhan_hang la FK that toi users(email) - xem provisionPlaceholderUser
  // backend). Cac lan ghep MOI sau nay tu dong duoc cap (hook o PATCH .../dat-mua-lk va
  // import/commit) - nut nay chi bu du lieu cu, bam lai nhieu lan cung an toan (idempotent).
  const backfillUsersMutation = useMutation({
    mutationFn: () => api.post<{ ok: boolean; checked: number }>("/settings/ktv-lien-he/backfill-users", {}),
    onSuccess: (res) => addToast(tr("Đã kiểm tra {0} KTV đã ghép email - tự động cấp tài khoản trước cho người chưa đăng nhập lần nào", res.checked)),
    onError: () => addToast(tr("Không thể cấp tài khoản, thử lại sau.")),
  });

  const deleteKtvMutation = useMutation({
    mutationFn: (ma: string) => api.delete(`/settings/ktv-lien-he/${encodeURIComponent(ma)}`),
    onSuccess: () => {
      addToast(tr("Đã xóa số điện thoại KTV"));
      qc.invalidateQueries({ queryKey: KTV_PHONE_QUERY_KEY });
    },
    onError: () => addToast(tr("Không thể xóa, thử lại sau.")),
  });

  const lyDoColumns: Column<LyDoRow>[] = [
    { key: "ten_ly_do", header: tr("Tên lý do"), render: (r) => <span className="font-medium">{r.ten_ly_do}</span> },
    cotBanDich<LyDoRow>("settings_ly_do", ["settings-ly-do"]),
    {
      key: "quoc_gia",
      header: tr("Quốc gia"),
      render: (r) => {
        const ds = dsNuocLyDo(r.quoc_gia);
        return (
          <div className="flex flex-wrap gap-1">
            {nuocLyDo.map((ma) => {
              const co = ds.length === 0 || ds.includes(ma);
              return (
                <button
                  key={ma}
                  type="button"
                  onClick={() => batTatNuocLyDo(r, ma)}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${co ? "bg-[#0071e3] text-white" : "bg-[var(--line)] text-[var(--ink-400)]"}`}
                  title={co ? tr("Bấm để bỏ quốc gia này") : tr("Bấm để thêm quốc gia này")}
                >
                  {ma}
                </button>
              );
            })}
          </div>
        );
      },
    },
    { key: "bat_tat", header: tr("Bật / Tắt"), render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleReason.mutate({ id: r.id, field: "bat_tat", value: !r.bat_tat })} /> },
    {
      key: "thuoc_thieu_linh_kien",
      header: tr("Thuộc thiếu linh kiện"),
      render: (r) => <ToggleSwitch checked={!!r.thuoc_thieu_linh_kien} onChange={() => toggleReason.mutate({ id: r.id, field: "thuoc_thieu_linh_kien", value: !r.thuoc_thieu_linh_kien })} />,
    },
    {
      key: "thuoc_tranh_chap",
      header: tr("Thuộc tranh chấp"),
      render: (r) => <ToggleSwitch checked={!!r.thuoc_tranh_chap} onChange={() => toggleReason.mutate({ id: r.id, field: "thuoc_tranh_chap", value: !r.thuoc_tranh_chap })} />,
    },
    {
      key: "phan_loai",
      header: tr("Phân loại"),
      // Gia tri luu tieng Viet (khoa so sanh); chi dich nhan hien thi.
      render: (r) => (
        <select
          value={r.phan_loai ?? ""}
          onChange={(e) => doiPhanLoai.mutate({ id: r.id, phan_loai: e.target.value || null })}
          className="focus-ring border border-[var(--line)] rounded-lg px-2 py-1 text-xs bg-white"
        >
          <option value="">{tr("— Chưa phân loại —")}</option>
          {PHAN_LOAI_LY_DO.map((p) => (
            <option key={p} value={p}>
              {tr(p)}
            </option>
          ))}
        </select>
      ),
    },
  ];

  const lyDoChamColumns: Column<LyDoChamMuaLkRow>[] = [
    { key: "stt", header: "STT", render: (r) => <span className="text-xs text-[var(--ink-500)]">{r.stt}</span> },
    { key: "ten_ly_do", header: tr("Tên lý do"), render: (r) => <span className="font-medium">{r.ten_ly_do}</span> },
    cotBanDich<LyDoChamMuaLkRow>("settings_ly_do_cham", ["settings-ly-do-cham"]),
    {
      key: "he_thong_su_dung",
      header: tr("Hệ thống sử dụng"),
      render: (r) => (
        <div className="flex gap-1 flex-wrap">
          {r.he_thong_su_dung.includes("Mua hàng") && <span className="text-xs bg-[var(--ocean-100)] text-[var(--ocean-700)] rounded px-1.5 py-0.5">{tr("Mua hàng")}</span>}
          {r.he_thong_su_dung.includes("Bảo hành") && <span className="text-xs bg-[var(--teal-100)] text-[var(--teal-600)] rounded px-1.5 py-0.5">{tr("Bảo hành")}</span>}
        </div>
      ),
    },
    {
      key: "quan_ly_don_thieu_linh_kien",
      header: tr("Tự tạo ticket Thiếu LK"),
      render: (r) => (
        <ToggleSwitch
          checked={!!r.quan_ly_don_thieu_linh_kien}
          onChange={() => toggleLyDoChamMutation.mutate({ id: r.id, field: "quan_ly_don_thieu_linh_kien", value: !r.quan_ly_don_thieu_linh_kien })}
        />
      ),
    },
    {
      key: "bat_tat",
      header: tr("Bật / Tắt"),
      render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleLyDoChamMutation.mutate({ id: r.id, field: "bat_tat", value: !r.bat_tat })} />,
    },
    {
      key: "action",
      header: "",
      render: (r) => (
        <button className="text-xs text-[var(--ocean-600)] hover:underline" onClick={() => openEditLyDoCham(r)}>
          {tr("Sửa")}</button>
      ),
    },
  ];

  const loaiViPhamColumns: Column<LoaiViPhamRow>[] = [
    { key: "stt", header: "STT", render: (r) => <span className="text-xs text-[var(--ink-500)]">{r.stt}</span> },
    { key: "ten_loi", header: tr("Lỗi"), render: (r) => <span className="font-medium">{r.ten_loi}</span> },
    cotBanDich<LoaiViPhamRow>("settings_loai_vi_pham", ["settings-loai-vi-pham"]),
    { key: "nhom_loi", header: tr("Nhóm lỗi"), render: (r) => <span className="text-xs text-[var(--ink-600)]">{r.nhom_loi}</span> },
    cotBanDich<LoaiViPhamRow>("settings_loai_vi_pham", ["settings-loai-vi-pham"], "nhom_loi"),
    { key: "diem_the", header: tr("Điểm thẻ"), render: (r) => <span className="text-xs">{r.diem_the}</span> },
    {
      key: "bat_buoc_ghi_chu",
      header: tr("Bắt buộc ghi chú"),
      render: (r) => (
        <ToggleSwitch checked={!!r.bat_buoc_ghi_chu} onChange={() => toggleLoaiViPhamMutation.mutate({ id: r.id, field: "bat_buoc_ghi_chu", value: !r.bat_buoc_ghi_chu })} />
      ),
    },
    {
      key: "bat_tat",
      header: tr("Bật / Tắt"),
      render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleLoaiViPhamMutation.mutate({ id: r.id, field: "bat_tat", value: !r.bat_tat })} />,
    },
    {
      key: "action",
      header: "",
      render: (r) => (
        <button className="text-xs text-[var(--ocean-600)] hover:underline" onClick={() => openEditLoaiViPham(r)}>
          {tr("Sửa")}</button>
      ),
    },
  ];

  const phanLoaiColumns: Column<PhanLoaiTranhChapRow>[] = [
    { key: "ten_phan_loai", header: tr("Tên phân loại"), render: (r) => <span className="font-medium">{r.ten_phan_loai}</span> },
    cotBanDich<PhanLoaiTranhChapRow>("settings_phan_loai_tranh_chap", ["settings-phan-loai-tranh-chap"]),
    { key: "bat_tat", header: tr("Bật / Tắt"), render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => togglePhanLoai.mutate({ id: r.id, bat_tat: !r.bat_tat })} /> },
  ];

  const lyDoTonColumns: Column<LyDoTonTranhChapRow>[] = [
    { key: "ten_ly_do", header: tr("Lý do tồn tranh chấp"), render: (r) => <span className="font-medium">{r.ten_ly_do}</span> },
    cotBanDich<LyDoTonTranhChapRow>("settings_ly_do_ton_tranh_chap", ["settings-ly-do-ton-tranh-chap"]),
    { key: "bat_tat", header: tr("Bật / Tắt"), render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleLyDoTon.mutate({ id: r.id, bat_tat: !r.bat_tat })} /> },
  ];

  const ketQuaColumns: Column<KetQuaXuLyTranhChapRow>[] = [
    { key: "ten_ket_qua", header: tr("Tên kết quả"), render: (r) => <span className="font-medium">{r.ten_ket_qua}</span> },
    cotBanDich<KetQuaXuLyTranhChapRow>("settings_ket_qua_xu_ly_tranh_chap", ["settings-ket-qua-xu-ly-tranh-chap"]),
    { key: "bat_tat", header: tr("Bật / Tắt"), render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleKetQua.mutate({ id: r.id, bat_tat: !r.bat_tat })} /> },
  ];

  const loaiYeuCauBoQuaLapColumns: Column<LoaiYeuCauBoQuaLapRow>[] = [
    { key: "loai_yeu_cau", header: tr("Loại yêu cầu"), render: (r) => <span className="font-medium">{r.loai_yeu_cau}</span> },
    cotBanDich<LoaiYeuCauBoQuaLapRow>("settings_loai_yeu_cau_bo_qua_lap", ["settings-loai-yeu-cau-bo-qua-lap"]),
    {
      key: "bat_tat",
      header: tr("Đang bỏ qua"),
      render: (r) => (
        <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleLoaiYeuCauBoQuaLap.mutate({ id: r.id, bat_tat: !r.bat_tat })} />
      ),
    },
    { key: "nguoi_cap_nhat", header: tr("Người cập nhật"), render: (r) => <span className="text-xs">{r.nguoi_cap_nhat ? formatPersonDisplay(r.nguoi_cap_nhat, personDir) : "—"}</span> },
  ];

  const loaiYeuCauDoiTraColumns: Column<LoaiYeuCauDoiTraRow>[] = [
    { key: "loai_yeu_cau", header: tr("Loại yêu cầu"), render: (r) => <span className="font-medium">{r.loai_yeu_cau}</span> },
    cotBanDich<LoaiYeuCauDoiTraRow>("settings_loai_yeu_cau_doi_tra", ["settings-loai-yeu-cau-doi-tra"]),
    {
      key: "bat_tat",
      header: tr("Đang áp dụng"),
      render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleLoaiYeuCauDoiTra.mutate({ id: r.id, bat_tat: !r.bat_tat })} />,
    },
    { key: "nguoi_cap_nhat", header: tr("Người cập nhật"), render: (r) => <span className="text-xs">{r.nguoi_cap_nhat ? formatPersonDisplay(r.nguoi_cap_nhat, personDir) : "—"}</span> },
  ];

  const luuYLoiLinhKienDoiTraColumns: Column<LuuYLoiLinhKienDoiTraRow>[] = [
    { key: "luu_y_loi_linh_kien", header: tr("Lưu ý lỗi linh kiện"), render: (r) => <span className="font-medium">{r.luu_y_loi_linh_kien}</span> },
    cotBanDich<LuuYLoiLinhKienDoiTraRow>("settings_luu_y_loi_linh_kien_doi_tra", ["settings-luu-y-loi-linh-kien-doi-tra"]),
    {
      key: "bat_tat",
      header: tr("Đang áp dụng"),
      render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleLuuYLoiLinhKienDoiTra.mutate({ id: r.id, bat_tat: !r.bat_tat })} />,
    },
    { key: "nguoi_cap_nhat", header: tr("Người cập nhật"), render: (r) => <span className="text-xs">{r.nguoi_cap_nhat ? formatPersonDisplay(r.nguoi_cap_nhat, personDir) : "—"}</span> },
  ];

  const greetingGifColumns: Column<GreetingGifRow>[] = [
    {
      key: "gif_url",
      header: "GIF",
      render: (r) => (
        <a href={r.gif_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[var(--ocean-600)] hover:underline">
          <img src={r.gif_url} alt="" className="w-10 h-10 object-cover rounded-md" />
          <span className="text-xs break-all">{r.gif_url}</span>
        </a>
      ),
    },
    { key: "bat_tat", header: tr("Bật / Tắt"), render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleGreetingGif.mutate({ id: r.id, bat_tat: !r.bat_tat })} /> },
  ];

  const greetingMessageColumns: Column<GreetingMessageRow>[] = [
    { key: "noi_dung", header: tr("Nội dung"), render: (r) => <span className="font-medium">{r.noi_dung}</span> },
    { key: "bat_tat", header: tr("Bật / Tắt"), render: (r) => <ToggleSwitch checked={!!r.bat_tat} onChange={() => toggleGreetingMessage.mutate({ id: r.id, bat_tat: !r.bat_tat })} /> },
  ];

  // "Ngày tạo" + sap xep (2026-11-25, v1.656, chu he thong): mac dinh moi tao truoc. created_at = DEFAULT datetime('now') = gio UTC
  // (migration 0046) -> hien thi cong 7 gio (gio VN); so sanh chuoi UTC van dung thu tu.
  const excludeNgayColumns: Column<GiaiTrinhExcludeNgayRow>[] = [
    { key: "ngay", header: tr("Ngày"), sortKey: "ngay", render: (r) => <span className="font-mono font-medium">{r.ngay}</span> },
    {
      key: "created_at",
      header: tr("Ngày tạo"),
      sortKey: "created_at",
      render: (r) => <span className="text-xs whitespace-nowrap">{gioVnTuUtc(r.created_at)}</span>,
    },
    {
      key: "khu_vuc",
      header: tr("Khu vực"),
      render: (r) => {
        // Dong "toan bo" gan theo nuoc: '__ALL__:<nuoc>' ('__ALL__' tran = du lieu cu, coi la VN).
        if (r.khu_vuc === "__ALL__" || r.khu_vuc.startsWith("__ALL__:")) {
          const nuoc = r.khu_vuc.split(":")[1] ?? "VN";
          return <span className="font-semibold text-[var(--coral-500)]">{tr("Tất cả khu vực")} ({nuoc})</span>;
        }
        return shortKhuVuc(r.khu_vuc);
      },
    },
    { key: "ghi_chu", header: tr("Ghi chú"), render: (r) => <span className="text-xs text-[var(--ink-600)]">{r.ghi_chu ?? "—"}</span> },
    { key: "nguoi_tao", header: tr("Người tạo"), render: (r) => <span className="text-xs">{r.nguoi_tao ? formatPersonDisplay(r.nguoi_tao, personDir) : "—"}</span> },
    {
      key: "action",
      header: "",
      render: (r) => (
        <button className="text-xs text-[var(--coral-500)] hover:underline" onClick={() => deleteExcludeNgayMutation.mutate(r.id)}>
          {tr("Xóa")}</button>
      ),
    },
  ];

  const etxSyncLogColumns: Column<EtxSyncLogRow>[] = [
    {
      key: "created_at",
      header: tr("Thời điểm gọi"),
      render: (r) => <span className="text-xs text-[var(--ink-400)] whitespace-nowrap">{r.created_at}</span>,
    },
    {
      key: "ok",
      header: tr("Kết quả"),
      render: (r) =>
        r.ok ? <span className="text-[var(--teal-500)] font-semibold">{tr("Thành công")}</span> : <span className="text-[var(--coral-500)] font-semibold">{tr("Thất bại")}</span>,
    },
    { key: "so_case_cap_nhat", header: tr("Số case cập nhật"), render: (r) => <span>{r.so_case_cap_nhat}</span> },
    { key: "so_lich_su_moi", header: tr("Lịch sử ghi nhận mới"), render: (r) => <span>{r.so_lich_su_moi}</span> },
    { key: "so_lich_su_trung", header: tr("Lịch sử trùng"), render: (r) => <span>{r.so_lich_su_trung}</span> },
    {
      key: "error",
      header: tr("Chi tiết lỗi"),
      render: (r) => <span className="text-xs text-[var(--ink-600)]">{r.error ?? "—"}</span>,
    },
  ];

  const partnerKeyColumns: Column<PartnerApiKeyRow>[] = [
    { key: "ten_doi_tac", header: tr("Đối tác"), render: (r) => <span className="font-medium">{r.ten_doi_tac}</span> },
    { key: "api_key", header: "API Key", render: (r) => <span className="font-mono text-xs">{r.api_key}</span> },
    {
      key: "active",
      header: tr("Trạng thái"),
      render: (r) =>
        r.active ? (
          <span className="text-[var(--teal-500)] font-semibold">{tr("Đang hoạt động")}</span>
        ) : (
          <span className="text-[var(--coral-500)] font-semibold">{tr("Đã thu hồi")}</span>
        ),
    },
    { key: "ghi_chu", header: tr("Ghi chú"), render: (r) => <span className="text-xs text-[var(--ink-600)]">{r.ghi_chu ?? "—"}</span> },
    {
      key: "created_at",
      header: tr("Ngày tạo"),
      render: (r) => (
        <span className="text-xs text-[var(--ink-400)]">
          {r.created_at}
          {r.created_by ? ` · ${formatPersonDisplay(r.created_by, personDir)}` : ""}
        </span>
      ),
    },
    {
      key: "action",
      header: "",
      render: (r) => (
        <button
          className={r.active ? "text-xs text-[var(--coral-500)] hover:underline" : "text-xs text-[var(--ocean-600)] hover:underline"}
          onClick={() => togglePartnerKeyMutation.mutate({ id: r.id, active: !r.active })}
        >
          {r.active ? tr("Thu hồi") : tr("Cấp lại")}
        </button>
      ),
    },
  ];


  const ktvColumns: Column<KtvLienHeRow>[] = [
    { key: "ma_ktv", header: tr("Mã KTV"), render: (r) => <span className="font-mono text-xs">{r.ma_ktv}</span> },
    { key: "ten_hien_thi", header: tr("Tên hiển thị"), render: (r) => <span className="font-medium">{r.ten_hien_thi ?? "—"}</span> },
    { key: "sdt", header: tr("Số điện thoại"), render: (r) => <span className="font-mono">{r.sdt ?? "—"}</span> },
    { key: "vai_tro_ktv", header: tr("Vai trò"), render: (r) => <span className="text-xs">{r.vai_tro_ktv ?? "—"}</span> },
    { key: "gmail", header: "Gmail", render: (r) => <span className="text-xs">{r.gmail ?? "—"}</span> },
    { key: "giam_sat_quan_ly", header: tr("Giám sát"), render: (r) => <span className="text-xs">{r.giam_sat_quan_ly ?? "—"}</span> },
    {
      key: "email_dang_nhap",
      header: tr("Tài khoản đăng nhập"),
      render: (r) => (r.email_dang_nhap ? <span className="text-xs">{r.email_dang_nhap}</span> : <span className="text-xs text-[var(--ink-400)] italic">{tr("Chưa ghép")}</span>),
    },
    { key: "ghi_chu", header: tr("Ghi chú"), render: (r) => <span className="text-xs text-[var(--ink-600)]">{r.ghi_chu ?? "—"}</span> },
    { key: "nguoi_cap_nhat", header: tr("Người cập nhật"), render: (r) => <span className="text-xs">{r.nguoi_cap_nhat ? formatPersonDisplay(r.nguoi_cap_nhat, personDir) : "—"}</span> },
    { key: "ngay_cap_nhat", header: tr("Ngày cập nhật"), render: (r) => <span className="text-xs">{r.ngay_cap_nhat}</span> },
    ...(KTV_LIST_LOCKED
      ? []
      : [
          {
            key: "action",
            header: "",
            className: "text-right whitespace-nowrap",
            render: (r: KtvLienHeRow) => (
              <div className="flex gap-2 justify-end">
                <button
                  className="text-xs text-[var(--ocean-600)] hover:underline"
                  onClick={() => {
                    setEditingKtvMa(r.ma_ktv);
                    setKtvForm({
                      ma_ktv: r.ma_ktv, ten_hien_thi: r.ten_hien_thi ?? "", sdt: r.sdt ?? "", ghi_chu: r.ghi_chu ?? "",
                      gmail: r.gmail ?? "", vai_tro_ktv: r.vai_tro_ktv ?? "", giam_sat_quan_ly: r.giam_sat_quan_ly ?? "", email_dang_nhap: r.email_dang_nhap ?? "",
                    });
                    setKtvModalOpen(true);
                  }}
                >
                  {tr("Sửa")}</button>
                <button className="text-xs text-[var(--coral-500)] hover:underline" onClick={() => deleteKtvMutation.mutate(r.ma_ktv)}>
                  {tr("Xóa")}</button>
              </div>
            ),
          } satisfies Column<KtvLienHeRow>,
        ]),
  ];

  // Đợt E (v1.727): danh sách mục cấu hình dùng chung cho cột 2 (MucConHoacTab) + tên bảng trên dải trên (tenMuc)
  const dsTab = [
        ...(isPH ? [{ key: "nhom-tram-ph", label: tr("Nhóm trạm PH") }] : []),
        { key: "ly-do", label: tr("Lý do chậm") },
        { key: "loai-vi-pham", label: tr("Loại lỗi vi phạm") },
        { key: "ktv-lien-he", label: tr("Danh sách KTV") },
        { key: "phan-loai-tranh-chap", label: tr("Phân loại tranh chấp") },
        { key: "ket-qua-xu-ly-tranh-chap", label: tr("Kết quả xử lý tranh chấp") },
        { key: "ly-do-ton-tranh-chap", label: tr("Lý do tồn tranh chấp") },
        { key: "loai-yeu-cau-bo-qua-lap", label: tr("Bỏ qua đánh giá lặp") },
        { key: "theo-doi-doi-tra", label: tr("Theo dõi đổi trả") },
        { key: "loi-chao", label: tr("Lời chào") },
        { key: "popup-giai-trinh-xong", label: tr("Popup giải trình xong") },
        { key: "giai-trinh-exclude-ngay", label: tr("Ngày loại trừ giải trình") },
        { key: "sheet-urls", label: tr("Link đồng bộ Google Sheet") },
        { key: "partner-keys", label: tr("API đối tác") },
        { key: "etx-giai-trinh-sync-log", label: tr("Đồng bộ giải trình B2B (ETX)") },
        { key: "mua-hang", label: tr("Mua hàng") },
        { key: "google-drive", label: "Google Drive" },
        { key: "quy-doi-tinh", label: tr("Quy đổi tỉnh") },
        { key: "quoc-gia", label: tr("Quốc gia") },
  ];
  const tenMuc = dsTab.find((x) => x.key === tab)?.label ?? tr("Danh sách");

  return (
    <ThemCtx.Provider value={KHUNG_MOI ? dangKyThem : null}>
    <div className="anim-in">
      {KHUNG_MOI && dsThem.length > 0 && (
        <ThanhViec
          buoc={tr("Danh mục")}
          moTa={tr("Thêm dòng mới vào danh mục của tab đang mở")}
          chinh={{ label: dsThem[0].label, onClick: dsThem[0].onClick }}
          phu={dsThem.slice(1).map((x) => ({ label: x.label, onClick: x.onClick }))}
        />
      )}
      <MucConHoacTab
        tieuDe={tr("Mục cấu hình")}
        active={tab}
        onChange={setTab}
        tabs={dsTab}
      />
      {isPH && tab === "nhom-tram-ph" && <PhReportGroupSettings />}
      {tab === "quy-doi-tinh" && <TinhQuyDoiSettings />}
      {tab === "quoc-gia" && <QuocGiaSettings />}
      {tab === "google-drive" && (
        <div className="mt-4 max-w-xl">
          <Card>
            <div className="text-sm text-[var(--ink-600)] mb-3">
              {tr("Tài khoản Google được dùng để lưu ảnh linh kiện lên Drive. Ảnh sẽ thuộc dung lượng lưu trữ của chính tài khoản này (không phải Service Account — Service Account không có dung lượng lưu trữ riêng nên không thể tạo file).")}</div>
            {driveStatus?.connected ? (
              <div className="space-y-2">
                <div className="text-sm">
                  {tr("✅ Đã kết nối:")} <b>{driveStatus.google_email}</b>
                </div>
                <div className="text-xs text-[var(--ink-500)]">
                  {tr("Kết nối bởi")} {driveStatus.authorized_by}  {tr("lúc")} {driveStatus.authorized_at}
                </div>
                <Btn variant="ghost" size="sm" onClick={() => { window.location.href = "/api/settings/google-drive/authorize"; }}>
                  {tr("🔄 Kết nối lại (đổi tài khoản khác)")}</Btn>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-sm text-[var(--coral-600)]">{tr("⚠ Chưa kết nối — tải ảnh linh kiện sẽ báo lỗi cho đến khi kết nối.")}</div>
                <Btn size="sm" onClick={() => { window.location.href = "/api/settings/google-drive/authorize"; }}>
                  {tr("Kết nối tài khoản Google Drive")}</Btn>
              </div>
            )}
          </Card>
        </div>
      )}
      {tab === "ly-do" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Cấu hình danh sách lý do chậm dùng khi giải trình ca tồn. Đánh dấu \"Thuộc thiếu linh kiện\" để đẩy ca vào module")} <b>{tr("Ca thiếu linh kiện")}</b>.
            </div>
            <div className="flex gap-2 shrink-0">
              <Btn
                variant="ghost"
                size="sm"
                onClick={() =>
                  exportRowsToExcel(reasons?.rows ?? [], "ly_do_cham.xlsx", "Data", {
                    id: "ID",
                    ten_ly_do: "Tên lý do",
                    bat_tat: "Bật / Tắt",
                    thuoc_thieu_linh_kien: "Thuộc thiếu linh kiện",
                    thuoc_tranh_chap: "Thuộc tranh chấp",
                    phan_loai: "Phân loại",
                  })
                }
              >
                {tr("⬇ Xuất Excel")}</Btn>
              <NutThem label={tr("+ Thêm lý do")} onClick={() => setAddOpen(true)} />
            </div>
          </div>
          <PaginatedTable
            columns={lyDoColumns}
            rows={(reasons?.rows ?? []).slice((lyDoPage - 1) * PAGE_SIZE, lyDoPage * PAGE_SIZE)}
            isLoading={false}
            isError={false}
            page={lyDoPage}
            pageSize={PAGE_SIZE}
            total={(reasons?.rows ?? []).length}
            onPageChange={setLyDoPage}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa có lý do chậm nào.")}
            tieuDe={tenMuc}
            storageKey="settings-ly-do"
          />
        </div>
      )}
      {tab === "loai-vi-pham" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Danh mục \"Loại lỗi vi phạm\" — CSKH chọn từ đây khi kết luận cấp 1 cho từng lỗi trong màn hình gọi khảo sát. Tắt 1 dòng sẽ ẩn khỏi danh sách chọn nhưng KHÔNG đổi dữ liệu đã ghi trước đó.")}</div>
            <NutThem label={tr("+ Thêm loại lỗi")} onClick={openAddLoaiViPham} />
          </div>
          <PaginatedTable
            columns={loaiViPhamColumns}
            rows={(loaiViPhamRows?.rows ?? []).slice((loaiViPhamPage - 1) * PAGE_SIZE, loaiViPhamPage * PAGE_SIZE)}
            isLoading={false}
            isError={false}
            page={loaiViPhamPage}
            pageSize={PAGE_SIZE}
            total={(loaiViPhamRows?.rows ?? []).length}
            onPageChange={setLoaiViPhamPage}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa có loại lỗi vi phạm nào.")}
            tieuDe={tenMuc}
            storageKey="settings-loai-vi-pham"
          />
        </div>
      )}
      {tab === "ktv-lien-he" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Danh sách KTV — số điện thoại hiển thị cạnh tên KTV ở các màn hình CSKH gọi khảo sát (CSKH vẫn tự thêm/sửa/xóa được bằng cách bấm vào tên KTV khi xem 1 ca). Vai trò/Gmail/Giám sát/Tài khoản đăng nhập chỉ dùng cho module \"Đặt mua linh kiện\".")}{KTV_LIST_LOCKED && (
                <div className="mt-1.5 text-[var(--amber-600)] font-medium">
                  {tr("🔒 Đã khoá thêm/sửa/xóa/nhập file tại đây — danh sách này được đồng bộ tự động (hàng giờ) từ hệ thống \"Đặt mua linh kiện\" độc lập. Chỉ xem/xuất Excel.")}</div>
              )}
            </div>
            <div className="flex gap-2 shrink-0">
              <Btn
                variant="ghost"
                size="sm"
                onClick={() =>
                  exportRowsToExcel(ktvLienHe?.rows ?? [], "sdt_ky_thuat_vien.xlsx", "Data", {
                    ma_ktv: "Mã KTV",
                    ten_hien_thi: tr("Tên hiển thị"),
                    sdt: "Số điện thoại",
                    ghi_chu: "Ghi chú",
                    gmail: "Gmail",
                    vai_tro_ktv: "Vai trò KTV",
                    giam_sat_quan_ly: "Giám sát quản lý",
                    email_dang_nhap: "Email đăng nhập",
                    nguoi_cap_nhat: "Người cập nhật",
                    ngay_cap_nhat: "Ngày cập nhật",
                  })
                }
              >
                {tr("⬇ Xuất Excel")}</Btn>
              <Btn
                variant="ghost"
                size="sm"
                onClick={() => backfillUsersMutation.mutate()}
                disabled={backfillUsersMutation.isPending}
                title={tr("Cấp tài khoản trước cho KTV đã ghép \"Email đăng nhập\" nhưng chưa từng đăng nhập Google lần nào - giúp họ hiện ra trong danh sách \"Người nhận hàng\" ngay cả khi chưa đăng nhập")}
              >
                {backfillUsersMutation.isPending ? tr("Đang cấp...") : tr("🔑 Cấp tài khoản trước cho KTV chưa đăng nhập")}
              </Btn>
              {!KTV_LIST_LOCKED && (
                <NutThem label={tr("+ Thêm SĐT")} onClick={() => {
                    setEditingKtvMa(null);
                    setKtvForm({ ma_ktv: "", ten_hien_thi: "", sdt: "", ghi_chu: "", gmail: "", vai_tro_ktv: "", giam_sat_quan_ly: "", email_dang_nhap: "" });
                    setKtvModalOpen(true);
                  }} />
              )}
            </div>
          </div>
          {!KTV_LIST_LOCKED && (
            <ImportUploader<KtvImportSummary>
              description={
                <>
                  {tr("Nhập hàng loạt KTV từ file Excel/CSV. Bắt buộc:")} <b className="font-mono">ma_ktv</b>{tr(". Tùy chọn:")} <b className="font-mono">sdt</b>, <b className="font-mono">ten_hien_thi</b>, <b className="font-mono">ghi_chu</b>, <b className="font-mono">gmail</b>, <b className="font-mono">vai_tro_ktv</b> (KTV/CTV/Tram/Ve tinh), <b className="font-mono">giam_sat_quan_ly</b>, <b className="font-mono">email_dang_nhap</b>{tr(". Mã KTV đã có sẽ được cập nhật — 4 cột cuối chỉ ghi đè nếu ô có giá trị.")}</>
              }
              templateUrl="/api/settings/ktv-lien-he/template"
              previewUrl="/settings/ktv-lien-he/import/preview"
              commitUrl="/settings/ktv-lien-he/import/commit"
              buildBody={(rows) => ({ rows })}
              renderSummary={(s) => (
                <div className="grid grid-cols-2 gap-3 mb-2">
                  <StatCard label={tr("Sẵn sàng ghi")} value={s.thanhCong} tone="teal" />
                  <StatCard label={tr("Dòng lỗi")} value={s.loi} tone={s.loi > 0 ? "amber" : "gray"} />
                </div>
              )}
              getErrors={(s) => s.errors}
              successMessage={(s) => tr("Import thành công: {0} SĐT kỹ thuật viên", s.thanhCong)}
              invalidateKeys={[KTV_PHONE_QUERY_KEY]}
            />
          )}
          <PaginatedTable
            columns={ktvColumns}
            rows={(ktvLienHe?.rows ?? []).slice((ktvPage - 1) * PAGE_SIZE, ktvPage * PAGE_SIZE)}
            isLoading={false}
            isError={false}
            page={ktvPage}
            pageSize={PAGE_SIZE}
            total={(ktvLienHe?.rows ?? []).length}
            onPageChange={setKtvPage}
            rowKey={(r) => r.ma_ktv}
            emptyText={tr("Chưa có số điện thoại KTV nào.")}
            tieuDe={tenMuc}
            storageKey="settings-ktv-lien-he"
          />
        </div>
      )}

      {tab === "phan-loai-tranh-chap" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Danh mục phân loại dùng khi KSNB Đối tác \"Tiếp nhận\" 1 ca tranh chấp (module")} <b>{tr("Tranh chấp, KN")}</b>).
            </div>
            <NutThem label={tr("+ Thêm phân loại")} onClick={() => setAddPhanLoaiOpen(true)} />
          </div>
          <PaginatedTable
            columns={phanLoaiColumns}
            rows={(phanLoaiTranhChap?.rows ?? []).slice((phanLoaiPage - 1) * PAGE_SIZE, phanLoaiPage * PAGE_SIZE)}
            isLoading={false}
            isError={false}
            page={phanLoaiPage}
            pageSize={PAGE_SIZE}
            total={(phanLoaiTranhChap?.rows ?? []).length}
            onPageChange={setPhanLoaiPage}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa có phân loại tranh chấp nào.")}
            tieuDe={tenMuc}
            storageKey="settings-phan-loai-tranh-chap"
          />
        </div>
      )}

      {tab === "ly-do-ton-tranh-chap" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Danh mục bắt buộc chọn khi ghi log xử lý trong")} <b>{tr("Tranh chấp, KN")}</b>  {tr("(trừ khi log đóng tiến trình) — trả lời câu hỏi \"vì sao ca vẫn còn tồn ở lần cập nhật này\".")}</div>
            <NutThem label={tr("+ Thêm lý do")} onClick={() => setAddLyDoTonOpen(true)} />
          </div>
          <PaginatedTable
            columns={lyDoTonColumns}
            rows={(lyDoTonTranhChap?.rows ?? []).slice((lyDoTonPage - 1) * PAGE_SIZE, lyDoTonPage * PAGE_SIZE)}
            isLoading={false}
            isError={false}
            page={lyDoTonPage}
            pageSize={PAGE_SIZE}
            total={(lyDoTonTranhChap?.rows ?? []).length}
            onPageChange={setLyDoTonPage}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa có lý do tồn tranh chấp nào.")}
            tieuDe={tenMuc}
            storageKey="settings-ly-do-ton-tranh-chap"
          />
        </div>
      )}

      {tab === "ket-qua-xu-ly-tranh-chap" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Danh mục \"Kết quả xử lý\" bắt buộc chọn khi đóng 1 tiến trình tranh chấp với trạng thái \"Đã kết thúc tranh chấp\" (module")} <b>{tr("Tranh chấp, KN")}</b>).
            </div>
            <NutThem label={tr("+ Thêm kết quả")} onClick={() => setAddKetQuaOpen(true)} />
          </div>
          <PaginatedTable
            columns={ketQuaColumns}
            rows={(ketQuaXuLyTranhChap?.rows ?? []).slice((ketQuaPage - 1) * PAGE_SIZE, ketQuaPage * PAGE_SIZE)}
            isLoading={false}
            isError={false}
            page={ketQuaPage}
            pageSize={PAGE_SIZE}
            total={(ketQuaXuLyTranhChap?.rows ?? []).length}
            onPageChange={setKetQuaPage}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa có kết quả xử lý nào.")}
            tieuDe={tenMuc}
            storageKey="settings-ket-qua-xu-ly-tranh-chap"
          />
        </div>
      )}

      {tab === "loai-yeu-cau-bo-qua-lap" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Case có \"Loại yêu cầu\" trong danh sách này (vd: Dán tem, poster siêu thị…) sẽ được loại hoàn toàn khỏi phạm vi xét")} <b>{tr("Ca lặp")}</b>  {tr("— không tính vào \"cần rà soát\" và không tham gia ghép cặp lặp, giống điều kiện \"Hình thức bảo hành ≠ Gọi điện tư vấn\" có sẵn.")}</div>
            <NutThem label={tr("+ Thêm loại yêu cầu")} onClick={() => setAddLoaiYeuCauBoQuaLapOpen(true)} />
          </div>
          <PaginatedTable
            columns={loaiYeuCauBoQuaLapColumns}
            rows={(loaiYeuCauBoQuaLap?.rows ?? []).slice((loaiYeuCauBoQuaLapPage - 1) * PAGE_SIZE, loaiYeuCauBoQuaLapPage * PAGE_SIZE)}
            isLoading={false}
            isError={false}
            page={loaiYeuCauBoQuaLapPage}
            pageSize={PAGE_SIZE}
            total={(loaiYeuCauBoQuaLap?.rows ?? []).length}
            onPageChange={setLoaiYeuCauBoQuaLapPage}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa có loại yêu cầu nào bị bỏ qua.")}
            tieuDe={tenMuc}
            storageKey="settings-loai-yeu-cau-bo-qua-lap"
          />
        </div>
      )}

      {tab === "theo-doi-doi-tra" && (
        <div className="mt-4">
          <div className="text-sm text-[var(--ink-600)] mb-4">
            {tr("Tab \"Theo dõi đổi trả\" (module Tranh chấp, KN) tự động phát hiện case đủ ĐỒNG THỜI 2 điều kiện dưới đây (AND) khi import — \"Loại yêu cầu\" thuộc danh sách 1")} <b>{tr("và")}</b>  {tr("\"Lưu ý lỗi linh kiện\" thuộc danh sách 2. Chỉ giá trị đang")} <b>{tr("bật")}</b>  {tr("mới tính vào điều kiện.")}</div>
          <div className="flex items-center gap-2 mb-4">
            <Btn size="sm" variant={ddSettingsSub === "loai-yeu-cau" ? "primary" : "ghost"} onClick={() => setDdSettingsSub("loai-yeu-cau")}>
              {tr("Loại yêu cầu")}</Btn>
            <Btn size="sm" variant={ddSettingsSub === "luu-y-loi-linh-kien" ? "primary" : "ghost"} onClick={() => setDdSettingsSub("luu-y-loi-linh-kien")}>
              {tr("Lưu ý lỗi linh kiện")}</Btn>
          </div>
          {ddSettingsSub === "loai-yeu-cau" ? (
            <>
              <div className="flex items-center justify-end mb-3">
                <NutThem label={tr("+ Thêm loại yêu cầu")} onClick={() => setAddLoaiYeuCauDoiTraOpen(true)} />
              </div>
              <PaginatedTable
                columns={loaiYeuCauDoiTraColumns}
                rows={(loaiYeuCauDoiTra?.rows ?? []).slice((loaiYeuCauDoiTraPage - 1) * PAGE_SIZE, loaiYeuCauDoiTraPage * PAGE_SIZE)}
                isLoading={false}
                isError={false}
                page={loaiYeuCauDoiTraPage}
                pageSize={PAGE_SIZE}
                total={(loaiYeuCauDoiTra?.rows ?? []).length}
                onPageChange={setLoaiYeuCauDoiTraPage}
                rowKey={(r) => r.id}
                emptyText={tr("Chưa có loại yêu cầu nào.")}
                tieuDe={tenMuc}
                storageKey="settings-loai-yeu-cau-doi-tra"
              />
            </>
          ) : (
            <>
              <div className="flex items-center justify-end mb-3">
                <NutThem label={tr("+ Thêm giá trị")} onClick={() => setAddLuuYLoiLinhKienDoiTraOpen(true)} />
              </div>
              <PaginatedTable
                columns={luuYLoiLinhKienDoiTraColumns}
                rows={(luuYLoiLinhKienDoiTra?.rows ?? []).slice((luuYLoiLinhKienDoiTraPage - 1) * PAGE_SIZE, luuYLoiLinhKienDoiTraPage * PAGE_SIZE)}
                isLoading={false}
                isError={false}
                page={luuYLoiLinhKienDoiTraPage}
                pageSize={PAGE_SIZE}
                total={(luuYLoiLinhKienDoiTra?.rows ?? []).length}
                onPageChange={setLuuYLoiLinhKienDoiTraPage}
                rowKey={(r) => r.id}
                emptyText={tr("Chưa có giá trị nào.")}
                tieuDe={tenMuc}
                storageKey="settings-luu-y-loi-linh-kien-doi-tra"
              />
            </>
          )}
        </div>
      )}

      {tab === "popup-giai-trinh-xong" && <PopupGiaiTrinhXongSettings />}
      {tab === "loi-chao" && (
        <div className="mt-4 space-y-6">
          <div className="text-sm text-[var(--ink-600)]">
            {tr("Popup chào mừng ngẫu nhiên hiện khi đăng nhập/mở lại web — mỗi lần hiện, hệ thống chọn ngẫu nhiên 1 GIF và 1 lời chào đang")} <b>{tr("bật")}</b>  {tr("trong 2 danh sách dưới đây.")}</div>
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-semibold">{tr("Danh sách GIF")}</div>
              <NutThem label={tr("+ Thêm GIF")} onClick={() => setAddGreetingGifOpen(true)} />
            </div>
            <PaginatedTable
              columns={greetingGifColumns}
              rows={(greetingGifs?.rows ?? []).slice((greetingGifPage - 1) * PAGE_SIZE, greetingGifPage * PAGE_SIZE)}
              isLoading={false}
              isError={false}
              page={greetingGifPage}
              pageSize={PAGE_SIZE}
              total={(greetingGifs?.rows ?? []).length}
              onPageChange={setGreetingGifPage}
              rowKey={(r) => r.id}
              emptyText={tr("Chưa có GIF nào.")}
              tieuDe={tenMuc}
              storageKey="settings-greeting-gif"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-semibold">{tr("Danh sách lời chào")}</div>
              <NutThem label={tr("+ Thêm lời chào")} onClick={() => setAddGreetingMessageOpen(true)} />
            </div>
            <PaginatedTable
              columns={greetingMessageColumns}
              rows={(greetingMessages?.rows ?? []).slice((greetingMessagePage - 1) * PAGE_SIZE, greetingMessagePage * PAGE_SIZE)}
              isLoading={false}
              isError={false}
              page={greetingMessagePage}
              pageSize={PAGE_SIZE}
              total={(greetingMessages?.rows ?? []).length}
              onPageChange={setGreetingMessagePage}
              rowKey={(r) => r.id}
              emptyText={tr("Chưa có lời chào nào.")}
              tieuDe={tenMuc}
              storageKey="settings-greeting-message"
            />
          </div>
        </div>
      )}

      {tab === "giai-trinh-exclude-ngay" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3 gap-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Danh sách ngày")} <b>{tr("không tính")}</b>  {tr("vào lũy kế/tỷ lệ giải trình tháng của \"Quản lý tồn\" (bảng \"Báo cáo tồn theo khu vực\" và \"Tỷ lệ giải trình theo ngày\").")} <b>{tr("Mọi Chủ nhật đã tự động bị loại trừ")}</b>{tr(", không cần thêm ở đây — chỉ thêm các ngày khác (vd nghỉ lễ).")}</div>
            <div className="flex items-center gap-2 shrink-0">
              {isPH && (
                <Btn
                  size="sm"
                  variant="ghost"
                  disabled={ngayLeTuDongMutation.isPending}
                  onClick={() => ngayLeTuDongMutation.mutate()}
                  title={tr("Ngày lễ PH tự thêm mỗi ngày lúc 03:00 (năm nay + năm sau). Ngày đã tự thêm mà bị xóa sẽ không thêm lại. Lễ Hồi giáo công bố từng năm có thể thiếu — thêm tay.")}
                >
                  {ngayLeTuDongMutation.isPending ? tr("Đang cập nhật…") : tr("↻ Cập nhật ngày lễ PH")}
                </Btn>
              )}
              <NutThem label={tr("+ Thêm ngày loại trừ")} onClick={() => setAddExcludeNgayOpen(true)} />
            </div>
          </div>
          <PaginatedTable
            columns={excludeNgayColumns}
            rows={excludeNgayRowsDaSap}
            isLoading={false}
            isError={false}
            page={1}
            pageSize={(excludeNgayRows?.rows ?? []).length || 1}
            total={(excludeNgayRows?.rows ?? []).length}
            onPageChange={() => {}}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa có ngày loại trừ nào ngoài Chủ nhật.")}
            tieuDe={tenMuc}
            storageKey="settings-giai-trinh-exclude-ngay"
            sortBy={excludeNgaySort.by}
            sortDir={excludeNgaySort.dir}
            onSortChange={(by, dir) => setExcludeNgaySort({ by: by as "ngay" | "created_at", dir })}
          />
        </div>
      )}

      {tab === "sheet-urls" && (
        <Card className="p-4">
          <div className="text-sm text-[var(--ink-600)] mb-4">
            {tr("Cấu hình link Google Sheet (dạng \"Xuất bản lên web\" → TSV) dùng để đồng bộ tự động cho từng loại dữ liệu. Để trống nếu chưa cần dùng loại đồng bộ đó — nút \"Đồng bộ\" tương ứng sẽ ẩn cho tới khi có link.")}</div>
          <div className="space-y-3">
            {(sheetUrls?.rows ?? []).map((row) => {
              const currentValue = editingUrls[row.loai_dong_bo] ?? row.url ?? "";
              return (
                <div key={row.loai_dong_bo} className="border border-[var(--line)] rounded-xl p-3">
                  <div className="font-semibold text-sm mb-1.5">{LOAI_DONG_BO_LABELS[row.loai_dong_bo] ?? row.loai_dong_bo}</div>
                  <div className="flex gap-2">
                    <input
                      value={currentValue}
                      onChange={(e) => setEditingUrls({ ...editingUrls, [row.loai_dong_bo]: e.target.value })}
                      placeholder="https://docs.google.com/spreadsheets/.../pub?...&output=tsv"
                      className="focus-ring flex-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-xs font-mono"
                    />
                    <Btn size="sm" onClick={() => saveUrlMutation.mutate({ loai: row.loai_dong_bo, url: currentValue.trim() })} disabled={saveUrlMutation.isPending}>
                      {tr("Lưu")}</Btn>
                  </div>
                  {row.url && (
                    <div className="text-xs text-[var(--ink-400)] mt-1.5">
                      {tr("Cập nhật lần cuối:")} {row.updated_at}
                      {row.updated_by ? " " + tr("bởi {0}", row.updated_by) : ""}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {tab === "partner-keys" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3 gap-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Key cấp cho đối tác bên ngoài để tự động quét dữ liệu CRM qua")} <code>GET /api/partner/cases</code> (xem <b>PARTNER_API_GUIDE.md</b>{tr("). Mỗi key hiện đầy đủ")}<b>  {tr("đúng 1 lần")}</b>  {tr("ngay sau khi tạo — sau đó chỉ còn xem được bản che.")}</div>
            <Btn size="sm" onClick={() => setAddPartnerKeyOpen(true)}>
              {tr("+ Cấp key mới")}</Btn>
          </div>
          <PaginatedTable
            columns={partnerKeyColumns}
            rows={(partnerKeys?.rows ?? []).slice((partnerKeyPage - 1) * PAGE_SIZE, partnerKeyPage * PAGE_SIZE)}
            isLoading={false}
            isError={false}
            page={partnerKeyPage}
            pageSize={PAGE_SIZE}
            total={(partnerKeys?.rows ?? []).length}
            onPageChange={setPartnerKeyPage}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa cấp key nào cho đối tác.")}
            tieuDe={tenMuc}
            storageKey="settings-partner-keys"
          />
        </div>
      )}

      {tab === "etx-giai-trinh-sync-log" && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3 gap-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Nhật ký mỗi lần hệ thống kéo \"Giải trình tồn B2B\" từ API đối tác ETX (tự động 17h15 hằng ngày, thử lại lúc 17h20/17h25 nếu chưa xong) — dùng để tra cứu khi nghi ngờ có đối tác bị lỗi/thiếu dòng. Chỉ giữ 30 ngày gần nhất, tự xóa dòng cũ hơn.")}</div>
            <div className="flex items-center gap-2 shrink-0">
              <Btn
                size="sm"
                variant="ghost"
                title={tr("Chỉ gắn ID Lada vào ca cho toàn bộ 60 ngày gần nhất (hạn lưu của ETX) — không ghi giải trình, không ghi nhật ký đồng bộ")}
                onClick={() => runEtxSyncNowMutation.mutate(true)}
                disabled={runEtxSyncNowMutation.isPending}
              >
                {runEtxSyncNowMutation.isPending && runEtxSyncNowMutation.variables ? (etxTienDo ?? tr("Đang chạy…")) : tr("Lấy ID Lada 60 ngày")}
              </Btn>
              <Btn size="sm" onClick={() => runEtxSyncNowMutation.mutate(false)} disabled={runEtxSyncNowMutation.isPending}>
                {runEtxSyncNowMutation.isPending && !runEtxSyncNowMutation.variables ? (etxTienDo ?? tr("Đang chạy…")) : tr("Chạy ngay")}
              </Btn>
            </div>
          </div>
          <PaginatedTable
            columns={etxSyncLogColumns}
            rows={(etxSyncLog?.rows ?? []).slice((etxSyncLogPage - 1) * PAGE_SIZE, etxSyncLogPage * PAGE_SIZE)}
            isLoading={false}
            isError={false}
            page={etxSyncLogPage}
            pageSize={PAGE_SIZE}
            total={(etxSyncLog?.rows ?? []).length}
            onPageChange={setEtxSyncLogPage}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa có lượt đồng bộ nào.")}
            tieuDe={tenMuc}
            storageKey="settings-etx-giai-trinh-sync-log"
          />
        </div>
      )}

      {tab === "mua-hang" && (
        <div className="mt-4">
          <div className="flex gap-1 border-b border-[var(--line)] mb-4">
            {(
              [
                { key: "ly-do-cham", label: tr("Lý do chậm (Đặt mua LK)") },
                { key: "loai-de-xuat", label: tr("Loại đề xuất") },
              ] as const
            ).map((s) => (
              <button
                key={s.key}
                onClick={() => setMuaHangSub(s.key)}
                className={`px-3 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${
                  muaHangSub === s.key ? "border-[var(--ocean-500)] text-[var(--ocean-600)]" : "border-transparent text-[var(--ink-500)] hover:text-[var(--ink-700)]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          {muaHangSub === "ly-do-cham" && (
            <div>
              <div className="flex items-center justify-between mb-3 gap-3">
                <div className="text-sm text-[var(--ink-600)]">
                  {tr("Danh sách lý do chậm dùng khi tác nghiệp (TN) bấm \"Chờ hàng\"/\"Từ chối\" trên 1 dòng đơn đặt mua linh kiện. \"Hệ thống sử dụng\" quyết định lý do có hiện ra hay không tuỳ luồng (hiện chỉ luồng Mua hàng đang dùng). Bật \"Tự tạo ticket Thiếu LK\" để chọn lý do đó tự động chuyển dòng sang trạng thái")}{" "}
                  <b>{tr("Chờ hàng")}</b>  {tr("+ tạo phiếu bên module")} <b>{tr("Ca thiếu linh kiện")}</b>{tr("; tắt thì chọn lý do đó là từ chối thường (")}<b>{tr("TN từ chối")}</b>).
                </div>
                <NutThem label={tr("+ Thêm lý do")} onClick={openAddLyDoCham} />
              </div>
              <PaginatedTable
                columns={lyDoChamColumns}
                rows={(lyDoChamRows?.rows ?? []).slice((lyDoChamPage - 1) * PAGE_SIZE, lyDoChamPage * PAGE_SIZE)}
                isLoading={false}
                isError={false}
                page={lyDoChamPage}
                pageSize={PAGE_SIZE}
                total={(lyDoChamRows?.rows ?? []).length}
                onPageChange={setLyDoChamPage}
                rowKey={(r) => r.id}
                emptyText={tr("Chưa có lý do chậm nào.")}
                tieuDe={tenMuc}
                storageKey="settings-ly-do-cham"
              />
            </div>
          )}
          {muaHangSub === "loai-de-xuat" && (
            <div className="space-y-6">
          <div className="flex items-center justify-between mb-1 gap-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Danh sách loại đề xuất dùng khi tạo phiếu đặt mua linh kiện. Mỗi nhóm có thể gán cho nhiều vai trò/flag khác nhau.")}</div>
            <NutThem label={tr("+ Thêm nhóm")} onClick={() => { setEditingNhomId(null); setNhomForm({ ten_nhom: "", vai_tro_flags: [], bat_tat: true }); setLdeNhomOpen(true); }} />
          </div>
          {(ldeNhomData?.rows ?? []).map((nhom) => {
            const nhomOptions = (ldeOptionsData?.rows ?? []).filter((o) => o.nhom_id === nhom.id).sort((a, b) => a.stt - b.stt || a.id - b.id);
            let flags: string[] = [];
            try { flags = JSON.parse(nhom.vai_tro_json || "[]"); } catch { flags = []; }
            const flagLabels = flags.map((f) => LDE_VAI_TRO_FLAGS.find((x) => x.flag === f)?.label ?? f);
            return (
              <Card key={nhom.id} className="p-4">
                <div className="flex items-center justify-between mb-3 gap-3">
                  <div>
                    <span className="font-semibold text-sm">{nhom.ten_nhom}</span>
                    <div className="mt-1 max-w-xs">
                      <BanDichCell bang="settings_loai_de_xuat_nhom" id={nhom.id} en={(nhom as unknown as CoBanDich).ban_dich_en} idn={(nhom as unknown as CoBanDich).ban_dich_id} queryKey={["settings-lde-nhom"]} />
                    </div>
                    {!nhom.bat_tat && <span className="ml-2 text-xs text-[var(--coral-500)] font-semibold">{tr("[Đã tắt]")}</span>}
                    <div className="flex flex-wrap gap-1 mt-1">
                      {flagLabels.map((l) => (
                        <span key={l} className="inline-block text-xs bg-[var(--ocean-50)] text-[var(--ocean-600)] border border-[var(--ocean-200)] rounded px-1.5 py-0.5">{l}</span>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Btn variant="ghost" size="sm" onClick={() => {
                      setEditingNhomId(nhom.id);
                      setNhomForm({ ten_nhom: nhom.ten_nhom, vai_tro_flags: flags, bat_tat: !!nhom.bat_tat });
                      setLdeNhomOpen(true);
                    }}>{tr("Sửa nhóm")}</Btn>
                    <Btn size="sm" onClick={() => {
                      setEditingOptionId(null);
                      setOptionNhomId(nhom.id);
                      setOptionForm({ ten_option: "", stt: String(nhomOptions.length), bat_tat: true });
                      setLdeOptionOpen(true);
                    }}>+ Option</Btn>
                  </div>
                </div>
                {nhomOptions.length === 0 ? (
                  <div className="text-xs text-[var(--ink-400)] italic">{tr("Chưa có option nào trong nhóm này.")}</div>
                ) : (
                  <div className="border border-[var(--line)] rounded-xl overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-[var(--surface-2)] text-xs text-[var(--ink-500)]">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold">{tr("Tên option")}</th>
                          <th className="text-left px-3 py-2 font-semibold">{tr("Bản dịch (EN / ID)")}</th>
                          <th className="text-center px-3 py-2 font-semibold w-16">STT</th>
                          <th className="text-center px-3 py-2 font-semibold w-20">{tr("Bật/Tắt")}</th>
                          <th className="px-3 py-2 w-20"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {nhomOptions.map((opt) => (
                          <tr key={opt.id} className="border-t border-[var(--line)]">
                            <td className="px-3 py-2">
                              <span className={opt.bat_tat ? "font-medium" : "text-[var(--ink-400)] line-through"}>{opt.ten_option}</span>
                            </td>
                            <td className="px-3 py-2">
                              <BanDichCell bang="settings_loai_de_xuat" id={opt.id} en={(opt as unknown as CoBanDich).ban_dich_en} idn={(opt as unknown as CoBanDich).ban_dich_id} queryKey={["settings-lde-options"]} />
                            </td>
                            <td className="px-3 py-2 text-center text-xs text-[var(--ink-500)]">{opt.stt}</td>
                            <td className="px-3 py-2 text-center">
                              <ToggleSwitch
                                checked={!!opt.bat_tat}
                                onChange={() =>
                                  api.patch(`/settings/loai-de-xuat/${opt.id}`, { bat_tat: !opt.bat_tat }).then(() => {
                                    addToast(opt.bat_tat ? tr("Đã tắt option") : tr("Đã bật option"));
                                    qc.invalidateQueries({ queryKey: ["settings-lde-options"] });
                                  })
                                }
                              />
                            </td>
                            <td className="px-3 py-2 text-right">
                              <div className="flex justify-end gap-2">
                                <button className="text-xs text-[var(--ocean-600)] hover:underline" onClick={() => {
                                  setEditingOptionId(opt.id);
                                  setOptionNhomId(opt.nhom_id);
                                  setOptionForm({ ten_option: opt.ten_option, stt: String(opt.stt), bat_tat: !!opt.bat_tat });
                                  setLdeOptionOpen(true);
                                }}>{tr("Sửa")}</button>
                                <button className="text-xs text-[var(--coral-500)] hover:underline" onClick={() => deleteOptionMutation.mutate(opt.id)}>{tr("Xóa")}</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            );
          })}
          {(ldeNhomData?.rows ?? []).length === 0 && (
            <div className="text-sm text-[var(--ink-400)] italic">{tr("Chưa có nhóm loại đề xuất nào. Nhấn \"+ Thêm nhóm\" để bắt đầu.")}</div>
          )}
            </div>
          )}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={tr("Thêm lý do chậm mới")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tên lý do")}</label>
            <input value={newReason.ten} onChange={(e) => setNewReason({ ...newReason, ten: e.target.value })} className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={newReason.thieu} onChange={(e) => setNewReason({ ...newReason, thieu: e.target.checked })} />  {tr("Thuộc nhóm thiếu linh kiện")}</label>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={newReason.tranhChap} onChange={(e) => setNewReason({ ...newReason, tranhChap: e.target.checked })} />  {tr("Thuộc nhóm tranh chấp")}</label>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Phân loại")}</label>
            <select
              value={newReason.phanLoai}
              onChange={(e) => setNewReason({ ...newReason, phanLoai: e.target.value })}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm bg-white"
            >
              <option value="">{tr("— Chưa phân loại —")}</option>
          {PHAN_LOAI_LY_DO.map((p) => (
            <option key={p} value={p}>
              {tr(p)}
            </option>
          ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setAddOpen(false)}>
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addReasonMutation.mutate()} disabled={!newReason.ten.trim() || addReasonMutation.isPending}>
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal open={addPhanLoaiOpen} onClose={() => setAddPhanLoaiOpen(false)} title={tr("Thêm phân loại tranh chấp mới")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tên phân loại")}</label>
            <input
              value={newPhanLoai}
              onChange={(e) => setNewPhanLoai(e.target.value)}
              placeholder={tr("Vd: Đổi trả, Khiếu nại…")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setAddPhanLoaiOpen(false)}>
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addPhanLoaiMutation.mutate()} disabled={!newPhanLoai.trim() || addPhanLoaiMutation.isPending}>
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal open={addLyDoTonOpen} onClose={() => setAddLyDoTonOpen(false)} title={tr("Thêm lý do tồn tranh chấp mới")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Lý do tồn tranh chấp")}</label>
            <input
              value={newLyDoTon}
              onChange={(e) => setNewLyDoTon(e.target.value)}
              placeholder={tr("Vd: Do KTV cần bổ sung thông tin…")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setAddLyDoTonOpen(false)}>
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addLyDoTonMutation.mutate()} disabled={!newLyDoTon.trim() || addLyDoTonMutation.isPending}>
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal open={addKetQuaOpen} onClose={() => setAddKetQuaOpen(false)} title={tr("Thêm kết quả xử lý tranh chấp mới")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tên kết quả")}</label>
            <input
              value={newKetQua}
              onChange={(e) => setNewKetQua(e.target.value)}
              placeholder={tr("Vd: Đã xử lý dứt điểm, Đã tư vấn…")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setAddKetQuaOpen(false)}>
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addKetQuaMutation.mutate()} disabled={!newKetQua.trim() || addKetQuaMutation.isPending}>
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal
        open={addLoaiYeuCauBoQuaLapOpen}
        onClose={() => {
          setAddLoaiYeuCauBoQuaLapOpen(false);
          setNewLoaiYeuCauBoQuaLap("");
        }}
        title={tr("Thêm loại yêu cầu bỏ qua đánh giá lặp")}
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Loại yêu cầu")}</label>
            <div className="mt-1">
              <Select
                value={newLoaiYeuCauBoQuaLap}
                onChange={setNewLoaiYeuCauBoQuaLap}
                className="w-full"
                options={[
                  { value: "", label: tr("-- Chọn loại yêu cầu --") },
                  ...(loaiYeuCauGoiY?.rows ?? [])
                    .filter((lyc) => !(loaiYeuCauBoQuaLap?.rows ?? []).some((r) => r.loai_yeu_cau === lyc))
                    .map((lyc) => ({ value: lyc, label: lyc })),
                ]}
              />
            </div>
            <div className="text-xs text-[var(--ink-400)] mt-1">{tr("Danh sách lấy từ các giá trị \"Loại yêu cầu\" đã từng xuất hiện trong dữ liệu import.")}</div>
          </div>
          <div className="flex justify-end gap-2">
            <Btn
              variant="ghost"
              onClick={() => {
                setAddLoaiYeuCauBoQuaLapOpen(false);
                setNewLoaiYeuCauBoQuaLap("");
              }}
            >
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addLoaiYeuCauBoQuaLapMutation.mutate()} disabled={!newLoaiYeuCauBoQuaLap.trim() || addLoaiYeuCauBoQuaLapMutation.isPending}>
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal
        open={addLoaiYeuCauDoiTraOpen}
        onClose={() => {
          setAddLoaiYeuCauDoiTraOpen(false);
          setNewLoaiYeuCauDoiTra("");
        }}
        title={tr("Thêm loại yêu cầu (Theo dõi đổi trả)")}
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Loại yêu cầu")}</label>
            <div className="mt-1">
              <Select
                value={newLoaiYeuCauDoiTra}
                onChange={setNewLoaiYeuCauDoiTra}
                className="w-full"
                options={[
                  { value: "", label: tr("-- Chọn loại yêu cầu --") },
                  ...(loaiYeuCauDoiTraGoiY?.rows ?? [])
                    .filter((lyc) => !(loaiYeuCauDoiTra?.rows ?? []).some((r) => r.loai_yeu_cau === lyc))
                    .map((lyc) => ({ value: lyc, label: lyc })),
                ]}
              />
            </div>
            <div className="text-xs text-[var(--ink-400)] mt-1">{tr("Danh sách lấy từ các giá trị \"Loại yêu cầu\" đã từng xuất hiện trong dữ liệu import.")}</div>
          </div>
          <div className="flex justify-end gap-2">
            <Btn
              variant="ghost"
              onClick={() => {
                setAddLoaiYeuCauDoiTraOpen(false);
                setNewLoaiYeuCauDoiTra("");
              }}
            >
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addLoaiYeuCauDoiTraMutation.mutate()} disabled={!newLoaiYeuCauDoiTra.trim() || addLoaiYeuCauDoiTraMutation.isPending}>
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal
        open={addLuuYLoiLinhKienDoiTraOpen}
        onClose={() => {
          setAddLuuYLoiLinhKienDoiTraOpen(false);
          setNewLuuYLoiLinhKienDoiTra("");
        }}
        title={tr("Thêm giá trị (Lưu ý lỗi linh kiện — Theo dõi đổi trả)")}
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Lưu ý lỗi linh kiện")}</label>
            <div className="mt-1">
              <Select
                value={newLuuYLoiLinhKienDoiTra}
                onChange={setNewLuuYLoiLinhKienDoiTra}
                className="w-full"
                options={[
                  { value: "", label: tr("-- Chọn giá trị --") },
                  ...(luuYLoiLinhKienDoiTraGoiY?.rows ?? [])
                    .filter((lyc) => !(luuYLoiLinhKienDoiTra?.rows ?? []).some((r) => r.luu_y_loi_linh_kien === lyc))
                    .map((lyc) => ({ value: lyc, label: lyc })),
                ]}
              />
            </div>
            <div className="text-xs text-[var(--ink-400)] mt-1">{tr("Danh sách lấy từ các giá trị \"Lưu ý lỗi linh kiện\" đã từng xuất hiện trong dữ liệu import.")}</div>
          </div>
          <div className="flex justify-end gap-2">
            <Btn
              variant="ghost"
              onClick={() => {
                setAddLuuYLoiLinhKienDoiTraOpen(false);
                setNewLuuYLoiLinhKienDoiTra("");
              }}
            >
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addLuuYLoiLinhKienDoiTraMutation.mutate()} disabled={!newLuuYLoiLinhKienDoiTra.trim() || addLuuYLoiLinhKienDoiTraMutation.isPending}>
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal open={addGreetingGifOpen} onClose={() => setAddGreetingGifOpen(false)} title={tr("Thêm GIF chào mừng mới")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Link GIF trực tiếp")}</label>
            <input
              value={newGreetingGif}
              onChange={(e) => setNewGreetingGif(e.target.value)}
              placeholder="Vd: https://media1.tenor.com/m/xxxx/ten-file.gif"
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
            <div className="text-xs text-[var(--ink-400)] mt-1">{tr("Cần là link ảnh trực tiếp (đuôi .gif), không phải link trang xem của Tenor/Giphy.")}</div>
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setAddGreetingGifOpen(false)}>
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addGreetingGifMutation.mutate()} disabled={!newGreetingGif.trim() || addGreetingGifMutation.isPending}>
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal open={addGreetingMessageOpen} onClose={() => setAddGreetingMessageOpen(false)} title={tr("Thêm lời chào mới")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Nội dung lời chào")}</label>
            <input
              value={newGreetingMessage}
              onChange={(e) => setNewGreetingMessage(e.target.value)}
              placeholder={tr("Vd: Chào bạn! Rất vui vì lại được đồng hành cùng bạn hôm nay.")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setAddGreetingMessageOpen(false)}>
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addGreetingMessageMutation.mutate()} disabled={!newGreetingMessage.trim() || addGreetingMessageMutation.isPending}>
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal open={addExcludeNgayOpen} onClose={() => setAddExcludeNgayOpen(false)} title={tr("Thêm ngày loại trừ")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Ngày")}</label>
            <input
              type="date"
              value={newExcludeNgay.ngay}
              onChange={(e) => setNewExcludeNgay((s) => ({ ...s, ngay: e.target.value }))}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="flex items-center gap-2 text-sm font-medium mb-2">
              <input
                type="checkbox"
                checked={newExcludeNgay.toanBo}
                onChange={(e) => setNewExcludeNgay((s) => ({ ...s, toanBo: e.target.checked, khuVucList: [] }))}
              />
              {tr("Tất cả khu vực")} ({quocGiaDangXem ?? "VN"})</label>
            {!newExcludeNgay.toanBo && (
              <div className="max-h-48 overflow-y-auto border border-[var(--line)] rounded-lg p-2 space-y-1">
                {(dashboardFilters?.khuVuc ?? []).map((kv) => (
                  <label key={kv} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={newExcludeNgay.khuVucList.includes(kv)}
                      onChange={(e) =>
                        setNewExcludeNgay((s) => ({
                          ...s,
                          khuVucList: e.target.checked ? [...s.khuVucList, kv] : s.khuVucList.filter((x) => x !== kv),
                        }))
                      }
                    />
                    {kv}
                  </label>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Ghi chú (tùy chọn)")}</label>
            <input
              value={newExcludeNgay.ghiChu}
              onChange={(e) => setNewExcludeNgay((s) => ({ ...s, ghiChu: e.target.value }))}
              placeholder={tr("Vd: Nghỉ lễ Quốc khánh")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setAddExcludeNgayOpen(false)}>
              {tr("Hủy")}</Btn>
            <Btn
              onClick={() => addExcludeNgayMutation.mutate()}
              disabled={!newExcludeNgay.ngay || (!newExcludeNgay.toanBo && newExcludeNgay.khuVucList.length === 0) || addExcludeNgayMutation.isPending}
            >
              {tr("Thêm")}</Btn>
          </div>
        </div>
      </Modal>


      <Modal
        open={ktvModalOpen}
        onClose={() => {
          setKtvModalOpen(false);
          setEditingKtvMa(null);
        }}
        title={editingKtvMa ? tr("Sửa KTV") : tr("Thêm KTV")}
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Mã KTV *")}</label>
            <input
              value={ktvForm.ma_ktv}
              onChange={(e) => setKtvForm({ ...ktvForm, ma_ktv: e.target.value })}
              disabled={!!editingKtvMa}
              placeholder="Vd: huannt.mb"
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm disabled:bg-slate-50 disabled:text-[var(--ink-400)]"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tên hiển thị")}</label>
            <input value={ktvForm.ten_hien_thi} onChange={(e) => setKtvForm({ ...ktvForm, ten_hien_thi: e.target.value })} className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm" />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Số điện thoại")}</label>
            <input value={ktvForm.sdt} onChange={(e) => setKtvForm({ ...ktvForm, sdt: e.target.value })} placeholder="09xxxxxxxx" className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm" />
          </div>
          <div className="border-t border-[var(--line)] pt-3">
            <div className="text-xs font-semibold text-[var(--ink-400)] mb-2">{tr("Dùng cho module \"Đặt mua linh kiện\" (chỉ Admin sửa)")}</div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Vai trò")}</label>
                <Select
                  value={ktvForm.vai_tro_ktv}
                  onChange={(v) => setKtvForm({ ...ktvForm, vai_tro_ktv: v })}
                  options={[
                    { value: "", label: tr("-- Chưa phân loại --") },
                    { value: "KTV", label: "KTV" },
                    { value: "CTV", label: "CTV" },
                    { value: "Tram", label: tr("Trạm") },
                    { value: "Ve tinh", label: tr("Vệ tinh") },
                  ]}
                  className="w-full mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[var(--ink-400)]">Gmail</label>
                <input value={ktvForm.gmail} onChange={(e) => setKtvForm({ ...ktvForm, gmail: e.target.value })} placeholder="vd: nguyenvana@gmail.com" className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Email Giám sát phụ trách")}</label>
                <input value={ktvForm.giam_sat_quan_ly} onChange={(e) => setKtvForm({ ...ktvForm, giam_sat_quan_ly: e.target.value })} placeholder={tr("Email tài khoản Giám sát")} className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tài khoản đăng nhập đã ghép (nếu có)")}</label>
                <input value={ktvForm.email_dang_nhap} onChange={(e) => setKtvForm({ ...ktvForm, email_dang_nhap: e.target.value })} placeholder={tr("Email tài khoản đã đăng nhập hệ thống")} className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm" />
              </div>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Ghi chú")}</label>
            <textarea value={ktvForm.ghi_chu} onChange={(e) => setKtvForm({ ...ktvForm, ghi_chu: e.target.value })} rows={2} className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <Btn
              variant="ghost"
              onClick={() => {
                setKtvModalOpen(false);
                setEditingKtvMa(null);
              }}
            >
              {tr("Hủy")}</Btn>
            <Btn onClick={() => saveKtvMutation.mutate()} disabled={!ktvForm.ma_ktv.trim() || saveKtvMutation.isPending}>
              {editingKtvMa ? tr("Lưu") : tr("Thêm")}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal open={addPartnerKeyOpen} onClose={() => setAddPartnerKeyOpen(false)} title={tr("Cấp key API cho đối tác mới")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tên đối tác")}</label>
            <input
              value={newPartnerKey.tenDoiTac}
              onChange={(e) => setNewPartnerKey({ ...newPartnerKey, tenDoiTac: e.target.value })}
              placeholder={tr("Vd: Đối tác XYZ")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Ghi chú (tùy chọn)")}</label>
            <input
              value={newPartnerKey.ghiChu}
              onChange={(e) => setNewPartnerKey({ ...newPartnerKey, ghiChu: e.target.value })}
              placeholder={tr("Vd: Dùng cho hệ thống đối soát nội bộ của đối tác")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setAddPartnerKeyOpen(false)}>
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addPartnerKeyMutation.mutate()} disabled={!newPartnerKey.tenDoiTac.trim() || addPartnerKeyMutation.isPending}>
              {tr("Tạo key")}</Btn>
          </div>
        </div>
      </Modal>

      <Modal open={!!createdPartnerKey} onClose={() => setCreatedPartnerKey(null)} title={tr("Đã tạo key mới")}>
        {createdPartnerKey && (
          <div className="space-y-3">
            <div className="text-sm text-[var(--ink-600)]">
              {tr("Key cho đối tác")} <b>{createdPartnerKey.tenDoiTac}</b>  {tr("— sao chép và gửi cho đối tác ngay, hệ thống")} <b>{tr("sẽ không hiển thị lại")}</b>  {tr("key này sau khi đóng cửa sổ này.")}</div>
            <div className="flex gap-2">
              <input readOnly value={createdPartnerKey.apiKey} className="focus-ring flex-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-xs font-mono" />
              <Btn
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(createdPartnerKey.apiKey);
                  addToast(tr("Đã sao chép key"));
                }}
              >
                {tr("Sao chép")}</Btn>
            </div>
            <div className="flex justify-end">
              <Btn variant="ghost" onClick={() => setCreatedPartnerKey(null)}>
                {tr("Đóng")}</Btn>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={ldeNhomOpen} onClose={() => { setLdeNhomOpen(false); setEditingNhomId(null); }} title={editingNhomId ? tr("Sửa nhóm loại đề xuất") : tr("Thêm nhóm loại đề xuất")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tên nhóm")}</label>
            <input
              value={nhomForm.ten_nhom}
              onChange={(e) => setNhomForm({ ...nhomForm, ten_nhom: e.target.value })}
              placeholder={tr("Vd: KTV & Vệ tinh")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)] block mb-2">{tr("Vai trò / flag được dùng nhóm này")}</label>
            <div className="border border-[var(--line)] rounded-lg p-2 space-y-1 max-h-52 overflow-y-auto">
              {LDE_VAI_TRO_FLAGS.map(({ flag, label }) => (
                <label key={flag} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={nhomForm.vai_tro_flags.includes(flag)}
                    onChange={(e) =>
                      setNhomForm((s) => ({
                        ...s,
                        vai_tro_flags: e.target.checked ? [...s.vai_tro_flags, flag] : s.vai_tro_flags.filter((f) => f !== flag),
                      }))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={nhomForm.bat_tat} onChange={(e) => setNhomForm({ ...nhomForm, bat_tat: e.target.checked })} />
            {tr("Nhóm đang bật")}</label>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => { setLdeNhomOpen(false); setEditingNhomId(null); }}>{tr("Hủy")}</Btn>
            <Btn onClick={() => saveNhomMutation.mutate()} disabled={!nhomForm.ten_nhom.trim() || saveNhomMutation.isPending}>
              {editingNhomId ? tr("Lưu") : tr("Thêm")}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal open={ldeOptionOpen} onClose={() => { setLdeOptionOpen(false); setEditingOptionId(null); }} title={editingOptionId ? tr("Sửa option") : tr("Thêm option")}>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tên option")}</label>
            <input
              value={optionForm.ten_option}
              onChange={(e) => setOptionForm({ ...optionForm, ten_option: e.target.value })}
              placeholder={tr("Vd: MUA HÀNG")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Thứ tự (STT)")}</label>
            <input
              type="number"
              value={optionForm.stt}
              onChange={(e) => setOptionForm({ ...optionForm, stt: e.target.value })}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={optionForm.bat_tat} onChange={(e) => setOptionForm({ ...optionForm, bat_tat: e.target.checked })} />
            {tr("Đang bật")}</label>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => { setLdeOptionOpen(false); setEditingOptionId(null); }}>{tr("Hủy")}</Btn>
            <Btn onClick={() => saveOptionMutation.mutate()} disabled={!optionForm.ten_option.trim() || saveOptionMutation.isPending}>
              {editingOptionId ? tr("Lưu") : tr("Thêm")}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal
        open={lyDoChamOpen}
        onClose={() => { setLyDoChamOpen(false); setEditingLyDoChamId(null); }}
        title={editingLyDoChamId ? tr("Sửa lý do chậm") : tr("Thêm lý do chậm mới")}
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tên lý do")}</label>
            <input
              value={lyDoChamForm.ten_ly_do}
              onChange={(e) => setLyDoChamForm({ ...lyDoChamForm, ten_ly_do: e.target.value })}
              placeholder={tr("Vd: Do nhà máy hết hàng")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)] block mb-1">{tr("Hệ thống sử dụng")}</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={lyDoChamForm.muaHang} onChange={(e) => setLyDoChamForm({ ...lyDoChamForm, muaHang: e.target.checked })} />
                {tr("Mua hàng")}</label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={lyDoChamForm.baoHanh} onChange={(e) => setLyDoChamForm({ ...lyDoChamForm, baoHanh: e.target.checked })} />
                {tr("Bảo hành")}</label>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={lyDoChamForm.quan_ly_don_thieu_linh_kien}
              onChange={(e) => setLyDoChamForm({ ...lyDoChamForm, quan_ly_don_thieu_linh_kien: e.target.checked })}
            />
            {tr("Tự tạo ticket \"Thiếu linh kiện\" (chuyển dòng sang Chờ hàng)")}</label>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Thứ tự (STT)")}</label>
            <input
              type="number"
              value={lyDoChamForm.stt}
              onChange={(e) => setLyDoChamForm({ ...lyDoChamForm, stt: e.target.value })}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={lyDoChamForm.bat_tat} onChange={(e) => setLyDoChamForm({ ...lyDoChamForm, bat_tat: e.target.checked })} />
            {tr("Đang bật")}</label>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => { setLyDoChamOpen(false); setEditingLyDoChamId(null); }}>{tr("Hủy")}</Btn>
            <Btn
              onClick={() => saveLyDoChamMutation.mutate()}
              disabled={!lyDoChamForm.ten_ly_do.trim() || (!lyDoChamForm.muaHang && !lyDoChamForm.baoHanh) || saveLyDoChamMutation.isPending}
            >
              {editingLyDoChamId ? tr("Lưu") : tr("Thêm")}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal
        open={loaiViPhamOpen}
        onClose={() => { setLoaiViPhamOpen(false); setEditingLoaiViPhamId(null); }}
        title={editingLoaiViPhamId ? tr("Sửa loại lỗi vi phạm") : tr("Thêm loại lỗi vi phạm mới")}
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Lỗi")}</label>
            <input
              value={loaiViPhamForm.ten_loi}
              onChange={(e) => setLoaiViPhamForm({ ...loaiViPhamForm, ten_loi: e.target.value })}
              placeholder={tr("Vd: Thực hiện sai quy trình nghiệp vụ kỹ thuật viên")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Nhóm lỗi")}</label>
            <input
              value={loaiViPhamForm.nhom_loi}
              onChange={(e) => setLoaiViPhamForm({ ...loaiViPhamForm, nhom_loi: e.target.value })}
              placeholder={tr("Vd: Lỗi quy trình, sai hẹn, trang phục")}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Điểm thẻ tương ứng")}</label>
            <input
              type="number"
              step="0.25"
              value={loaiViPhamForm.diem_the}
              onChange={(e) => setLoaiViPhamForm({ ...loaiViPhamForm, diem_the: e.target.value })}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={loaiViPhamForm.bat_buoc_ghi_chu}
              onChange={(e) => setLoaiViPhamForm({ ...loaiViPhamForm, bat_buoc_ghi_chu: e.target.checked })}
            />
            {tr("Bắt buộc CSKH nhập Ghi chú khi chọn lỗi này (vd: \"Lỗi khác\")")}</label>
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Thứ tự (STT)")}</label>
            <input
              type="number"
              value={loaiViPhamForm.stt}
              onChange={(e) => setLoaiViPhamForm({ ...loaiViPhamForm, stt: e.target.value })}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={loaiViPhamForm.bat_tat} onChange={(e) => setLoaiViPhamForm({ ...loaiViPhamForm, bat_tat: e.target.checked })} />
            {tr("Đang bật")}</label>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => { setLoaiViPhamOpen(false); setEditingLoaiViPhamId(null); }}>{tr("Hủy")}</Btn>
            <Btn
              onClick={() => saveLoaiViPhamMutation.mutate()}
              disabled={!loaiViPhamForm.ten_loi.trim() || !loaiViPhamForm.nhom_loi.trim() || saveLoaiViPhamMutation.isPending}
            >
              {editingLoaiViPhamId ? tr("Lưu") : tr("Thêm")}
            </Btn>
          </div>
        </div>
      </Modal>

    </div>
    </ThemCtx.Provider>
  );
}

/** Muc "Popup giai trinh xong" (v1.744, chu he thong: "them o man settings admin 1 nut thu de toi test thu"). */
function PopupGiaiTrinhXongSettings() {
  const { data: tt, refetch, isFetching } = useQuery({ queryKey: ["hieu-ung-chuc-mung-meta"], queryFn: thongTinFileChucMung, staleTime: 0 });
  const giongNhau = !!tt?.server && tt.server === tt.may;
  return (
    <div className="mt-4 max-w-3xl space-y-4">
      {KHUNG_MOI && (
        <ThanhViec buoc={tr("Thử popup")} moTa={tr("Chạy thử popup chúc mừng ngay trên máy này")} chinh={{ label: tr("▶ Chạy thử"), onClick: () => chayThuChucMungGiaiTrinh() }} />
      )}
      <div className="rounded-2xl bg-[var(--surface)] p-4 shadow-sm text-sm text-[var(--ink-700)] space-y-2">
        <p>
          {tr("Giám sát gửi giải trình ca cuối cùng làm \"Tổng cần giải trình\" khu vực mình về 0 → hiện popup chúc mừng gần toàn màn hình, video tự chạy rồi tự tắt (tối đa 1 lần / người / ngày).")}
        </p>
        <p>{tr("File hiệu ứng lưu trên R2; mỗi máy tải 1 lần, chỉ tải lại khi trên server có bản mới hơn.")}</p>
        <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <span className="text-[var(--ink-500)]">{tr("Bản trên server")}</span>
          <span className="font-mono">{tt?.server ?? tr("Chưa có file")}{tt?.kichThuoc ? ` · ${(tt.kichThuoc / 1048576).toFixed(1)} MB` : ""}</span>
          <span className="text-[var(--ink-500)]">{tr("Bản trên máy này")}</span>
          <span className="font-mono">
            {tt?.may ?? tr("Chưa tải")} {tt?.server && (giongNhau ? <span className="text-[var(--teal-600)]">✓ {tr("mới nhất")}</span> : <span className="text-[var(--amber-600)]">{tr("sẽ tải khi chạy")}</span>)}
          </span>
        </div>
        <div className="flex gap-2 pt-1">
          <button
            onClick={() => {
              chayThuChucMungGiaiTrinh();
              setTimeout(() => void refetch(), 3000);
            }}
            className="focus-ring rounded-full bg-[#0071e3] px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90"
          >
            {tr("▶ Chạy thử")}
          </button>
          <button onClick={() => void refetch()} disabled={isFetching} className="focus-ring rounded-full bg-[var(--ink-100)] px-4 py-1.5 text-sm font-semibold">
            {tr("Kiểm tra lại")}
          </button>
        </div>
      </div>
    </div>
  );
}
