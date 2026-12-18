import { dl, gt, gtCachThuc } from "../lib/banDichDuLieu";
import { lyDoApDungChoNuoc } from "../lib/lyDoQuocGia";
import { kiemTraChucMungGiaiTrinh } from "../lib/hieuUngChucMung";
import { ONhom } from "../components/ui/ONhom";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, statusTone, type BadgeTone, type AnyBadgeTone } from "../components/ui/Badge";
import { mucDoBadge } from "../components/ui/MucDoBadge";
import { Field } from "../components/ui/Field";
import { CaseInfoFieldSettings, readAnTruong, writeAnTruong } from "../components/CaseInfoFieldSettings";
import { Card } from "../components/ui/Card";
import { Select } from "../components/ui/Select";
import { ChoiceSelect } from "../components/ui/ChoiceSelect";
import { Btn } from "../components/ui/Btn";
import { Tabs, type TabItem } from "../components/ui/Tabs";
import { Modal } from "../components/ui/Modal";
import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { ThanhViec } from "../components/ThanhViec";
import { useLockBodyScroll } from "../hooks/useLockBodyScroll";
import { CacheBanner } from "../components/ui/CacheBanner";
import { MuaHangDonList, mocCuaDon, donBiHuy } from "../components/MuaHangPanel";
import { TienTrinhChung, type LichSuChungEvent, type NguonTtc } from "../components/TienTrinhChung";
import type { SuaChuaMoc } from "../lib/suaChuaTimeline";
import { ThieuHangTicketList } from "../components/ThieuHangPanel";
import { CaseImageGallery, OdooMediaLinks, demAnhVideoOdoo, parseAnhVideoOdoo, parseLinkHinhAnh, parseSoLuongAnh } from "../components/CaseImageGallery";
import { CachThucXuLyLine } from "../components/CachThucXuLyLine";
import { LoiLinhKienPanel, DonBaoHanhOdooList, parseLinhKienLoi, donBhTrangThai } from "../components/LoiLinhKienPanel";
import { LichHenPanel, parseLichHen } from "../components/LichHenPanel";
import { CancelRequestPanel, parseCancelRequest } from "../components/CancelRequestPanel";
import {
  BaoHanhNhaMayField,
  HienTuongOdooValue,
  KhaoSatOdooCard,
  KtvOdooStatus,
  PhiOdooLine,
  SlaOdooLine,
  ThongSoNuocStrip,
  coHienTuongOdoo,
  coKhaoSatOdoo,
  coPhiOdoo,
  coSlaOdoo,
  khongHaiLongBadge,
  odooTimelineEvents,
} from "../components/OdooBoSungParts";
import { LuongMailPanel, useMailTimeline, NHAT_KY_LABEL } from "../components/LuongMailPanel";
import { SuaChuaPanel, MOC_CHUNG } from "../components/SuaChuaPanel";
import { useSuaChuaTimeline, donBhHuyTuChoi, donBhNhanHang, donBhNhanHangLabel } from "../lib/suaChuaTimeline";
import { MoAppLink, LINHKIEN_URL } from "../components/MoAppLink";
import { LadaIds, type CaseLadaRow } from "../components/LadaPanel";
import { CaLapEvalModal } from "../components/CaLapEvalModal";
import { MaLinhKienLink } from "../components/HoSoLinhKienProvider";
import { PoDatHangList, lyDoPoLienQuan, tinhTrangPo, sheetNgayVeDb } from "../components/PoDatHangPanel";
import { GiaiTrinhLichSu } from "../components/GiaiTrinhLichSu";
import { KtvNameWithPhone, KTV_PHONE_EDIT_ROLES } from "../components/KtvNameWithPhone";
import { LoadingInline } from "../components/ui/LoadingInline";
import { TiepNhanModal, TienTrinhPanel } from "../components/TienTrinhPanel";
import { api, buildQuery, ApiError } from "../api/client";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../auth/AuthContext";
import { getCachedEntry, setCachedEntry, type CacheEntry } from "../lib/closedDataCache";
import { fetchWithHashCache } from "../lib/staticListCache";
import { trangThaiLapOf } from "../lib/caLapStatus";
import { computeCaseTickers } from "../lib/caseTickers";
import { usePurchaseWarrantyData } from "../hooks/usePurchaseWarrantyData";
import { matchQcThucTe, matchPoDatHang, parseSheetDateTime } from "../lib/purchaseWarrantyMatch";
import { parseRawRow } from "../lib/purchaseWarrantySync";
import { NskxPanel, laCaQlNskx } from "../components/NskxPanel";
import { DtHdBhPanel } from "../components/DtHdBhPanel";
import { donLkHuyTuChoi, donLkNhanHang, donLkNhanHangLabel, MA_DON_LK_DUNG, useDonLkGoiY } from "../lib/linhKienTimeline";
import { useLinhKienTimeline, linhKienEventLabel, linhKienSourceLabel, linhKienLoaiDonLabel, linhKienTrangThaiLabel, linhKienActorDisplay, linhKienIsoToVnLocal, linhKienSlThucXuat, linhKienEventLaLogPhu } from "../lib/linhKienTimeline";
import { shortKhuVuc } from "../lib/khuVucShortLabel";
import { doiTacTuTinh } from "../lib/doiTacChuan";
import { usePersonDirectory, formatPersonDisplay } from "../lib/personDisplay";
import {
  TRANG_THAI_DONG,
  TRANG_THAI_LABELS,
  canWriteTranhChap,
  canConfirmAiTranhChap,
  describeTranhChapError,
  type TienTrinhDetail,
  type PhanLoaiTranhChapRow,
  type KetQuaXuLyTranhChapRow,
  type LyDoTonTranhChapRow,
} from "../lib/tranhChapShared";
import { useDiaGioiIndex } from "../lib/diaGioi";
import {
  fmtDateTime,
  fmtDate,
  fmtVND,
  parseDbDateTime,
  LOAI_LOI_META,
  CA_LAP_META,
  NAP_GAS_DANH_GIA_META,
  NAP_GAS_DANH_GIA_KEYS,
  NAP_GAS_PHI_DICH_VU_META,
  NAP_GAS_PHI_DICH_VU_KEYS,
  type CaseRow,
  type DonBaoHanhOdooRow,
  type GiaiTrinhRow,
  type BienBanHopRow,
  type LyDoRow,
  type LinhKienRow,
  type ViPhamRow,
  type ViPhamGiaiTrinhRow,
  type ViPhamPushLogRow,
  type CaLapDetection,
  type NapGasDanhGiaRow,
  type KetQuaGoiRow,
  type LoaiViPhamRow,
  type GiaiTrinhExcludeNgayRow,
  parseLoaiKhaoSat,
} from "../types";
import { tr } from "../i18n/tr";
import { KhieuNaiCaPanel } from "../components/KhieuNaiCaPanel";
import { ChiTietCaV2, type KhoiNoiDung } from "./chiTietCaV2/ChiTietCaV2";
import { tinhBuocQuyTrinh } from "../lib/buocQuyTrinh";
import { ktvHienThi } from "../lib/ktvHienThi";

type ViewMode = "compact" | "expanded";

// Giao dien chi tiet ca: "v2" = 8 buoc quy trinh (MAC DINH tu 2026-11-27), "v1" = bo cuc tab cu. Luu RIENG MAY (localStorage).
type GiaoDienCt = "v1" | "v2";
const GIAO_DIEN_CT_KEY = "case-detail-ui";
function readGiaoDienCt(): GiaoDienCt {
  try {
    return localStorage.getItem(GIAO_DIEN_CT_KEY) === "v1" ? "v1" : "v2";
  } catch {
    return "v2";
  }
}

interface CaseDetailResponse {
  // Version-tag du lieu luc tai (backend CASE_DETAIL_DOMAINS) - dung de biet cache ca da dong con moi.
  detailVersion?: string;
  case: CaseRow;
  giaiTrinh: GiaiTrinhRow[];
  ketQuaGoi: KetQuaGoiRow[];
  viPham: ViPhamRow[];
  viPhamGiaiTrinh: ViPhamGiaiTrinhRow[];
  viPhamPushLog: ViPhamPushLogRow[];
  caLap: CaLapDetection;
  napGasDanhGia: NapGasDanhGiaRow | null;
  bienBanHop: BienBanHopRow[];
  // Optional: cache IndexedDB cua ca da dong luu truoc migration 0122 khong co truong nay.
  donBaoHanhOdoo?: DonBaoHanhOdooRow[];
  // Log "chuyen sang Ton TBP / Ton CEO" (migration 0151) - CHI de nam van de, KHONG tinh la giai trinh (khong gop vao
  // giaiTrinh). Optional: cache ca da dong truoc v1.506 khong co.
  chuyenCapLog?: ChuyenCapLogRow[];
  // ID Lada lien ket (migration 0153). Optional: cache ca da dong truoc v1.517 khong co.
  lada?: CaseLadaRow[];
}

interface ChuyenCapLogRow {
  id: number;
  cap: 1 | 2;
  ngay: string;
  chi_tieu: string; // JSON mang key chi tieu Canh bao ton
  created_at: string;
}

const CHI_TIEU_CANH_BAO_LABEL: Record<string, string> = {
  ton14: tr("Tồn ≥14 ngày"),
  vipSvip5: tr("VIP/S.VIP tồn ≥3 ngày"),
  locTong3: tr("Lọc tổng tồn ≥3 ngày"),
  tranhChap3: tr("Tranh chấp/KN ≥3 ngày"),
  luongDoiTra7: tr("Luồng đổi trả ≥7 ngày"),
  nskx1: tr("NSKX tồn ≥1 ngày"),
  ton20: tr("Tồn >20 ngày"),
  vipSvip7: tr("VIP/S.VIP tồn ≥4 ngày"),
  locTong5: tr("Lọc tổng tồn ≥5 ngày"),
  tranhChap5: tr("Tranh chấp/KN ≥5 ngày"),
  luongDoiTra10: tr("Luồng đổi trả ≥10 ngày"),
};

function chiTieuCanhBaoText(json: string): string {
  try {
    return (JSON.parse(json) as string[]).map((k) => CHI_TIEU_CANH_BAO_LABEL[k] ?? k).join(", ");
  } catch {
    return "";
  }
}

async function fetchCaseDetail(caseId: string): Promise<CaseDetailResponse> {
  return api.get<CaseDetailResponse>(`/cases/${caseId}`);
}

// Dung chung cho ca ca goc VA ca doi chieu (cung 1 namespace cache "case-{id}"/["case", id] -
// tan dung lai du lieu da tung mo truoc do cho ca nao). Xem comment goc o cho goi lan dau ve ly do
// dieu kien "caLap !== undefined" bat buoc phai co (bug ca "1255604").
// Gop cac lan hoi version gan nhau (mo nhieu ca / ca doi chieu lien tiep) thanh 1 request trong 15s.
let detailVersionPromise: { at: number; p: Promise<string> } | null = null;
function getCurrentDetailVersion(): Promise<string> {
  if (!detailVersionPromise || Date.now() - detailVersionPromise.at > 15_000) {
    const p = api.get<{ detailVersion: string }>("/cases/detail-version").then((r) => r.detailVersion);
    p.catch(() => (detailVersionPromise = null));
    detailVersionPromise = { at: Date.now(), p };
  }
  return detailVersionPromise.p;
}

async function fetchCaseDetailCached(id: string): Promise<CacheEntry<CaseDetailResponse>> {
  const cacheKey = `case-${id}`;
  const cached = await getCachedEntry<CaseDetailResponse>(cacheKey);
  if (cached && cached.data.case.thoi_gian_hoan_thanh && cached.data.caLap !== undefined) {
    // Chi dung cache khi du lieu lien quan CHUA doi tu luc luu (bug 2026-09-30: truoc day giu vo thoi han,
    // vi pham import/QC chot tu noi khac khong hien). Loi mang khi hoi version -> van dung cache nhu cu.
    const current = await getCurrentDetailVersion().catch(() => null);
    if (current === null || current === cached.data.detailVersion) return cached;
  }

  const fresh = await fetchCaseDetail(id);
  if (fresh.case.thoi_gian_hoan_thanh) return setCachedEntry(cacheKey, fresh);
  return { data: fresh, cachedAt: new Date().toISOString() };
}

// parseDbDateTime() gia dinh CO gio (them "T00:00:00" truoc khi cong offset se sai dang neu goi
// truc tiep tren chuoi ngay thuan) - mot so ca backfill thang 7/2026 chi co ngay thuan, nen can them
// " 00:00:00" truoc khi parse. Dung chung cho "gap_days" hien thi trong tab Ca lap (badge tren cung +
// tung dong "Chuoi lich su theo serial" - CHOT 2026-08-20: 2 cho nay PHAI dung 1 cong thuc duy nhat).
// Badge trang thai ca dau phan Thong tin: ca da dong ma tien do "Không hoàn thành XLSC" (CRM/Odoo "Thất
// bại") hien "Thất bại" thay vi "Đã hoàn thành" (khop ticker "Ca thất bại", lib/caseTickers.ts).
function caseStatusBadge(c: CaseRow) {
  if (!c.thoi_gian_hoan_thanh) return <Badge tone="amber">{tr("Đang tồn đọng")}</Badge>;
  if (c.tien_do_hoan_thanh === "Không hoàn thành XLSC") return <Badge tone="coral">{tr("Thất bại")}</Badge>;
  return <Badge tone="teal">{tr("Đã hoàn thành")}</Badge>;
}

// Badge tom tat "Số lượng ảnh" (case_dvbh.so_luong_anh, migration 0143, chi nguon Odoo) - anh CHUA
// xem duoc tu dvbh (link goc can dang nhap Odoo, link cong khai chi song ~15 phut, xem types.ts) nen
// chi hien SO LUONG de nguoi doc xac dinh nhanh case co anh gi, title la breakdown theo 5 nhom.
function soLuongAnhBadge(c: CaseRow) {
  // Co danh sach anh & video Odoo (migration 0166) -> dem tu do, khop muc "Hình ảnh báo cáo công việc" (2026-11-13).
  const media = parseAnhVideoOdoo(c.anh_video_odoo);
  if (media.length) {
    const d = demAnhVideoOdoo(media);
    return (
      <span title={d.theoNhom.map(([n, k]) => `${n} ${k}`).join(" · ") + " " + tr("(nguồn Odoo)")}>
        <Badge tone="ocean">
          {d.anh > 0 && `📷 ${d.anh} ${tr("ảnh")}`}
          {d.anh > 0 && d.video > 0 && " · "}
          {d.video > 0 && `🎬 ${d.video} ${tr("video")}`}
          {" "}{tr("(Odoo)")}
        </Badge>
      </span>
    );
  }
  const sl = parseSoLuongAnh(c.so_luong_anh);
  if (!sl) return null;
  const total = sl.ben_trong + sl.ben_ngoai + sl.bao_cao + sl.tem_serial + sl.bang_chung_huy;
  const title = tr("Bên trong {0} · Bên ngoài {1} · Báo cáo {2} · Tem serial {3} · Bằng chứng hủy {4} (nguồn Odoo, xem ảnh trực tiếp trên Odoo)", sl.ben_trong, sl.ben_ngoai, sl.bao_cao, sl.tem_serial, sl.bang_chung_huy);
  return (
    <span title={title}>
      <Badge tone="ocean">📷 {total}  {tr("ảnh (Odoo)")}</Badge>
    </span>
  );
}

function parseFlexibleDbDate(v: string) {
  return parseDbDateTime(v.includes(":") ? v : `${v} 00:00:00`);
}

// Phan "chi doc" cua thong tin khach hang (fields grid + 3 Card) - dung chung cho ca goc (cot trai,
// co them nut hanh dong bao quanh o noi goi) va ca doi chieu (cot giua, thuan tham khao, khong nut
// hanh dong). "serialExtra" la phan tu dat canh Serial (nut them Blacklist hoac badge da blacklist).
// "xuLyTabs" (2026-10-07): chi ca goc truyen - gom phan thong tin duoi Khach hang/Serial vao 1 the chia
// tab con: Co ban (khu vuc/dia chi/KTV/moc thoi gian) / Xu ly / Bo sung (anh + doanh thu + phan loai) /
// Linh kien loi / Linh kien bao hanh (2 tab cuoi chuyen tu thanh tab chinh vao). Ca doi chieu khong
// truyen -> giu nguyen bo cuc cu (luoi + cac Card xep doc).
// "layout" (2026-10-08, chon o the, luu localStorage tung may): 1 = 5 tab (Cơ bản/Xử lý/Bổ sung/Lỗi/Gửi BH);
// 2 = 3 tab (Nội dung gop Co ban+Xu ly+Bo sung / Lỗi / Gửi BH); 3 = 1 tab "Thông tin case" xep doc tat ca.
export type CaseInfoLayout = 1 | 2 | 3;
const CASE_INFO_LAYOUT_KEY = "dvbh_case_info_layout";
function readCaseInfoLayout(): CaseInfoLayout {
  try {
    const v = Number(localStorage.getItem(CASE_INFO_LAYOUT_KEY));
    return v === 2 || v === 3 ? v : 1;
  } catch {
    return 1;
  }
}
const CASE_INFO_LAYOUT_HINT: Record<CaseInfoLayout, string> = {
  1: tr("Kiểu 1: 7 tab — Cơ bản / Xử lý / Bổ sung / Lỗi / Gửi BH / Lịch hẹn / Xin hủy"),
  2: tr("Kiểu 2: 5 tab — Nội dung / Lỗi / Gửi BH / Lịch hẹn / Xin hủy"),
  3: tr("Kiểu 3: 1 tab — gộp tất cả thông tin case"),
};
type XuLyTabs = {
  active: string;
  onChange: (key: string) => void;
  layout: CaseInfoLayout;
  onLayoutChange: (l: CaseInfoLayout) => void;
  countLoi: number;
  countBaoHanh: number;
  countLichHen: number;
  countYeuCauHuy: number;
  panels: Record<string, ReactNode>;
  cardRef: RefObject<HTMLDivElement>;
  // Truong nguoi dung chon AN (nut ⚙, components/CaseInfoFieldSettings.tsx) - khoa = nhan truong.
  an: Set<string>;
  onAnChange: (an: Set<string>) => void;
};
// Ca cu (chi co dia chi cu, vd QuickSight): hien them tinh MOI quy doi theo bang "Quy đổi tỉnh" (2026-10-10, lib/diaGioi.ts).
function DiaChiCaCu({ c, hienMoi = true, hienCu = true }: { c: CaseRow; hienMoi?: boolean; hienCu?: boolean }) {
  const { idx } = useDiaGioiIndex();
  const tinhMoi = c.tinh ? idx.tinhMoi(c.tinh, null) : "";
  return (
    <div className="space-y-1">
      {hienMoi && (
        <div className="flex items-start gap-2">
          <Badge tone="teal">{tr("Mới")}</Badge>
          <span>
            {tinhMoi || "—"}
            {tinhMoi && <span className="ml-1 text-[11px] text-[var(--ink-400)]">{tr("(quy đổi từ tỉnh cũ)")}</span>}
          </span>
        </div>
      )}
      {hienCu && (
        <div className="flex items-start gap-2 text-[var(--ink-600)]">
          <Badge tone="gray">{tr("Cũ")}</Badge>
          <span>{[c.quan_huyen, c.tinh ? idx.tinhCu(c.tinh) : null].filter(Boolean).join(", ") || "—"}</span>
        </div>
      )}
    </div>
  );
}

// Admin sua tay khu vuc cua DUNG ca nay (backend PATCH/DELETE /cases/:id/khu-vuc, migration 0133) -
// gia tri sua tay song sot qua import CRM; CRM van cap nhat khu_vuc_crm de "Khoi phuc theo CRM".
// Tai lai 1 ca sau khi sua (khu vuc / doanh thu chuan) - ghi de cache IndexedDB voi ca da dong.
async function lamMoiCa(qc: ReturnType<typeof useQueryClient>, id: string) {
  const fresh = await fetchCaseDetail(id);
  const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${id}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
  qc.setQueryData(["case", id], newEntry);
}
function DtHdBhCaPanel({ c }: { c: CaseRow }) {
  const qc = useQueryClient();
  return <DtHdBhPanel c={c} onCaseChanged={() => lamMoiCa(qc, String(c.id))} />;
}
/** "Đối tác" chuẩn toàn hệ thống (lib/doiTacChuan.ts, 2026-12-08): tự tính NSKX → B2B → Karofi; Admin sửa tay (chọn từ danh mục, thêm được tên mới)
 * thì lựa chọn của Admin được ưu tiên. Đối tác CRM gốc hiện ở dòng phụ. Ghi đè đọc riêng /doi-tac/ca/:id (không đụng cache chi tiết ca). */
function DoiTacField({ c }: { c: CaseRow }) {
  const auth = useAuth();
  const isAdmin = auth.status === "authenticated" && auth.user.vai_tro === "Admin";
  const qc = useQueryClient();
  const addToast = useToast();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [tenMoi, setTenMoi] = useState("");
  const [lyDo, setLyDo] = useState("");
  type GhiDe = { doi_tac: string; sua_at: string; sua_by: string | null; ly_do: string | null };
  const { data } = useQuery({
    queryKey: ["doi-tac-ca", String(c.id)],
    queryFn: () => api.get<{ ghiDe: GhiDe | null }>(`/doi-tac/ca/${encodeURIComponent(String(c.id))}`),
    staleTime: 60_000,
  });
  const { data: dm } = useQuery({
    queryKey: ["doi-tac-danh-muc"],
    queryFn: () => api.get<{ rows: { ten: string }[] }>("/doi-tac/danh-muc"),
    enabled: open,
  });
  const ghiDe = data?.ghiDe ?? null;
  const tuTinh = doiTacTuTinh(c as unknown as Record<string, unknown>);
  const hienTai = ghiDe?.doi_tac ?? tuTinh;
  const lamMoi = () => qc.invalidateQueries({ queryKey: ["doi-tac-ca", String(c.id)] });
  const save = useMutation({
    mutationFn: async () => {
      let ten = value;
      if (tenMoi.trim()) {
        const r = await api.post<{ ten: string }>("/doi-tac/danh-muc", { ten: tenMoi.trim() });
        ten = r.ten;
        qc.invalidateQueries({ queryKey: ["doi-tac-danh-muc"] });
      }
      await api.put(`/doi-tac/ca/${encodeURIComponent(String(c.id))}`, { doi_tac: ten, ly_do: lyDo.trim() || undefined });
    },
    onSuccess: async () => {
      addToast(tr("Đã cập nhật đối tác"));
      setOpen(false);
      await lamMoi();
    },
    onError: () => addToast(tr("Không thể lưu đối tác, thử lại sau.")),
  });
  const restore = useMutation({
    mutationFn: () => api.delete(`/doi-tac/ca/${encodeURIComponent(String(c.id))}`),
    onSuccess: async () => {
      addToast(tr("Đã bỏ sửa tay, đối tác tính tự động"));
      await lamMoi();
    },
    onError: () => addToast(tr("Không thể khôi phục, thử lại sau.")),
  });
  const options = Array.from(new Set([...(dm?.rows.map((x) => x.ten) ?? ["NSKX", "B2B", "Karofi"]), hienTai]));
  const chon = tenMoi.trim() || value;
  return (
    <>
      <Field
        label={tr("Đối tác")}
        value={
          <div className="space-y-1">
            <span className="flex items-center gap-1.5">
              <b>{hienTai}</b>
              {isAdmin && (
                <button
                  type="button"
                  title={tr("Sửa đối tác của ca này (Admin)")}
                  onClick={() => {
                    setValue(hienTai);
                    setTenMoi("");
                    setLyDo(ghiDe?.ly_do ?? "");
                    setOpen(true);
                  }}
                  className="focus-ring rounded px-1 text-xs text-[var(--ink-400)] hover:text-[var(--ocean-600)]"
                >
                  ✎
                </button>
              )}
            </span>
            <div className="text-[11px] font-normal text-[var(--ink-400)]">
              {ghiDe ? (
                <>
                  <Badge tone="amber">{tr("Sửa tay")}</Badge> {ghiDe.sua_by} · {fmtDateTime(ghiDe.sua_at)}
                  {ghiDe.ly_do ? ` · ${ghiDe.ly_do}` : ""} · {tr("Tự tính")}: {tuTinh}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => restore.mutate()}
                      disabled={restore.isPending}
                      className="ml-1 font-semibold text-[var(--ocean-600)] hover:underline disabled:opacity-40"
                    >
                      {restore.isPending ? tr("Đang khôi phục…") : tr("Bỏ sửa tay")}
                    </button>
                  )}
                </>
              ) : (
                <>{tr("Tự tính")}</>
              )}
              {" · "}CRM: {c.doi_tac || "—"}
            </div>
          </div>
        }
      />
      {isAdmin && (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title={tr("Sửa đối tác ca {0}", c.id)}
          footer={
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setOpen(false)}>
                {tr("Hủy")}</Btn>
              <Btn onClick={() => save.mutate()} disabled={!chon || (chon === ghiDe?.doi_tac && lyDo === (ghiDe?.ly_do ?? "")) || save.isPending}>
                {save.isPending ? tr("Đang lưu…") : tr("Lưu")}
              </Btn>
            </div>
          }
        >
          <div className="space-y-2 text-sm">
            <div className="text-[var(--ink-600)]">
              {tr("Tự tính: NSKX (theo menu QL NSKX) → B2B → còn lại Karofi. Đối tác Admin chọn được ưu tiên cho đúng ca này ở mọi nơi dùng đối tác chuẩn (vd Mẫu tính lương); import CRM không ghi đè.")}</div>
            <Select value={value} onChange={setValue} options={options.map((k) => ({ value: k, label: k }))} className="w-full" />
            <input
              value={tenMoi}
              onChange={(e) => setTenMoi(e.target.value)}
              maxLength={60}
              placeholder={tr("Hoặc thêm đối tác mới vào danh mục…")}
              className="focus-ring w-full rounded-lg border border-[var(--line)] px-3 py-1.5"
            />
            <input
              value={lyDo}
              onChange={(e) => setLyDo(e.target.value)}
              placeholder={tr("Lý do (không bắt buộc)")}
              className="focus-ring w-full rounded-lg border border-[var(--line)] px-3 py-1.5"
            />
          </div>
        </Modal>
      )}
    </>
  );
}
function KhuVucField({ c }: { c: CaseRow }) {
  const auth = useAuth();
  const isAdmin = auth.status === "authenticated" && auth.user.vai_tro === "Admin";
  const qc = useQueryClient();
  const addToast = useToast();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(c.khu_vuc ?? "");
  const { data: filters } = useQuery({
    queryKey: ["dashboard-filters"],
    queryFn: () => api.get<{ khuVuc: string[] }>("/dashboard/filters"),
    enabled: open,
  });
  async function refresh() {
    const fresh = await fetchCaseDetail(String(c.id));
    const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${c.id}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
    qc.setQueryData(["case", String(c.id)], newEntry);
    qc.invalidateQueries({ queryKey: ["backlog-list"] });
    qc.invalidateQueries({ queryKey: ["backlog-by-khu-vuc"] });
    // Man Quan ly ton keo 1 lan (key bat dau "backlog-stats", gom ca bao cao 08:00 - truoc la query rieng tu lam moi 3 phut).
    qc.invalidateQueries({ queryKey: ["backlog-stats"] });
    qc.invalidateQueries({ queryKey: ["notifications-count"] });
  }
  const save = useMutation({
    mutationFn: () => api.patch(`/cases/${c.id}/khu-vuc`, { khu_vuc: value }),
    onSuccess: async () => {
      addToast(tr("Đã cập nhật khu vực"));
      setOpen(false);
      await refresh();
    },
    onError: () => addToast(tr("Không thể lưu khu vực, thử lại sau.")),
  });
  const restore = useMutation({
    mutationFn: () => api.delete(`/cases/${c.id}/khu-vuc`),
    onSuccess: async () => {
      addToast(tr("Đã khôi phục khu vực theo CRM"));
      await refresh();
    },
    onError: () => addToast(tr("Không thể khôi phục, thử lại sau.")),
  });
  const options = Array.from(new Set([...(filters?.khuVuc ?? []), ...(c.khu_vuc ? [c.khu_vuc] : [])]));
  return (
    <>
      <Field
        label={tr("Khu vực")}
        value={
          <div className="space-y-1">
            <span className="flex items-center gap-1.5">
              {shortKhuVuc(c.khu_vuc)}
              {isAdmin && (
                <button
                  type="button"
                  title={tr("Sửa khu vực của ca này (Admin)")}
                  onClick={() => {
                    setValue(c.khu_vuc ?? "");
                    setOpen(true);
                  }}
                  className="focus-ring rounded px-1 text-xs text-[var(--ink-400)] hover:text-[var(--ocean-600)]"
                >
                  ✎
                </button>
              )}
            </span>
            {c.khu_vuc_sua_at && (
              <div className="text-[11px] font-normal text-[var(--ink-400)]">
                <Badge tone="amber">{tr("Sửa tay")}</Badge> {c.khu_vuc_sua_by} · {fmtDateTime(c.khu_vuc_sua_at)} · CRM: {shortKhuVuc(c.khu_vuc_crm) || "—"}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => restore.mutate()}
                    disabled={restore.isPending}
                    className="ml-1 font-semibold text-[var(--ocean-600)] hover:underline disabled:opacity-40"
                  >
                    {restore.isPending ? tr("Đang khôi phục…") : tr("Khôi phục theo CRM")}
                  </button>
                )}
              </div>
            )}
          </div>
        }
      />
      {isAdmin && (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title={tr("Sửa khu vực ca {0}", c.id)}
          footer={
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setOpen(false)}>
                {tr("Hủy")}</Btn>
              <Btn onClick={() => save.mutate()} disabled={!value || value === c.khu_vuc || save.isPending}>
                {save.isPending ? tr("Đang lưu…") : tr("Lưu")}
              </Btn>
            </div>
          }
        >
          <div className="space-y-2 text-sm">
            <div className="text-[var(--ink-600)]">
              {tr("Chỉ áp dụng cho đúng ca này. Các lần import CRM sau sẽ không ghi đè khu vực đã sửa tay (vẫn khôi phục theo CRM được).")}</div>
            <Select value={value} onChange={setValue} options={options.map((k) => ({ value: k, label: k }))} className="w-full" />
          </div>
        </Modal>
      )}
    </>
  );
}

function renderCaseFieldsGrid(
  c: CaseRow,
  serialExtra?: ReactNode,
  serialBlacklisted?: boolean,
  canEditKtvPhone?: boolean,
  onSerialClick?: () => void,
  xuLyTabs?: XuLyTabs,
  lada?: CaseLadaRow[],
) {
  // Truong bi an qua nut ⚙ (chi the co xuLyTabs - ca goc + ca doi chieu); khoa = nhan hien thi.
  const an = xuLyTabs?.an;
  const hien = (nhan: string) => !an?.has(nhan);
  const hienMoi = hien("Địa chỉ mới");
  const hienCu = hien("Địa chỉ cũ");
  const topFields = (
    <>
      {hien("Khách hàng") && <Field label={tr("Khách hàng")} value={c.khach_hang ?? "—"} />}
      {hien("Serial") && <Field
        label="Serial"
        value={
          <span className="flex items-center gap-2">
            {c.seri_san_pham && onSerialClick ? (
              <button
                type="button"
                onClick={onSerialClick}
                title={tr("Xem các ca trùng serial này")}
                className={`font-mono underline decoration-dotted underline-offset-2 hover:text-[var(--ocean-600)] focus-ring rounded ${
                  serialBlacklisted ? "line-through text-[var(--ink-400)]" : ""
                }`}
              >
                {c.seri_san_pham}
              </button>
            ) : (
              <span className={`font-mono ${serialBlacklisted ? "line-through text-[var(--ink-400)]" : ""}`}>{c.seri_san_pham ?? "—"}</span>
            )}
            {serialExtra}
          </span>
        }
      />}
      {lada && lada.length > 0 && hien("ID Lada") && <Field label={tr("ID Lada")} value={<LadaIds caseId={c.id} items={lada} />} />}
    </>
  );
  // 2026-11-07: gom cac moc thoi gian + "Đúng hạn" (DVBH) + SLA Odoo vao 1 vung "Thời hạn và SLA" de doi chieu
  // tai 1 cho. Tung truong van an/hien rieng qua nut ⚙ (khoa nhan giu nguyen); an het -> khong ve khung.
  const thoiHanItems = [
    hien("Tiếp nhận CSKH") && <Field key="tn" label={tr("Tiếp nhận CSKH")} value={fmtDateTime(c.thoi_gian_cskh_tiep_nhan)} />,
    hien("Hẹn xử lý") && <Field key="hen" label={tr("Hẹn xử lý")} value={fmtDateTime(c.thoi_gian_hen_xu_ly)} />,
    hien("Thời gian hoàn thành") && <Field key="ht" label={tr("Thời gian hoàn thành")} value={fmtDateTime(c.thoi_gian_hoan_thanh)} />,
    hien("Dự kiến hoàn thành (giải trình gần nhất)") && (
      <Field key="dk" label={tr("Dự kiến hoàn thành (giải trình gần nhất)")} value={fmtDateTime(c.last_ngay_du_kien_hoan_thanh)} />
    ),
    hien("Đúng hạn / Xử lý 24h") && (
      <Field key="dh" label={tr("Đúng hạn / Xử lý 24h")} value={`${gt(c.dung_han) ?? "—"} / ${gt(c.xu_ly_24h_bucket) ?? "—"}`} />
    ),
    // SLA khong loai tru (migration 0163) - chi hien khi pipeline da gui (SEND_SLA_KHONG_LOAI_TRU).
    hien("Đúng hạn / Xử lý 24h") && (c.dung_han_klt || c.so_gio_xu_ly_klt != null) && (
      <Field
        key="dhklt"
        label={tr("Đúng hạn không loại trừ")}
        value={`${gt(c.dung_han_klt) ?? "—"}${c.so_gio_xu_ly_klt != null ? ` (${Math.round(c.so_gio_xu_ly_klt * 10) / 10}h)` : ""}`}
      />
    ),
  ].filter(Boolean);
  const slaOdoo = hien("SLA Odoo") && coSlaOdoo(c);
  const thoiHanZone =
    thoiHanItems.length > 0 || slaOdoo ? (
      <div className="col-span-2 rounded-lg border border-[var(--line)] px-3 py-2.5">
        <div className="text-[11px] font-semibold text-[var(--ink-400)] uppercase tracking-wide mb-2">{tr("Thời hạn và SLA")}</div>
        {thoiHanItems.length > 0 && <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">{thoiHanItems}</div>}
        {slaOdoo && (
          <div className={thoiHanItems.length > 0 ? "mt-2.5 pt-2.5 border-t border-[var(--line)]" : ""}>
            <Field label={tr("SLA Odoo")} value={<SlaOdooLine c={c} />} />
          </div>
        )}
      </div>
    ) : null;
  const coBanFields = (
    <>
      {/* Ca Odoo (ma SC...) luon hien 2 dong Mới/Cũ: Odoo khong nhap dia chi cu thi ghi ro, tranh hieu nham la chua dong bo */}
      {c.tinh_moi || c.xa_moi || c.tinh_cu || c.huyen_cu || c.xa_cu || /^SC\d/.test(String(c.id)) ? (
        <>
          {hien("Khu vực") && <KhuVucField c={c} />}
          {(hienMoi || hienCu) && (
            <div className="col-span-2">
              <Field
                label={tr("Địa chỉ")}
                value={
                  <div className="space-y-1">
                    {hienMoi && (
                      <div className="flex items-start gap-2">
                        <Badge tone="teal">{tr("Mới")}</Badge>
                        <span>{[c.xa_moi, c.tinh_moi].filter(Boolean).join(", ") || "—"}</span>
                      </div>
                    )}
                    {hienCu && (
                      <div className="flex items-start gap-2 text-[var(--ink-600)]">
                        <Badge tone="gray">{tr("Cũ")}</Badge>
                        <span>{[c.xa_cu, c.huyen_cu ?? c.quan_huyen, c.tinh_cu ?? c.tinh].filter(Boolean).join(", ") || tr("— (Odoo không nhập)")}</span>
                      </div>
                    )}
                  </div>
                }
              />
            </div>
          )}
        </>
      ) : (
        <>
          {hien("Khu vực") && <KhuVucField c={c} />}
          {(hienMoi || hienCu) && (
            <div className="col-span-2">
              <Field label={tr("Địa chỉ")} value={<DiaChiCaCu c={c} hienMoi={hienMoi} hienCu={hienCu} />} />
            </div>
          )}
        </>
      )}
      {hien("Hãng / Nhóm SP") && <Field label={tr("Hãng / Nhóm SP")} value={`${c.hang ?? "—"} — ${gt(c.nhom_san_pham) ?? "—"}`} />}
      {hien("Trạm triển khai") && <Field label={tr("Trạm triển khai")} value={<KtvNameWithPhone kyThuatVien={c.ky_thuat_vien} canEdit={!!canEditKtvPhone} phoneBelow copyTen />} />}
      {hien("KTV triển khai") && <Field
        label={tr("KTV triển khai")}
        value={
          <>
            {ktvHienThi(c) !== c.ky_thuat_vien ? (
              // v1.736: ten ghep "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts)
              <KtvNameWithPhone kyThuatVien={ktvHienThi(c)} canEdit={!!canEditKtvPhone} copyTen />
            ) : (
              <span className="text-[var(--ink-500)]">{tr("= Trạm triển khai")}</span>
            )}
            {/* Odoo (migration 0155): nhan viec / check-in / ly do tra viec - an rieng qua nut ⚙ */}
            {hien("Nhận việc / check-in (Odoo)") && <KtvOdooStatus c={c} />}
          </>
        }
      />}
      {thoiHanZone}
      {hien("Ngày import") && <Field label={tr("Ngày import")} value={fmtDateTime(c.ngay_import)} />}
      {hien("Cập nhật gần nhất") && <Field label={tr("Cập nhật gần nhất")} value={fmtDateTime(c.ngay_cap_nhat_gan_nhat)} />}
    </>
  );
  const xuLyGrid = (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
      {hien("Nhóm / Loại yêu cầu") && <Field label={tr("Nhóm / Loại yêu cầu")} value={`${gt(c.nhom_yeu_cau) ?? "—"} — ${gt(c.loai_yeu_cau) ?? "—"}`} />}
      {hien("Mức độ") && <Field label={tr("Mức độ")} value={mucDoBadge(c.muc_do) ?? "—"} />}
      {hien("Cách thức xử lý") && <Field label={tr("Cách thức xử lý")} value={gtCachThuc(c.cach_thuc_xu_ly) ?? "—"} />}
      {hien("Sản phẩm bảo hành") && <Field label={tr("Sản phẩm bảo hành")} value={c.san_pham_bao_hanh ?? "—"} />}
      {hien("Hình thức bảo hành") && <Field label={tr("Hình thức bảo hành")} value={gt(c.hinh_thuc_bao_hanh) ?? "—"} />}
      {c.ghi_chu_loai_dv && <Field label={tr("Ghi chú loại dịch vụ")} value={c.ghi_chu_loai_dv} />}
      {hien("Tiến độ hoàn thành") && (
        <Field
          label={tr("Tiến độ hoàn thành")}
          value={
            // Trang thai con Odoo (migration 0173) ngay duoi trang thai chung - ca QuickSight khong co -> chi 1 dong nhu cu.
            c.trang_thai_odoo ? (
              <span className="block">
                <span className="block">{gt(c.tien_do_hoan_thanh) ?? "—"}</span>
                <span className="block text-xs text-[var(--ink-400)]" title={tr("Trạng thái Odoo")}>↳ {c.trang_thai_odoo}</span>
              </span>
            ) : (
              gt(c.tien_do_hoan_thanh) ?? "—"
            )
          }
        />
      )}
      {hien("Lý do hủy") && <Field label={tr("Lý do hủy")} value={gt(c.ly_do_huy) ?? "—"} />}
      {hien("Lý do quá hạn") && <Field label={tr("Lý do quá hạn")} value={gt(c.ly_do_qua_han) ?? "—"} />}
      {hien("Hiện tượng lỗi") && coHienTuongOdoo(c) && (
        <div className="col-span-2">
          <Field label={tr("Hiện tượng lỗi")} value={<HienTuongOdooValue c={c} />} />
        </div>
      )}
      {hien("Mô tả lỗi") && (
        <div className="col-span-2">
          <Field label={tr("Mô tả lỗi")} value={c.mo_ta_loi ?? "—"} />
        </div>
      )}
      {hien("Lưu ý lỗi linh kiện") && (
        <div className="col-span-2">
          <Field label={tr("Lưu ý lỗi linh kiện")} value={dl(c.luu_y_loi_linh_kien) ?? "—"} />
        </div>
      )}
      {hien("Nội dung xử lý chi tiết") && (
        <div className="col-span-2">
          <Field label={tr("Nội dung xử lý chi tiết")} value={c.noi_dung_xu_ly ?? "—"} />
        </div>
      )}
    </div>
  );
  // "Ảnh & Video Odoo" (migration 0166): link OCRM can phien dang nhap OCRM, khong nhung <img> duoc tu ten
  // mien nay -> hien rieng duoi gallery dang o link mo tab moi (xem OdooMediaLinks).
  const anhVideoOdoo = parseAnhVideoOdoo(c.anh_video_odoo);
  const demOdoo = demAnhVideoOdoo(anhVideoOdoo);
  const soAnh = parseLinkHinhAnh(c.link_hinh_anh).length + demOdoo.anh;
  const nhanSoAnh = [soAnh > 0 ? tr("{0} ảnh", soAnh) : "", demOdoo.video > 0 ? tr("{0} video", demOdoo.video) : ""].filter(Boolean).join(" · ");
  const hinhAnhSection = (
    <>
      <div className="font-display font-bold text-sm mb-3">
        {tr("Hình ảnh báo cáo công việc")}{nhanSoAnh && ` (${nhanSoAnh})`}
      </div>
      {(parseLinkHinhAnh(c.link_hinh_anh).length > 0 || anhVideoOdoo.length === 0) && <CaseImageGallery linkHinhAnh={c.link_hinh_anh} />}
      <OdooMediaLinks items={anhVideoOdoo} />
    </>
  );
  const coPhi = hien("Thu phí") && coPhiOdoo(c);
  const doanhThuSection = (
    <>
      <div className="font-display font-bold text-sm mb-3">{coPhi ? tr("Doanh thu và thu phí") : tr("Doanh thu")}</div>
      <div className="grid grid-cols-3 gap-x-4 gap-y-2.5 text-sm">
        <Field label={tr("DT sản phẩm")} value={fmtVND(c.dt_san_pham)} />
        <Field label={tr("DT linh kiện")} value={fmtVND(c.dt_linh_kien)} />
        <Field label={tr("DT dịch vụ")} value={fmtVND(c.dt_dich_vu)} />
        {coPhi && (
          <div className="col-span-3">
            <Field label={tr("Thu phí (Odoo)")} value={<PhiOdooLine c={c} />} />
          </div>
        )}
        <DtHdBhCaPanel c={c} />
      </div>
    </>
  );
  const phanLoaiSection = (
    <>
      <div className="font-display font-bold text-sm mb-3">{tr("Phân loại & nguồn gốc")}</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
        <DoiTacField c={c} />
        <Field label={tr("Ngày mua")} value={fmtDate(c.ngay_mua)} />
        <Field label={tr("Ngày sản xuất")} value={fmtDate(c.ngay_san_xuat)} />
        <Field label={tr("Nhóm khách hàng")} value={gt(c.nhom_kh) ?? "—"} />
        {hien("Bảo hành nhà máy") && <BaoHanhNhaMayField c={c} />}
        <Field label={tr("Ngành / Loại ngành")} value={`${gt(c.nganh) ?? "—"} — ${gt(c.loai_nganh) ?? "—"}`} />
        <Field
          label="Link CRM"
          value={
            c.link_crm ? (
              <a href={c.link_crm} target="_blank" rel="noreferrer" className="text-[var(--ocean-600)] underline">
                {tr("Mở trên CRM")}</a>
            ) : (
              "—"
            )
          }
        />
      </div>
    </>
  );

  if (xuLyTabs) {
    const { layout } = xuLyTabs;
    const loiTab: TabItem = { key: "loi-linh-kien", label: tr("Lỗi"), count: xuLyTabs.countLoi };
    const bhTab: TabItem = { key: "bao-hanh", label: tr("Gửi BH"), count: xuLyTabs.countBaoHanh };
    const lichHenTab: TabItem = { key: "lich-hen", label: tr("Lịch hẹn"), count: xuLyTabs.countLichHen };
    const yeuCauHuyTab: TabItem = { key: "yeu-cau-huy", label: tr("Xin hủy"), count: xuLyTabs.countYeuCauHuy };
    const tabs: TabItem[] =
      layout === 3
        ? [{ key: "tat-ca", label: tr("Thông tin case") }]
        : layout === 2
          ? [{ key: "noi-dung", label: tr("Nội dung") }, loiTab, bhTab, lichHenTab, yeuCauHuyTab]
          : [{ key: "co-ban", label: tr("Cơ bản") }, { key: "xu-ly", label: tr("Xử lý") }, { key: "bo-sung", label: tr("Bổ sung") }, loiTab, bhTab, lichHenTab, yeuCauHuyTab];
    // Tab dang chon co the thuoc kieu khac (vd doi Kieu 1 -> 2 khi dang o "xu-ly") -> quy ve tab tuong ung.
    let active = xuLyTabs.active;
    if (!tabs.some((t) => t.key === active)) active = layout === 2 && ["co-ban", "xu-ly", "bo-sung"].includes(active) ? "noi-dung" : tabs[0].key;
    // 2026-10-09: Khach hang + Serial nam DAU tab "Co ban" (truoc day o tren the, ngoai tab).
    const coBanGrid = (
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
        {topFields}
        {coBanFields}
      </div>
    );
    const boSungParts = [
      hien("Hình ảnh báo cáo công việc") && <div key="anh">{hinhAnhSection}</div>,
      hien("Doanh thu") && <div key="dt">{doanhThuSection}</div>,
      hien("Phân loại & nguồn gốc") && <div key="pl">{phanLoaiSection}</div>,
    ].filter(Boolean);
    const boSung = (
      <div className="space-y-4 [&>*+*]:border-t [&>*+*]:border-[var(--line)] [&>*+*]:pt-4">
        {boSungParts.length > 0 ? boSungParts : <div className="text-sm text-[var(--ink-400)]">{tr("Đã ẩn toàn bộ mục bổ sung (nút ⚙).")}</div>}
      </div>
    );
    // Kieu 2/3 xep doc nhieu phan, ngan bang duong ke - KHONG hien tieu de trung gian (chot 2026-10-08); data-sec de
    // jumpToTab cuon toi dung phan.
    const sec = (key: string, node: ReactNode) => (
      <div key={key} data-sec={key} className="scroll-mt-4">
        {node}
      </div>
    );
    const stack = (parts: ReactNode[]) => <div className="space-y-4 [&>*+*]:border-t [&>*+*]:border-[var(--line)] [&>*+*]:pt-4">{parts}</div>;
    const noiDung = [sec("co-ban", coBanGrid), sec("xu-ly", xuLyGrid), sec("bo-sung", boSung)];
    return (
      <>
        <div ref={xuLyTabs.cardRef} className="scroll-mt-4">
          <Card className="p-4">
            {/* Dien thoai: nut Kieu 1/2/3 + ⚙ len 1 hang rieng phia tren (truoc day bop hang tab con ~60px, phai vuot ngang). */}
            <div className="flex flex-wrap sm:flex-nowrap items-start gap-2">
              <div className="w-full sm:w-auto sm:flex-1 min-w-0">
                <Tabs active={active} onChange={xuLyTabs.onChange} tabs={tabs} />
              </div>
              {KHUNG_MOI ? (
                <ONhom<string>
                  nho
                  className="mt-1.5 order-first sm:order-none ml-auto sm:ml-0"
                  ariaLabel={tr("Kiểu xem")}
                  value={String(layout)}
                  onChange={(v) => xuLyTabs.onLayoutChange(Number(v) as CaseInfoLayout)}
                  options={([1, 2, 3] as CaseInfoLayout[]).map((l) => ({ value: String(l), label: `${tr("Kiểu")} ${l}`, title: CASE_INFO_LAYOUT_HINT[l] }))}
                />
              ) : (
              <div className="flex shrink-0 rounded-lg border border-[var(--line)] overflow-hidden mt-1.5 order-first sm:order-none ml-auto sm:ml-0" role="group" aria-label={tr("Kiểu xem")}>
                {([1, 2, 3] as CaseInfoLayout[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    title={CASE_INFO_LAYOUT_HINT[l]}
                    onClick={() => xuLyTabs.onLayoutChange(l)}
                    className={`focus-ring px-2 py-1 text-xs font-semibold whitespace-nowrap ${
                      layout === l ? "bg-[var(--ocean-500)] text-white" : "text-[var(--ink-500)] hover:bg-slate-100"
                    }`}
                  >
                    {tr("Kiểu")} {l}
                  </button>
                ))}
              </div>
              )}
              <div className="order-first sm:order-none"><CaseInfoFieldSettings an={xuLyTabs.an} onChange={xuLyTabs.onAnChange} /></div>
            </div>
            {active === "co-ban" && coBanGrid}
            {active === "xu-ly" && xuLyGrid}
            {active === "bo-sung" && boSung}
            {active === "noi-dung" && stack(noiDung)}
            {active === "tat-ca" &&
              stack([
                ...noiDung,
                // Muc "Lỗi" da hien MOI don BH Odoo (gan duoi tung linh kien + nhom "không khớp") -> khong xep them muc "Gửi BH"
                // (lap y het, chu he thong 2026-11-13). Giu moc data-sec="bao-hanh" de nhay toi van cuon dung cho.
                sec(
                  "loi-linh-kien",
                  <>
                    <span data-sec="bao-hanh" className="block scroll-mt-4" />
                    {xuLyTabs.panels["loi-linh-kien"]}
                  </>,
                ),
                sec("lich-hen", xuLyTabs.panels["lich-hen"]),
                sec("yeu-cau-huy", xuLyTabs.panels["yeu-cau-huy"]),
              ])}
            {(active === "loi-linh-kien" || active === "bao-hanh" || active === "lich-hen" || active === "yeu-cau-huy") &&
              xuLyTabs.panels[active]}
          </Card>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm mb-4">
        {topFields}
        {coBanFields}
      </div>
      <Card className="p-4 mb-3">
        <div className="font-display font-bold text-sm mb-3">{tr("Thông tin xử lý")}</div>
        {xuLyGrid}
      </Card>
      <Card className="p-4 mb-3">{hinhAnhSection}</Card>
      <Card className="p-4 mb-3">{doanhThuSection}</Card>
      <Card className="p-4">{phanLoaiSection}</Card>
    </>
  );
}

// "Tien trinh chung": TIMELINE_TONE_* + LichSuChungEvent + giao dien nam o components/TienTrinhChung.tsx (2026-11-18).

export function CaseDetail({
  caseId,
  viewMode,
  tab,
  onTabChange,
  onViewModeChange,
  rootCaseId,
  onClose,
  onOpenCase,
  canGiaiTrinh,
  canGsLap,
  canQcLap,
  canNapGas,
  canHuyCa,
  coNskx = false,
  canGoBack,
  onBack,
  onBackToRoot,
  dieuHuongDs = null,
}: {
  caseId: string | null;
  viewMode: ViewMode;
  tab: string;
  onTabChange: (tab: string) => void;
  onViewModeChange: (mode: ViewMode) => void;
  rootCaseId: string | null;
  onClose: () => void;
  onOpenCase: (id: string) => void;
  canGiaiTrinh: boolean;
  canGsLap: boolean;
  canQcLap: boolean;
  canNapGas: boolean;
  canHuyCa: boolean;
  /** Nguoi xem co module "ql-nskx" -> ca NSKX (VN) co them tab "NSKX" (components/NskxPanel.tsx). */
  coNskx?: boolean;
  canGoBack: boolean;
  onBack: () => void;
  onBackToRoot: () => void;
  /** v1.790: mo tu 1 danh sach -> nut ‹ › xem ca truoc / ca sau (vi tri 0-based trong danh sach dang hien). */
  dieuHuongDs?: { viTri: number; tong: number; onTruoc: () => void; onSau: () => void } | null;
}) {
  // Popup dang mo -> khoa cuon trang goc phia sau (xem hooks/useLockBodyScroll.ts). CaseDetail LUON
  // duoc mount o App.tsx (tra null khi chua chon ca) nen phai gan theo caseId, khong khoa co dinh.
  useLockBodyScroll(!!caseId);
  // Phim tat ← / → (khi khong go trong o nhap, khong giu phim phu) = ca truoc / ca sau trong danh sach.
  useEffect(() => {
    if (!caseId || !dieuHuongDs) return;
    const ds = dieuHuongDs;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === "ArrowLeft" && ds.viTri > 0) { e.preventDefault(); ds.onTruoc(); }
      if (e.key === "ArrowRight" && ds.viTri < ds.tong - 1) { e.preventDefault(); ds.onSau(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [caseId, dieuHuongDs]);
  const addToast = useToast();
  const qc = useQueryClient();
  const personDir = usePersonDirectory();

  const { data: entry, isLoading } = useQuery({
    queryKey: ["case", caseId],
    queryFn: () => fetchCaseDetailCached(caseId!),
    enabled: caseId !== null,
  });

  const syncCaseMutation = useMutation({
    mutationFn: async () => {
      const fresh = await fetchCaseDetail(caseId!);
      return fresh.case.thoi_gian_hoan_thanh ? setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
    },
    onSuccess: (newEntry) => qc.setQueryData(["case", caseId], newEntry),
  });

  const data = entry?.data;
  const isFromCache = !!(data?.case.thoi_gian_hoan_thanh && entry);

  // Ca "doi chieu" (Phan 1: bang so sanh) - chi mot cot phu, doc-only, dung LAI dung namespace
  // cache ["case", id] nhu ca goc de tan dung du lieu da tung mo truoc do cho ca nao.
  const [compareId, setCompareId] = useState<string | null>(null);
  // Tab con trong the thong tin ca (co-ban / xu-ly / bo-sung / loi-linh-kien / bao-hanh) - xem renderCaseFieldsGrid.
  const [xuLyTab, setXuLyTab] = useState("co-ban");
  // Cot ca doi chieu dung cung the tab + Kieu xem (chung lua chon Kieu voi ca goc), tab dang mo rieng.
  const [compareXuLyTab, setCompareXuLyTab] = useState("co-ban");
  const compareCardRef = useRef<HTMLDivElement>(null);
  const [caseInfoLayout, setCaseInfoLayout] = useState<CaseInfoLayout>(readCaseInfoLayout);
  const [giaoDienCt, setGiaoDienCt] = useState<GiaoDienCt>(readGiaoDienCt);
  function changeGiaoDienCt(v: GiaoDienCt) {
    setGiaoDienCt(v);
    try {
      localStorage.setItem(GIAO_DIEN_CT_KEY, v);
    } catch {
      /* localStorage bi chan -> chi ap dung trong phien */
    }
  }
  // v2: tab dang chon o dai "Thong tin ngoai 8 buoc" (rieng voi `tab` cua v1).
  const [v2TabPhu, setV2TabPhu] = useState("tien-trinh-chung");
  // v2: khoa tab cu (onTabChange / openCase(id, tab) / chip "nhay tab") -> mo dung buoc hoac dai tab phu.
  const [v2YeuCauMo, setV2YeuCauMo] = useState<{ so: number | null; tabPhu: boolean; seq: number } | null>(null);
  const v2TabDauRef = useRef<{ caseId: string | null; tab: string } | null>(null);
  useEffect(() => {
    if (giaoDienCt !== "v2") return;
    const dau = v2TabDauRef.current;
    v2TabDauRef.current = { caseId, tab };
    // Lan dau mo ca voi tab MAC DINH (giai-trinh / info) -> khong tu mo buoc nao; tab khac (module ngoai chi dinh) hoac doi tab sau do -> dieu huong.
    if ((!dau || dau.caseId !== caseId) && (tab === "giai-trinh" || tab === "info")) return;
    if (dau && dau.caseId === caseId && dau.tab === tab) return;
    const TAB_BUOC: Record<string, number> = {
      info: 1, "co-ban": 1, "xu-ly": 1, "bo-sung": 1, "noi-dung": 1, "tat-ca": 1, "yeu-cau-huy": 1,
      "lich-hen": 2, "mua-hang": 3, "loi-linh-kien": 3, "thieu-hang": 4, "po-dat-hang": 4,
      "giai-trinh": 6, "bien-ban-hop": 6, "qc-thuc-te": 6, "bao-hanh-app": 7, "bao-hanh": 8,
    };
    if (TAB_BUOC[tab]) setV2YeuCauMo({ so: TAB_BUOC[tab], tabPhu: false, seq: Date.now() });
    else {
      setV2TabPhu(tab);
      setV2YeuCauMo({ so: null, tabPhu: true, seq: Date.now() });
    }
  }, [tab, caseId, giaoDienCt]);
  // Truong an/hien (nut ⚙) - luu localStorage, dung chung ca goc + ca doi chieu.
  const [anTruong, setAnTruong] = useState<Set<string>>(readAnTruong);
  function changeAnTruong(an: Set<string>) {
    setAnTruong(an);
    writeAnTruong(an);
  }
  function changeCaseInfoLayout(l: CaseInfoLayout) {
    setCaseInfoLayout(l);
    try {
      localStorage.setItem(CASE_INFO_LAYOUT_KEY, String(l));
    } catch {
      /* localStorage bi chan -> chi ap dung trong phien */
    }
  }
  const xuLyCardRef = useRef<HTMLDivElement>(null);
  const { data: compareEntry } = useQuery({
    queryKey: ["case", compareId],
    queryFn: () => fetchCaseDetailCached(compareId!),
    enabled: compareId !== null,
  });
  const compareData = compareEntry?.data;
  const compareC = compareData?.case;

  const { data: lyDoData } = useQuery({
    queryKey: ["settings-ly-do"],
    queryFn: () => fetchWithHashCache<{ rows: LyDoRow[] }>("settings-ly-do", "/settings/ly-do/version", "/settings/ly-do"),
    enabled: caseId !== null,
  });
  const { data: linhKienData } = useQuery({
    queryKey: ["settings-linh-kien"],
    queryFn: () => fetchWithHashCache<{ rows: LinhKienRow[] }>("settings-linh-kien", "/settings/linh-kien/version", "/settings/linh-kien"),
    enabled: caseId !== null,
  });

  // "Tranh chap, khieu nai" - tab moi, dung chung component TienTrinhPanel/TiepNhanModal voi
  // module TranhChapModule.tsx (xem components/TienTrinhPanel.tsx). Dung CHUNG queryKey
  // "settings-phan-loai-tranh-chap"/"settings-ket-qua-xu-ly-tranh-chap" voi module do de tan dung
  // cache neu ca 2 dang mo cung luc.
  const auth = useAuth();
  const currentUser = auth.status === "authenticated" ? auth.user : null;
  // Giai trinh vi pham (migration 0108) - chi Giam sat/Admin duoc nhap tay THAY cho KTV, khop
  // requireRole("Giam sat", "Admin") o backend/src/routes/viPham.ts POST /:id/giai-trinh.
  const canGiaiTrinhViPham = currentUser?.vai_tro === "Giam sat" || currentUser?.vai_tro === "Admin";
  // Chot/bo vi pham cap 2 - khop requireRole("QC", "Admin") o backend/src/routes/viPham.ts PATCH
  // /:id/cap2 (truoc gio chi co UI trong SurveyModule.tsx tab "Cho QC", them tai day de QC chot ngay
  // trong popup chi tiet ca, khong phai roi sang module khac).
  const canChotCap2ViPham = currentUser?.vai_tro === "QC" || currentUser?.vai_tro === "Admin";
  // Tao vi_pham THU CONG (migration 0113, yeu cau chu he thong 2026-09-16) - moi vai tro TRU Viewer,
  // khop requireRole(...) o backend/src/routes/viPham.ts POST /case/:caseId.
  const canTaoViPhamThuCong = !!currentUser && currentUser.vai_tro !== "Viewer";
  // Danh muc "Loai loi vi pham" (migration 0112) - cho QC chon lai loai loi thuc te luc chot cap 2
  // (xem PATCH /:id/cap2 va state "qcKetQuaCap1Override" ben duoi), VA cho form tao vi_pham thu cong
  // ben duoi (dung CHUNG danh muc, giong SurveyCallWorkspace.tsx).
  const { data: loaiViPhamData } = useQuery({
    queryKey: ["settings-loai-vi-pham"],
    queryFn: () => api.get<{ rows: LoaiViPhamRow[] }>("/settings/loai-vi-pham"),
    enabled: caseId !== null && (canChotCap2ViPham || canTaoViPhamThuCong),
  });
  const ketQuaCap1OptionsForQc = useMemo(
    () =>
      (loaiViPhamData?.rows ?? [])
        .filter((r) => r.bat_tat)
        .sort((a, b) => a.stt - b.stt)
        .map((r) => ({ value: r.ten_loi, label: dl(r.ten_loi) })),
    [loaiViPhamData],
  );
  // ten_loi -> bat_buoc_ghi_chu, dung cho form tao vi_pham thu cong ben duoi - cung pattern voi
  // SurveyCallWorkspace.tsx (tranh so sanh chuoi cung "=== 'Loi khac'").
  const batBuocGhiChuByTenLoi = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const r of loaiViPhamData?.rows ?? []) m.set(r.ten_loi, !!r.bat_buoc_ghi_chu);
    return m;
  }, [loaiViPhamData]);
  // Gia tri QC dang sua tam thoi TRUOC khi bam Chot/Bo, key = vi_pham.id - rieng cho tung ca (reset
  // khi doi caseId) vi day la form dang nhap dang do, khong phai du lieu da luu.
  const [qcKetQuaCap1Override, setQcKetQuaCap1Override] = useState<Record<string, string>>({});
  // Modal "Tao vi pham thu cong" (tab Vi pham cua CaseDetail) - state form rieng, reset khi dong modal.
  const [manualViPhamOpen, setManualViPhamOpen] = useState(false);
  const [manualViPhamForm, setManualViPhamForm] = useState({ ket_qua_cap_1: "", ghi_chu: "", ngay_ghi_nhan: "" });
  const { data: phanLoaiOptions } = useQuery({
    queryKey: ["settings-phan-loai-tranh-chap"],
    queryFn: () => api.get<{ rows: PhanLoaiTranhChapRow[] }>("/settings/phan-loai-tranh-chap"),
    enabled: caseId !== null,
  });
  const { data: ketQuaOptions } = useQuery({
    queryKey: ["settings-ket-qua-xu-ly-tranh-chap"],
    queryFn: () => api.get<{ rows: KetQuaXuLyTranhChapRow[] }>("/settings/ket-qua-xu-ly-tranh-chap"),
    enabled: caseId !== null,
  });
  const { data: lyDoTonOptions } = useQuery({
    queryKey: ["settings-ly-do-ton-tranh-chap"],
    queryFn: () => api.get<{ rows: LyDoTonTranhChapRow[] }>("/settings/ly-do-ton-tranh-chap"),
    enabled: caseId !== null,
  });
  // "case_id" - nhanh rieng cua GET /tranh-chap/tien-trinh (xem tranhChap.ts) tra ve TOAN BO lich su
  // tien trinh (ke ca da dong) CUA CA NAY trong 1 LAN goi duy nhat, gom san logs+logCon cho tung
  // tien trinh - CHOT 2026-08-20 (rao soat lag): thay the hoan toan cach cu (moi TienTrinhPanel tu
  // goi rieng GET /tien-trinh/:id, N+1 khi ca co nhieu tien trinh).
  const { data: tienTrinhCaseData } = useQuery({
    queryKey: ["tranh-chap-tien-trinh-case", caseId],
    queryFn: () => api.get<{ rows: TienTrinhDetail[] }>(`/tranh-chap/tien-trinh${buildQuery({ case_id: caseId! })}`),
    enabled: caseId !== null,
  });
  const [tiepNhanTranhChapOpen, setTiepNhanTranhChapOpen] = useState(false);

  const tiepNhanTranhChap = useMutation({
    mutationFn: (body: {
      phan_loai_tranh_chap: string;
      muc_do: string;
      trang_thai_xu_ly: string;
      ghi_chu?: string;
      thoi_gian_du_kien_xong?: string;
      ket_qua_xu_ly?: string;
      hai_long_sau_tranh_chap?: string;
      ly_do_ton_tranh_chap?: string;
    }) => api.post(`/tranh-chap/${caseId}/tiep-nhan`, body),
    onSuccess: () => {
      addToast(tr("Đã tiếp nhận xử lý tranh chấp"));
      setTiepNhanTranhChapOpen(false);
      qc.invalidateQueries({ queryKey: ["tranh-chap-tien-trinh-case", caseId] });
      qc.invalidateQueries({ queryKey: ["tranh-chap-cho-xu-ly"] });
      qc.invalidateQueries({ queryKey: ["tranh-chap-tien-trinh"] });
      qc.invalidateQueries({ queryKey: ["tranh-chap-tien-trinh-stats"] });
      qc.invalidateQueries({ queryKey: ["notifications-count"] });
      // Tao tien trinh truc tiep tu ca "cho xac nhan AI" duoc tinh la da xac nhan luon (xem CHOT
      // 2026-08-22 o backend POST /:caseId/tiep-nhan) - lam mat 1 ca khoi hang doi, can lam moi badge.
      qc.invalidateQueries({ queryKey: ["tranh-chap-cho-xac-nhan-ai"] });
      qc.invalidateQueries({ queryKey: ["tranh-chap-cho-xac-nhan-ai-count"] });
    },
    onError: (err) => addToast(describeTranhChapError(err, tr("Không thể tiếp nhận, thử lại sau."))),
  });

  // "Xac nhan AI" nhanh ngay trong the "Tranh chap" cua ca chi tiet (CHOT 2026-08-22) - cung 1 API
  // POST /:caseId/xac-nhan-ai voi tab "Cho xac nhan AI" cua TranhChapModule, chi khac cho hien nut.
  const xacNhanAiCaseDetail = useMutation({
    mutationFn: (ketQua: "dung" | "khong_phai") => api.post(`/tranh-chap/${caseId}/xac-nhan-ai`, { ket_qua: ketQua }),
    onSuccess: async (_data, ketQua) => {
      addToast(ketQua === "dung" ? tr("Đã xác nhận: Đúng là tranh chấp.") : tr("Đã xác nhận: Không phải tranh chấp."));
      const fresh = await fetchCaseDetail(caseId!);
      const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
      qc.setQueryData(["case", caseId], newEntry);
      qc.invalidateQueries({ queryKey: ["tranh-chap-cho-xac-nhan-ai"] });
      qc.invalidateQueries({ queryKey: ["tranh-chap-cho-xac-nhan-ai-count"] });
      qc.invalidateQueries({ queryKey: ["tranh-chap-cho-xu-ly"] });
    },
    onError: (err) => addToast(describeTranhChapError(err, tr("Không thể xác nhận, thử lại sau."))),
  });

  const [giaiTrinhModalOpen, setGiaiTrinhModalOpen] = useState(false);
  // Giai trinh vi pham (migration 0108) - Giam sat nhap tay THAY cho KTV. Luu vi_pham.id dang giai
  // trinh (null = dong modal) - khac giaiTrinhModalOpen (giai trinh ton/SLA cua ca, khong lien quan).
  const [viPhamGiaiTrinhTarget, setViPhamGiaiTrinhTarget] = useState<string | null>(null);
  const [viPhamGiaiTrinhForm, setViPhamGiaiTrinhForm] = useState({ ngay_giai_trinh: "", noi_dung_giai_trinh: "", ghi_chu: "" });
  const [viPhamGiaiTrinhPhotos, setViPhamGiaiTrinhPhotos] = useState<string[]>([]);
  const [viPhamGiaiTrinhUploading, setViPhamGiaiTrinhUploading] = useState(false);
  const [caLapModalOpen, setCaLapModalOpen] = useState(false);
  // "Danh gia lap" tu 1 dong BAT KY trong Chuoi lich su theo serial (CHOT 2026-08-05, khac
  // caLapModalOpen chi mo duoc cho DUNG ca dang hien) - luu case_id cua dong duoc bam, null = dong.
  const [evalRowCaseId, setEvalRowCaseId] = useState<string | null>(null);
  const [blacklistConfirmOpen, setBlacklistConfirmOpen] = useState(false);
  // CHOT 2026-08-12: modal "Xem day du" cho 1 dong Mua hang/Bao hanh (the rut gon o tab tuong ung
  // khong hien HET moi cot cua Google Sheet - vd idXuat/maSuCoLienQuan/nguonTao/tinhTrangBaoHanh/
  // maYeuCau/maYeuCauNhapTay) - luu ca nhan "labels" de Modal dung chung 1 renderer cho ca 2 dataset.
  // "raw" = TOAN BO cot goc tren sheet (xem SheetRow._raw trong lib/purchaseWarrantySync.ts), khong
  // chi tap con field da alias hoa cho the rut gon - modal "Xem day du" hien dung MOI thu da tai ve.
  const [detailModalRow, setDetailModalRow] = useState<{ title: string; raw: Record<string, string> } | null>(null);
  // Tien trinh chung: nhom moc lien tiep cung loai dang mo rong (key = key moc moi nhat cua nhom).
  const [huyCaConfirmOpen, setHuyCaConfirmOpen] = useState(false);
  const [huyCaLyDo, setHuyCaLyDo] = useState("");
  // Popup "Cac ca trung serial" (bam vao gia tri Serial o luoi thong tin khach hang) - tai su dung
  // NGUYEN caLap.lichSu da fetch san cung ca chi tiet (khong goi them API), nguyen ly giong "Chuoi
  // lich su theo serial" o tab Ca lap nhung mo duoc tu BAT KY dau co hien Serial (ke ca cot doi
  // chieu) va KHONG gioi han theo nguong 45 ngay - lichSu von da la TOAN BO ca cung seri_san_pham.
  const [serialHistorySource, setSerialHistorySource] = useState<null | "root" | "compare">(null);

  const activeLyDo = (lyDoData?.rows ?? []).filter((l) => l.bat_tat);
  // v1.786: danh muc ly do ton theo quoc gia cua ca (migration 0199 - PH co bo ly do rieng). activeLyDo (moi nuoc) van dung cho the canh bao.
  const lyDoChonDuoc = activeLyDo.filter((l) => lyDoApDungChoNuoc(l, data?.case?.quoc_gia));
  const activeLinhKien = (linhKienData?.rows ?? []).filter((l) => l.bat_tat);

  const [form, setForm] = useState({ ly_do_cham: "", noi_dung: "", linh_kien_thieu: "", ngay_du_kien: "", ngay_yeu_cau_co_hang: "", ma_xuat_hang: "" });
  const [napGasForm, setNapGasForm] = useState({ danh_gia_nap_gas: "", phi_dich_vu: "" });
  const lyDoChon = lyDoChonDuoc.find((l) => l.ten_ly_do === form.ly_do_cham) ?? lyDoChonDuoc[0];
  const giaiTrinhList = data?.giaiTrinh ?? [];
  const chuyenCapLogList = data?.chuyenCapLog ?? [];
  // Email nguoi_giai_trinh duy nhat cua ca (da tai san cung data ca, khong fetch them) - nguon phu
  // cho deriveGiamSatSuggestion() trong tab "Tranh chap, khieu nai" (xem TienTrinhPanel).
  const giaiTrinhNguoiGiaiTrinhEmails = useMemo(
    () => Array.from(new Set(giaiTrinhList.map((l) => l.nguoi_giai_trinh).filter((email): email is string => !!email))),
    [giaiTrinhList],
  );
  const bienBanHopList = data?.bienBanHop ?? [];
  const donBaoHanhOdooList = useMemo(() => data?.donBaoHanhOdoo ?? [], [data]);
  const linhKienLoiList = useMemo(() => parseLinhKienLoi(data?.case.linh_kien_loi), [data]);
  const lichHenList = useMemo(() => parseLichHen(data?.case.lich_hen), [data]);
  const yeuCauHuyList = useMemo(() => parseCancelRequest(data?.case.yeu_cau_huy), [data]);
  const [bienBanHopNoiDung, setBienBanHopNoiDung] = useState("");
  // CHOT 2026-08-16: an cac tab "rong" (count === 0) de giam roi mat thanh tab - chu he thong phan
  // hoi so tab qua nhieu kho quet nhanh. Khong luu qua localStorage (moi ca 1 trang thai rieng la hop
  // ly - tab rong o ca nay co the co du lieu o ca khac).
  const [showAllTabs, setShowAllTabs] = useState(false);

  // Reset cac form nhap dang do (KHONG con reset tab/viewMode o day nua - 2 thu do gio do App.tsx
  // dieu khien theo tung tang cua case stack, xem comment o App.tsx) moi khi caseId doi - tranh du
  // lieu go do o ca A "ri" sang ca B khi dieu huong qua chuoi ca lap ma chua luu.
  useEffect(() => {
    setNapGasForm({ danh_gia_nap_gas: "", phi_dich_vu: "" });
    setCaLapModalOpen(false);
    setEvalRowCaseId(null);
    setBlacklistConfirmOpen(false);
    setCompareId(null);
    setXuLyTab("co-ban");
    setSerialHistorySource(null);
    setQcKetQuaCap1Override({});
  }, [caseId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mo modal giai trinh, tu dong dien lai theo lan giai trinh gan nhat de giam go lai noi dung
  // giong het lan truoc - rieng 2 truong ngay (du kien hoan thanh / yeu cau co hang) de trong,
  // vi ngay cu da qua han nen khong nen fill lai mac dinh.
  function openGiaiTrinhModal() {
    const last = giaiTrinhList[0];
    const lyDoValid = last && lyDoChonDuoc.some((l) => l.ten_ly_do === last.ly_do_cham) ? last.ly_do_cham : "";
    setForm({
      ly_do_cham: lyDoValid,
      noi_dung: last?.noi_dung ?? "",
      linh_kien_thieu: last?.linh_kien_thieu ?? "",
      ngay_du_kien: "",
      ngay_yeu_cau_co_hang: "",
      // 2026-11-28: o nay gio la ma DDH- CHON tu danh sach don cua ca -> chi giu lai ma DDH- cua lan truoc (neu co).
      ma_xuat_hang: (last?.ma_xuat_hang_lien_quan ?? "").toUpperCase().match(/\b(?:DDH|DH)-\d{3,}/)?.[0] ?? "",
    });
    setGiaiTrinhModalOpen(true);
  }

  const submit = useMutation({
    mutationFn: () =>
      api.post(`/cases/${caseId}/giai-trinh`, {
        ly_do_cham: lyDoChon?.ten_ly_do,
        noi_dung: form.noi_dung || undefined,
        linh_kien_thieu: lyDoChon?.thuoc_thieu_linh_kien ? form.linh_kien_thieu || undefined : undefined,
        ngay_du_kien_hoan_thanh: form.ngay_du_kien || undefined,
        ngay_yeu_cau_co_hang: lyDoChon?.thuoc_thieu_linh_kien ? form.ngay_yeu_cau_co_hang || undefined : undefined,
        ma_xuat_hang_lien_quan: lyDoChon?.thuoc_thieu_linh_kien ? form.ma_xuat_hang || undefined : undefined,
      }),
    onSuccess: async () => {
      addToast(tr("Đã ghi nhận giải trình cho ca {0}", caseId));
      // v1.743: Giam sat vua giai trinh xong ca cuoi ("Tong can giai trinh" ve 0) -> popup chuc mung (lib/hieuUngChucMung.ts).
      if (currentUser?.vai_tro === "Giam sat") void kiemTraChucMungGiaiTrinh(currentUser.email);
      setForm({ ly_do_cham: "", noi_dung: "", linh_kien_thieu: "", ngay_du_kien: "", ngay_yeu_cau_co_hang: "", ma_xuat_hang: "" });
      setGiaiTrinhModalOpen(false);
      // CHOT 2026-08-11 (mo rong 2026-08-12: giai trinh nay gio ap dung duoc cho MOI ca da dong, ke ca
      // da dong tu lau, khong con gioi han "trong vong 1 ngay" - xem POST /cases/:id/giai-trinh o
      // backend): fetchCaseDetailCached() doc IndexedDB (closedDataCache) TRUOC ca goi API (vi
      // c.thoi_gian_hoan_thanh da co san), nen chi invalidateQueries suong se khien queryFn tra ve
      // DUNG cache cu, khong bao gio thay log vua ghi (phai bam nut "Dong bo lai" thu cong moi thay) -
      // dung y het pattern refreshCaLapQueries/refreshAfterHuyCa/refreshNapGasQueries: fetch that + ghi
      // de closedDataCache truoc khi set lai query data - tu dong hien log moi, khong can nguoi dung
      // tu bam "Dong bo lai".
      const fresh = await fetchCaseDetail(caseId!);
      const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
      qc.setQueryData(["case", caseId], newEntry);
      // CHOT 2026-07-30: fix bug "giai trinh xong khong tu cap nhat Danh sach chi tiet cua Quan ly
      // ton, phai load lai trang" - key cu "backlog" KHONG khop voi bat ky query nao thuc su dang
      // dung trong BacklogModule.tsx (da tach thanh "backlog-list"/"backlog-stats"/
      // "backlog-by-khu-vuc" tu truoc, invalidateQueries so khop CHINH XAC tung phan tu key, khong
      // phai so khop tien to chuoi - "backlog" != "backlog-list" nen khong bao gio khop) - liet ke
      // dung ca 3 key.
      qc.invalidateQueries({ queryKey: ["backlog-list"] });
      qc.invalidateQueries({ queryKey: ["backlog-stats"] });
      qc.invalidateQueries({ queryKey: ["backlog-by-khu-vuc"] });
      qc.invalidateQueries({ queryKey: ["backlog-counts"] });
      qc.invalidateQueries({ queryKey: ["missing-parts"] });
      qc.invalidateQueries({ queryKey: ["missing-parts-by-khu-vuc"] });
    },
    onError: (err) => addToast(err instanceof ApiError && err.detail ? err.detail : tr("Không thể ghi nhận giải trình, thử lại sau.")),
  });

  // Giai trinh vi pham (migration 0108) - Giam sat nhap tay THAY cho KTV khi KTV khong tu giai trinh
  // qua he ngoai "vipham.dichvu3t.workers.dev". Dung LAI dung pattern "fetch that + ghi de
  // closedDataCache" nhu submit() o tren de hien ngay khong can "Dong bo lai".
  const submitViPhamGiaiTrinh = useMutation({
    mutationFn: (viPhamId: string) =>
      api.post(`/vi-pham/${viPhamId}/giai-trinh`, {
        ngay_giai_trinh: viPhamGiaiTrinhForm.ngay_giai_trinh,
        noi_dung_giai_trinh: viPhamGiaiTrinhForm.noi_dung_giai_trinh || undefined,
        ghi_chu: viPhamGiaiTrinhForm.ghi_chu || undefined,
        anh_urls: viPhamGiaiTrinhPhotos,
      }),
    onSuccess: async () => {
      addToast(tr("Đã lưu giải trình vi phạm"));
      setViPhamGiaiTrinhTarget(null);
      setViPhamGiaiTrinhForm({ ngay_giai_trinh: "", noi_dung_giai_trinh: "", ghi_chu: "" });
      setViPhamGiaiTrinhPhotos([]);
      const fresh = await fetchCaseDetail(caseId!);
      const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
      qc.setQueryData(["case", caseId], newEntry);
    },
    onError: () => addToast(tr("Không thể lưu giải trình, thử lại sau.")),
  });

  // Chot/bo vi pham cap 2 (QC) - dung LAI pattern "fetch that + ghi de closedDataCache" nhu tren, cong
  // them invalidate ["survey"]/["survey-counts"] vi ket qua nay cung hien trong SurveyModule.tsx (tab
  // "Cho QC"/"Đã xử lý") - khong invalidate thi module do se hien du lieu cu cho toi khi tu lam moi.
  const qcChotCap2 = useMutation({
    mutationFn: ({ id, chot, ket_qua_cap_1 }: { id: string; chot: boolean; ket_qua_cap_1?: string }) =>
      api.patch(`/vi-pham/${id}/cap2`, { chot, ket_qua_cap_1 }),
    onSuccess: async (_d, vars) => {
      addToast(vars.chot ? tr("QC đã chốt vi phạm cấp 2") : tr("QC đã bỏ vi phạm cấp 2"));
      setQcKetQuaCap1Override((prev) => {
        const next = { ...prev };
        delete next[vars.id];
        return next;
      });
      const fresh = await fetchCaseDetail(caseId!);
      const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
      qc.setQueryData(["case", caseId], newEntry);
      qc.invalidateQueries({ queryKey: ["survey"] });
      qc.invalidateQueries({ queryKey: ["survey-counts"] });
    },
    onError: () => addToast(tr("Không thể ghi nhận quyết định QC, thử lại sau.")),
  });

  // Tao vi_pham thu cong (migration 0113) - dung LAI pattern "fetch that + ghi de closedDataCache" nhu
  // qcChotCap2 o tren, cong them invalidate ["survey"]/["survey-counts"] vi dong moi nay cung roi vao
  // hang doi "Cho QC" cua SurveyModule.tsx.
  const createViPhamThuCong = useMutation({
    mutationFn: () =>
      api.post(`/vi-pham/case/${caseId}`, {
        ket_qua_cap_1: manualViPhamForm.ket_qua_cap_1,
        ghi_chu: manualViPhamForm.ghi_chu || undefined,
        ngay_ghi_nhan: manualViPhamForm.ngay_ghi_nhan || undefined,
      }),
    onSuccess: async () => {
      addToast(tr("Đã ghi nhận vi phạm, chờ QC xác nhận"));
      setManualViPhamOpen(false);
      setManualViPhamForm({ ket_qua_cap_1: "", ghi_chu: "", ngay_ghi_nhan: "" });
      const fresh = await fetchCaseDetail(caseId!);
      const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
      qc.setQueryData(["case", caseId], newEntry);
      qc.invalidateQueries({ queryKey: ["survey"] });
      qc.invalidateQueries({ queryKey: ["survey-counts"] });
    },
    onError: (err) => {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === "GHI_CHU_BAT_BUOC") addToast(tr("Loại lỗi này bắt buộc phải nhập Ghi chú."));
      else if (code === "DUPLICATE") addToast(tr("Vi phạm này đã tồn tại cho ca này."));
      else if (code === "INVALID_KET_QUA_CAP_1") addToast(tr("Loại lỗi không hợp lệ, thử lại."));
      else addToast(tr("Không thể ghi nhận vi phạm, thử lại sau."));
    },
  });

  async function handleViPhamGiaiTrinhPhoto(viPhamId: string, file: File) {
    setViPhamGiaiTrinhUploading(true);
    try {
      const bytes = await file.arrayBuffer();
      const res = await api.postBinary<{ ok: true; url: string }>(`/vi-pham/${viPhamId}/giai-trinh/anh`, bytes, file.type || "image/jpeg");
      setViPhamGiaiTrinhPhotos((prev) => (prev.length < 5 ? [...prev, res.url] : prev));
    } catch {
      addToast(tr("Không thể tải ảnh lên, thử lại sau."));
    } finally {
      setViPhamGiaiTrinhUploading(false);
    }
  }

  function openViPhamGiaiTrinhModal(viPhamId: string) {
    setViPhamGiaiTrinhForm({ ngay_giai_trinh: new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10), noi_dung_giai_trinh: "", ghi_chu: "" });
    setViPhamGiaiTrinhPhotos([]);
    setViPhamGiaiTrinhTarget(viPhamId);
  }

  // "Bien ban hop" (migration 0080) - append-only, dung LAI dung pattern "fetch that + ghi de
  // closedDataCache truoc khi setQueryData" nhu submit() o tren (giai trinh cung co the ap dung cho
  // ca DA DONG lau, doc chu thich chi tiet o do), de dong moi hien ngay khong can bam "Dong bo lai".
  const bienBanHopSubmit = useMutation({
    mutationFn: () => api.post(`/cases/${caseId}/bien-ban-hop`, { noi_dung: bienBanHopNoiDung.trim() }),
    onSuccess: async () => {
      addToast(tr("Đã lưu biên bản họp"));
      setBienBanHopNoiDung("");
      const fresh = await fetchCaseDetail(caseId!);
      const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
      qc.setQueryData(["case", caseId], newEntry);
    },
    onError: () => addToast(tr("Không thể lưu biên bản họp, thử lại sau.")),
  });

  const c = data?.case;
  const caLap = data?.caLap;

  // Danh sach + tieu de cho popup "Cac ca trung serial" (xem state serialHistorySource o tren) -
  // nguon la caLap.lichSu cua BEN dang mo popup (goc hay doi chieu), khong fetch them API nao.
  const serialHistoryRows = serialHistorySource === "root" ? caLap?.lichSu ?? [] : serialHistorySource === "compare" ? compareData?.caLap.lichSu ?? [] : [];
  const serialHistorySeri = serialHistorySource === "root" ? c?.seri_san_pham : serialHistorySource === "compare" ? compareC?.seri_san_pham : null;
  const serialHistoryActiveId = serialHistorySource === "root" ? caseId : serialHistorySource === "compare" ? compareId : null;

  // Doi chieu PO dat hang / QC thuc te - du lieu Google Sheet da dong bo NGAM ve cache trinh duyet (hooks/usePurchaseWarrantyData.ts,
  // kich hoat tu App.tsx), KHONG qua server. 3 nguon AppSheet cu (mua hang / bao hanh / xu ly thieu hang) DA BO khoi chi tiet ca
  // (chu he thong 2026-11-12) - thay bang he Dat mua LK (linh-kien-app) + Gui bao hanh (suachua) + don Odoo; du lieu sheet do
  // van dung o Quan ly ton (SL don mua) + Ho so linh kien.
  const { qcThucTe, poDatHang, isSyncing: purchaseSyncing, isRefreshing: purchaseRefreshing, lastSyncedAt: purchaseSyncedAt, refreshAll: refreshPurchaseData } =
    usePurchaseWarrantyData();
  const compareLoiList = useMemo(() => parseLinhKienLoi(compareC?.linh_kien_loi), [compareC]);
  const compareLichHenList = useMemo(() => parseLichHen(compareC?.lich_hen), [compareC]);
  const compareYeuCauHuyList = useMemo(() => parseCancelRequest(compareC?.yeu_cau_huy), [compareC]);
  const compareOrders = useMemo(() => compareData?.donBaoHanhOdoo ?? [], [compareData]);
  const qcThucTeMatched = useMemo(() => (c ? matchQcThucTe(c.id, qcThucTe) : []), [c, qcThucTe]);
  // Sap moi tao len tren - xem parseSheetDateTime() ve ly do khong dung localeCompare truc tiep tren
  // chuoi DD/MM/YYYY cua cot "Ngay tao".
  const poDatHangMatched = useMemo(
    () => (c ? [...matchPoDatHang(c.id, giaiTrinhList, poDatHang)].sort((a, b) => parseSheetDateTime(b.ngayTao) - parseSheetDateTime(a.ngayTao)) : []),
    [c, giaiTrinhList, poDatHang],
  );
  // Log he "Dat mua linh kien" (linh-kien-app) cua ca nay - keo qua backend theo yeu cau, KHONG luu D1
  // (CHOT 2026-09-30, xem lib/linhKienTimeline.ts). Chay SONG SONG voi nguon AppSheet o tren.
  const { data: lkTimeline, isLoading: lkLoading } = useLinhKienTimeline(c?.id);
  // Luong mail doi tra (he theodoidoimay) - chi lay so thu de hien tren tab; noi dung do LuongMailPanel
  // tu tai (cung queryKey -> React Query dung chung 1 lan goi).
  const { data: mailTimeline } = useMailTimeline(c?.id);
  // Luong "Gui bao hanh linh kien" (he suachua, 2026-11-06) - keo theo yeu cau, khong luu D1 (lib/suaChuaTimeline.ts).
  const { data: scTimeline, isLoading: scLoading } = useSuaChuaTimeline(c?.id);
  const scDonList = useMemo(() => (scTimeline?.ok ? scTimeline.don : []), [scTimeline]);
  const lkOrders = useMemo(() => lkTimeline?.orders ?? [], [lkTimeline]);
  // O goi y ma don giai trinh thieu LK (v1.681): them don chua xong cung ma LK cua chinh KTV xu ly ca - chi tai khi form dang mo + da chon LK.
  const { data: donGoiY, isLoading: goiYLoading } = useDonLkGoiY(
    c?.id,
    giaiTrinhModalOpen && lyDoChon?.thuoc_thieu_linh_kien === 1 ? form.linh_kien_thieu : "",
  );
  // Ma dat hang CUA CA (2026-11-20) -> nguon: don LK cua ca (app linh kien), "Mã xuất hàng liên quan" trong giai trinh, ID Lada.
  // Tab PO dua PO co "ID đặt hàng" trung 1 ma nay len dau (lyDoPoLienQuan).
  const maDatHangCuaCa = useMemo(() => {
    const m = new Map<string, string>();
    const them = (v: string | null | undefined, nguon: string) => {
      for (const tok of (v ?? "").split(/[^A-Za-z0-9-]+/)) {
        const k = tok.trim().toUpperCase();
        if (k.length >= 4 && /\d/.test(k) && !m.has(k)) m.set(k, nguon);
      }
    };
    for (const o of lkOrders) them(o.order_id, tr("đơn LK của ca"));
    for (const g of data?.giaiTrinh ?? []) them(g.ma_xuat_hang_lien_quan, tr("mã xuất hàng trong giải trình"));
    for (const l of data?.lada ?? []) them(l.order_id, tr("ID Lada của ca"));
    return m;
  }, [lkOrders, data]);
  // Tab PO = PO theo ID CRM / ma LK thieu (matchPoDatHang) + PO co "ID đặt hàng" trung ma dat hang cua ca (ke ca khac ma LK, vd ma thay the).
  const poTabPo = useMemo(() => {
    if (!c) return [];
    const da = new Set(poDatHangMatched);
    const them = poDatHang.filter((r) => !da.has(r) && lyDoPoLienQuan(r, c.id, maDatHangCuaCa).length > 0);
    return them.length ? [...poDatHangMatched, ...them] : poDatHangMatched;
  }, [c, poDatHangMatched, poDatHang, maDatHangCuaCa]);
  const lkThieuTickets = useMemo(() => lkOrders.flatMap((o) => (o.thieu_lk ?? []).map((t) => ({ order: o, ticket: t }))), [lkOrders]);
  // So "yeu cau thieu LK" tu he Dat mua LK - uu tien block thieu_lk (API moi); linh-kien-app ban cu chua
  // co block nay thi dem so don co it nhat 1 su kien nguon thieu_lk.
  const lkThieuCount = lkThieuTickets.length > 0 ? lkThieuTickets.length : lkOrders.filter((o) => o.timeline.some((e) => e.source === "thieu_lk")).length;
  // Luong 8 buoc (giao dien v2 + tab Tien trinh chung) - chi doc du lieu da tai o tren (lib/buocQuyTrinh.ts).
  // Ngay khong lam viec cho SLA tung buoc = "Ngày loại trừ giải trình" (Cai dat) ap cho khu vuc / nuoc cua ca. Bang nho, tai 1 lan / gio.
  const { data: ngayLoaiTruData } = useQuery({
    queryKey: ["settings-giai-trinh-exclude-ngay"],
    queryFn: () => api.get<{ rows: GiaiTrinhExcludeNgayRow[] }>("/settings/giai-trinh-exclude-ngay"),
    staleTime: 60 * 60 * 1000,
  });
  const ngayNghiCa = useMemo(() => {
    const nuoc = c?.quoc_gia || "VN";
    const set = new Set<string>();
    for (const r of ngayLoaiTruData?.rows ?? []) {
      const toanBo = r.khu_vuc === "__ALL__" ? nuoc === "VN" : r.khu_vuc === `__ALL__:${nuoc}`;
      if (toanBo || (c?.khu_vuc && r.khu_vuc === c.khu_vuc)) set.add(String(r.ngay).slice(0, 10));
    }
    return set;
  }, [ngayLoaiTruData, c]);
  // Buoc 4 (2026-12-16): PO huy / SL 0 / du hang khong tinh la "Chờ Mua hàng" - dem PO con mo + ngay ve muon nhat cua PO du.
  const poTomTat = useMemo(() => {
    let soPoMo = 0;
    let poDuLuc: string | null = null;
    for (const r of poTabPo) {
      const t = tinhTrangPo(r);
      if (t.huy) continue;
      if (!t.du) { soPoMo++; continue; }
      const ve = sheetNgayVeDb(r.ngayVeThucTe) ?? "";
      if (poDuLuc === null || ve > poDuLuc) poDuLuc = ve;
    }
    return { soPoMo, poDuLuc };
  }, [poTabPo]);
  const ketQuaBuoc = useMemo(
    () =>
      tinhBuocQuyTrinh({
        ca: c,
        lichHen: lichHenList,
        lkOrders,
        soPo: poTabPo.length,
        soPoMo: poTomTat.soPoMo,
        poDuLuc: poTomTat.poDuLuc,
        scDon: scDonList,
        daTaiLk: !!lkTimeline?.ok,
        daTaiSc: !!scTimeline?.ok,
        ngayNghi: ngayNghiCa,
      }),
    [c, lichHenList, lkOrders, poTabPo, poTomTat, scDonList, lkTimeline, scTimeline, ngayNghiCa],
  );

  const viPhamList = data?.viPham ?? [];
  const viPhamGiaiTrinhList = data?.viPhamGiaiTrinh ?? [];
  const viPhamPushLogList = data?.viPhamPushLog ?? [];
  const daDayViPham = (viPhamId: string) => viPhamPushLogList.some((p) => p.vi_pham_id === viPhamId && p.ok);
  const ketQuaGoiList = data?.ketQuaGoi ?? [];

  const napGasDanhGia = data?.napGasDanhGia ?? null;
  // Chi hien tab/form "Danh gia nap gas" cho ca THUOC DIEN nghi ngo nap gas VA da dong voi dung
  // trang thai "Hoan thanh XLSC" - khop chinh xac NAP_GAS_ELIGIBLE o backend/src/routes/napGas.ts
  // (ca dang ton hoac hoan thanh voi tien do khac se KHONG the chot danh gia o backend, nen an tab
  // di cho gon thay vi hien 1 form luon bao loi khi bam Luu).
  // CHOT 2026-07-30: "nghi_ngo_nap_gas=1" KHONG con la dieu kien bat buoc de danh gia - Giam sat khu
  // vuc duoc chu dong danh gia BAT KY ca nao, chi con dung de hien thi thong tin (khong con chan
  // form). CHOT 2026-08-20: bo LUON dieu kien "da Hoan thanh XLSC" - mo quyen danh gia cho ca CHUA
  // DONG (chi o the "Ca chi tiet" nay, KHONG doi danh sach/bao cao thang "Nap gas" - noi do van chi
  // tinh ca da dong, theo dung xac nhan nguoi dung, xem NAP_GAS_ELIGIBLE trong backend napGas.ts).
  // Van khoa chot sau NAP_GAS_LOCK_DAYS ngay ke tu ngay hoan thanh (napGasLocked, chi ap dung khi ca
  // DA co thoi_gian_hoan_thanh) - khop dung backend PATCH /nap-gas/:id/danh-gia.
  const NAP_GAS_LOCK_DAYS = 45;
  const napGasEligible = !!(c && c.nghi_ngo_nap_gas === 1 && c.tien_do_hoan_thanh === "Hoàn thành XLSC");
  const napGasLocked = !!(c?.thoi_gian_hoan_thanh && (Date.now() - new Date(c.thoi_gian_hoan_thanh).getTime()) / 86400000 > NAP_GAS_LOCK_DAYS);
  const effectiveNapGasDanhGia = napGasForm.danh_gia_nap_gas || napGasDanhGia?.danh_gia_nap_gas || "";
  const effectiveNapGasPhiDichVu = napGasForm.phi_dich_vu || napGasDanhGia?.phi_dich_vu || "";

  // "Tranh chap, khieu nai" - CHOT 2026-08-05: bo dieu kien "ca phai da dong (Hoan thanh XLSC/Khong
  // hoan thanh XLSC)" - truoc day tranh chap "khong co khai niem dang ton", gio KSNB/Giam sat khu vuc
  // duoc chu dong tao yeu cau xu ly tranh chap/khieu nai cho CA CA DANG TON (chua hoan thanh), khong
  // chi ca da dong nua (khop dung backend POST /:caseId/tiep-nhan). "Nghi ngo tranh chap" (co CRM
  // import tu dong gan) van KHONG phai dieu kien bat buoc de tao tien trinh moi (tu CHOT 2026-07-30),
  // "tranhChapEligible" chi con dung de hien thi thong tin.
  const tranhChapEligible = !!(c && c.nghi_ngo_tranh_chap === 1 && (c.tien_do_hoan_thanh === "Hoàn thành XLSC" || c.tien_do_hoan_thanh === "Không hoàn thành XLSC"));
  const tienTrinhListForCase = tienTrinhCaseData?.rows ?? [];
  // Cho phep "Tiep nhan" tien trinh MOI (ke ca lan 2 tro di) khi: CHUA co tien trinh nao, HOAC toan
  // bo tien trinh hien co deu da o trang thai dong - khop dung dieu kien backend POST
  // /:caseId/tiep-nhan (chi 409 TIEN_TRINH_DANG_MO khi tien trinh gan nhat con mo).
  const canTiepNhanTranhChapMoi =
    tienTrinhListForCase.length === 0 ||
    tienTrinhListForCase.every((tt) => {
      const trangThai = tt.logs[0]?.trang_thai_xu_ly;
      return !!trangThai && TRANG_THAI_DONG.includes(trangThai);
    });

  // "Tien trinh chung" - gop CAC MANG DA CO SAN o tren (nguon D1, khong fetch them gi) CONG CAC nguon
  // Google Sheet (mua hang/bao hanh/thieu hang/QC thuc te/PO dat hang - da doi chieu SheetRow) thanh 1
  // chuoi thoi gian duy nhat, sap giam dan (moi nhat len dau). Dung "sortMs" (epoch ms) de sap xep chu
  // KHONG so sanh chuoi truc tiep nua - nguon D1 la "YYYY-MM-DD HH:MM:SS", nguon Sheet la "DD/MM/YYYY
  // H:MM:SS" (xem parseSheetDateTime, lib/purchaseWarrantyMatch.ts), 2 dinh dang khac nhau. Bo qua
  // caLap.lichSu (chuoi lich su THEO SERIAL, la cac CA KHAC chia se serial - khong phai log cua CHINH
  // ca dang xem). 5 nguon Google Sheet CHOT 2026-08-22 sau khi doi chieu TRUC TIEP header that cua tung
  // sheet qua curl (xem bang doi chieu day du trong SRS_tong_hop.md muc "Tien trinh chung - nguon du
  // lieu ngoai") - luong nay se duoc thay bang API that khi cac he thong lien quan tich hop truc tiep,
  // luc do CHI can doi lai noi tao 5 nhom moc ben duoi (khong doi kien truc merge/sort/UI).
  const tienTrinhChungEvents = useMemo<LichSuChungEvent[]>(() => {
    const events: LichSuChungEvent[] = [];
    type Them = Partial<Pick<LichSuChungEvent, "cum" | "cumNhan" | "cumTieuDe" | "buoc" | "noiDung" | "phu" | "chip" | "luong" | "buocQt">>;

    const pushDb = (opts: { key: string; rawTs: string | null | undefined; tone: AnyBadgeTone; typeLabel: string; actor: string | null; summary: string; jumpTab: string | null; nguon: NguonTtc } & Them) => {
      if (!opts.rawTs) return null;
      const { rawTs, ...rest } = opts;
      const ev: LichSuChungEvent = { ...rest, sortMs: parseFlexibleDbDate(rawTs).getTime(), displayTime: fmtDateTime(rawTs) };
      events.push(ev);
      return ev;
    };
    // Nguon Google Sheet KHONG co truong "nguoi thuc hien" nhat quan -> actor null.
    const pushSheet = (opts: { key: string; rawTs: string | undefined; tone: AnyBadgeTone; typeLabel: string; summary: string; jumpTab: string; buocQt?: number }) => {
      const ms = parseSheetDateTime(opts.rawTs);
      if (!ms) return;
      events.push({ key: opts.key, sortMs: ms, displayTime: opts.rawTs ?? "", tone: opts.tone, typeLabel: opts.typeLabel, actor: null, summary: opts.summary, jumpTab: opts.jumpTab, nguon: "khac", buocQt: opts.buocQt });
    };

    // --- Ca: mo / dong (moc Odoo check-in, qua SLA giu rieng).
    const cumCa: Them = { cum: "ca", cumNhan: tr("Ca") };
    if (c?.thoi_gian_cskh_tiep_nhan) {
      pushDb({ key: "case-open", rawTs: c.thoi_gian_cskh_tiep_nhan, tone: "gray", typeLabel: tr("Ca được mở"), actor: null, summary: tr("Tiếp nhận CSKH"), jumpTab: null, nguon: "ca", ...cumCa, buoc: tr("Ca được mở"), buocQt: 1 });
    }
    for (const e of odooTimelineEvents(c)) {
      pushDb({ key: `odoo-${e.key}`, rawTs: e.rawTs, tone: e.lech ? "coral" : "cyan", typeLabel: e.typeLabel, actor: e.actor, summary: e.summary, jumpTab: "co-ban", nguon: "ca" });
    }
    // Lich hen Odoo (B2 - 2026-11-27, bo sung tu giao dien 8 buoc): moi lan hen = 1 moc tai luc TAO lich, gop 1 cum "Lịch hẹn".
    for (const h of lichHenList) {
      const tt = h.trang_thai === "cancelled" ? tr("Đã hủy") : h.trang_thai === "moved" ? tr("Đã chuyển") : null;
      const ai = h.nguoi_hen_lich === "customer" ? tr("Khách hẹn") : h.nguoi_hen_lich === "technician" ? tr("KTV hẹn") : null;
      const noiDung = [h.thoi_gian_hen ? tr("Hẹn: {0}", fmtDateTime(h.thoi_gian_hen)) : null, ai, tt, h.ghi_chu].filter(Boolean).join(" · ");
      pushDb({
        key: `lich-hen-${h.stt}`,
        rawTs: h.ngay_tao ?? h.thoi_gian_hen,
        tone: h.trang_thai === "cancelled" ? "gray" : "sky",
        typeLabel: tr("Lịch hẹn lần {0}", h.stt),
        actor: null,
        summary: noiDung || "—",
        jumpTab: "lich-hen",
        nguon: "ca",
        cum: "lich-hen",
        cumNhan: tr("Lịch hẹn"),
        buoc: tr("Lịch hẹn lần {0}", h.stt),
        noiDung,
        buocQt: 2,
      });
    }
    if (c?.thoi_gian_hoan_thanh) {
      pushDb({ key: "case-close", rawTs: c.thoi_gian_hoan_thanh, tone: "gray", typeLabel: tr("Ca được đóng"), actor: null, summary: c.tien_do_hoan_thanh ?? tr("Hoàn thành"), jumpTab: null, nguon: "ca", ...cumCa, buoc: tr("Ca được đóng"), buocQt: 6 });
    }

    // --- GT ton: lien tiep cung ly do gop 1 the (giu quy uoc 2026-11-13).
    for (const l of giaiTrinhList) {
      pushDb({
        key: `gt-${l.id}`,
        rawTs: l.ngay_giai_trinh,
        tone: "ocean",
        typeLabel: tr("GT tồn"),
        actor: l.nguoi_giai_trinh,
        summary: l.noi_dung ? `${dl(l.ly_do_cham)}: ${l.noi_dung}` : dl(l.ly_do_cham),
        jumpTab: "giai-trinh",
        nguon: "gt",
        cum: `gt|${l.ly_do_cham}`,
        cumNhan: tr("GT tồn"),
        cumTieuDe: dl(l.ly_do_cham),
        buoc: tr("GT tồn"),
        noiDung: l.noi_dung ?? "",
      });
    }

    for (const b of bienBanHopList) {
      pushDb({ key: `bbh-${b.id}`, rawTs: b.created_at, tone: "sky", typeLabel: tr("Biên bản họp"), actor: b.nguoi_ghi, summary: b.noi_dung, jumpTab: "bien-ban-hop", nguon: "khac" });
    }

    // --- Vi pham / khao sat. Vi pham ghi nhan CUNG nguoi, lech <= 5 phut voi 1 cuoc goi khao sat = cung cuoc goi -> ghep 1 cum.
    const vpGhiNhan: LichSuChungEvent[] = [];
    const ksEvents: LichSuChungEvent[] = [];
    for (const v of viPhamList) {
      const loai = v.loai_loi_chi_tiet || (LOAI_LOI_META[v.loai_loi]?.short ?? v.loai_loi);
      const cumVp: Them = { cum: `vp|${v.id}`, cumNhan: tr("Vi phạm ({0})", loai) };
      const ev = pushDb({
        key: `vp-${v.id}-ghi-nhan`,
        rawTs: v.ngay_ghi_nhan,
        tone: "coral",
        typeLabel: tr("Vi phạm ghi nhận ({0})", loai),
        actor: v.nguoi_ghi_nhan,
        summary: dl(v.ket_qua_cap_1) ?? "Chưa khảo sát",
        jumpTab: "vi-pham",
        nguon: "vp",
        ...cumVp,
      });
      if (ev) vpGhiNhan.push(ev);
      if (v.chot_bo_cap_2 !== null && v.ngay_chot) {
        pushDb({
          key: `vp-${v.id}-chot`,
          rawTs: v.ngay_chot,
          tone: "coral",
          typeLabel: tr("Vi phạm chốt cấp 2"),
          actor: v.nguoi_chot,
          summary: v.chot_bo_cap_2 ? tr("Đã xác nhận vi phạm") : tr("Không vi phạm"),
          jumpTab: "vi-pham",
          nguon: "vp",
          ...cumVp,
        });
      }
    }
    for (const g of viPhamGiaiTrinhList) {
      pushDb({
        key: `vp-gt-${g.id}`,
        rawTs: g.ngay_giai_trinh,
        tone: "coral",
        typeLabel: g.nguon === "ktv_qua_api" ? tr("Vi phạm giải trình (KTV qua API)") : tr("Vi phạm giải trình (Giám sát nhập tay)"),
        // GS nhap thay -> rot ve nguoi_nhap khi thieu nguoi_giai_trinh (khop renderGiaiTrinhRow).
        actor: g.nguoi_giai_trinh || g.nguoi_nhap,
        summary: g.noi_dung_giai_trinh ?? "—",
        jumpTab: "vi-pham",
        nguon: "vp",
      });
    }
    for (const k of ketQuaGoiList) {
      const loaiList = parseLoaiKhaoSat(k.loai_khao_sat);
      const ev = pushDb({
        key: `kqg-${k.id}`,
        rawTs: k.ngay_gio_thuc_hien,
        tone: "teal",
        typeLabel: tr("Khảo sát{0}", loaiList.length ? " (" + loaiList.map((loai) => LOAI_LOI_META[loai]?.short ?? loai).join(", ") + ")" : ""),
        actor: k.nguoi_thuc_hien,
        summary: k.ket_qua_cuoc_goi ?? k.ghi_chu ?? "—",
        jumpTab: "khao-sat",
        nguon: "vp",
      });
      if (ev) ksEvents.push(ev);
    }
    for (const ks of ksEvents) {
      const vps = vpGhiNhan.filter((v) => v.actor && v.actor === ks.actor && Math.abs(v.sortMs - ks.sortMs) <= 5 * 60_000);
      if (!vps.length) continue;
      for (const x of [ks, ...vps]) {
        x.cum = `goi|${ks.key}`;
        x.cumNhan = tr("Cuộc gọi khảo sát");
      }
    }

    // --- Tranh chap: 1 tien trinh = 1 cum; phan hoi (log con) cung cum.
    for (const tt of tienTrinhListForCase) {
      const cum: Them = { cum: `tc|${tt.tienTrinh.id}`, cumNhan: tr("Tranh chấp, KN") };
      for (const log of tt.logs) {
        const nhanTt = TRANG_THAI_LABELS[log.trang_thai_xu_ly] ?? log.trang_thai_xu_ly;
        pushDb({ key: `tc-log-${log.id}`, rawTs: log.ngay_xu_ly, tone: "violet", typeLabel: tr("Tranh chấp: {0}", nhanTt), actor: log.nguoi_xu_ly, summary: log.ghi_chu ?? "—", jumpTab: "tranh-chap", nguon: "tc", ...cum, buoc: nhanTt });
        for (const sub of log.logCon ?? []) {
          pushDb({ key: `tc-logcon-${sub.id}`, rawTs: sub.created_at, tone: "violet", typeLabel: tr("Tranh chấp: phản hồi"), actor: sub.nguoi_ghi, summary: sub.noi_dung, jumpTab: "tranh-chap", nguon: "tc", ...cum, buoc: tr("Phản hồi") });
        }
      }
    }

    if (napGasDanhGia) {
      pushDb({
        key: "nap-gas",
        rawTs: napGasDanhGia.ngay_chot,
        tone: "orange",
        typeLabel: tr("Đánh giá nạp gas"),
        actor: napGasDanhGia.nguoi_chot,
        summary: `${NAP_GAS_DANH_GIA_META[napGasDanhGia.danh_gia_nap_gas]?.label ?? napGasDanhGia.danh_gia_nap_gas} · ${NAP_GAS_PHI_DICH_VU_META[napGasDanhGia.phi_dich_vu]?.label ?? napGasDanhGia.phi_dich_vu}`,
        jumpTab: "nap-gas",
        nguon: "khac",
      });
    }

    const glap = caLap?.giaiTrinhLap;
    const cumLap: Them = { cum: "ca-lap", cumNhan: tr("Đánh giá ca lặp") };
    if (glap?.ngay_giai_trinh) {
      pushDb({
        key: "ca-lap-gs",
        rawTs: glap.ngay_giai_trinh,
        tone: "indigo",
        typeLabel: tr("Đánh giá ca lặp (GS)"),
        actor: glap.nguoi_giai_trinh,
        summary: `${glap.chot_danh_gia_lap ? (CA_LAP_META[glap.chot_danh_gia_lap]?.label ?? glap.chot_danh_gia_lap) : "—"}${glap.dien_giai_lap ? ": " + glap.dien_giai_lap : ""}`,
        jumpTab: "ca-lap",
        nguon: "khac",
        ...cumLap,
      });
    }
    if (glap?.ngay_qc) {
      pushDb({
        key: "ca-lap-qc",
        rawTs: glap.ngay_qc,
        tone: "indigo",
        typeLabel: tr("Đánh giá ca lặp (QC)"),
        actor: glap.nguoi_qc,
        summary: `${glap.qc_chot ? (CA_LAP_META[glap.qc_chot]?.label ?? glap.qc_chot) : "—"}${glap.qc_ghi_chu ? ": " + glap.qc_ghi_chu : ""}`,
        jumpTab: "ca-lap",
        nguon: "khac",
        ...cumLap,
      });
    }

    // --- Bao hanh (Odoo): 1 don = 1 cum.
    for (const o of donBaoHanhOdooList) {
      const lk = o.ten_linh_kien || o.ma_linh_kien || "—";
      const cum: Them = { cum: `bho|${o.odoo_id}`, cumNhan: tr("Bảo hành (Odoo)"), cumTieuDe: `${o.ma_don ?? `#${o.odoo_id}`} · ${lk}`, noiDung: "" };
      const nhanTt = donBhTrangThai(o.trang_thai).label;
      pushDb({ key: `bho-${o.odoo_id}-1`, rawTs: o.ngay_tao, tone: "rose", typeLabel: tr("Bảo hành (Odoo): Tạo đơn {0}", o.ma_don ?? ""), actor: o.nguoi_tao, summary: lk, jumpTab: "loi-linh-kien", nguon: "bh", ...cum, buoc: tr("Tạo đơn") });
      pushDb({ key: `bho-${o.odoo_id}-2`, rawTs: o.ngay_hoan_thanh, tone: "rose", typeLabel: tr("Bảo hành (Odoo): {0} {1}", nhanTt, o.ma_don ?? ""), actor: null, summary: lk, jumpTab: "loi-linh-kien", nguon: "bh", ...cum, buoc: nhanTt });
    }

    // --- He "Gui bao hanh linh kien" (suachua): CHI cac buoc chinh da xong (2026-11-06 vong 3). 1 don = 1 cum + luong ngang mini
    // (don 1 don vi). Moc chung cua thung 1 lan / don; tu buoc phan loai ghi theo tung don vi.
    // Moc suachua -> buoc quy trinh 8 buoc (chot lai 2026-12-02): TOAN BO luong gui sua / doi moi bao hanh (gui -> nhan -> phan loai -> sua / doi
    // -> phieu tra -> tra KTV / ket thuc) = B7 "Tra xac". B8 "XN xac" = CHI qua trinh tra xac cho DOI TAC (thung tra xac) / tieu huy / khong tra
    // -> moc rieng tu `don_vi[].xac` + `xac_sua_chua[]` ben duoi.
    const BUOC_QT_SC = 7;
    for (const d of scDonList) {
      const lk = d.ten_lk || d.ma_lk || "—";
      const nhieu = d.don_vi.length > 1;
      const nguon = d.don_vi.length ? d.don_vi.map((u) => ({ u, luong: u.luong ?? [] })) : [{ u: null, luong: d.luong ?? [] }];
      const luongMini = !nhieu ? (d.don_vi[0]?.luong ?? d.luong ?? undefined) : undefined;
      const daGhiChung = new Set<string>();
      for (const { u, luong } of nguon) {
        for (const m of luong) {
          if (!m.at || (m.trang_thai !== "xong" && m.trang_thai !== "loi")) continue;
          const chung = MOC_CHUNG.has(m.key);
          if (chung && daGhiChung.has(m.key)) continue;
          if (chung) daGhiChung.add(m.key);
          const theoDv = !chung && u && nhieu;
          pushDb({
            key: `sc-${d.id}-${chung ? "" : (u?.id ?? "")}-${m.key}`,
            rawTs: m.at,
            tone: "rose",
            typeLabel: tr("Bảo hành (app): {0}", tr(m.label)),
            actor: m.nguoi,
            summary: `${theoDv ? `${d.id} #${u.so_thu_tu}` : d.id} · ${lk}${m.ghi_chu ? `\n${m.ghi_chu}` : ""}`,
            jumpTab: "bao-hanh-app",
            nguon: "bh",
            cum: `sc|${d.id}`,
            cumNhan: tr("Bảo hành (app)"),
            cumTieuDe: `${d.id} · ${lk}`,
            buoc: `${tr(m.label)}${theoDv ? ` #${u.so_thu_tu}` : ""}`,
            noiDung: m.ghi_chu ?? "",
            luong: luongMini,
            buocQt: BUOC_QT_SC,
          });
        }
      }
      // B8 (2026-12-02): tra xac cho DOI TAC - moi xac (xac don vi Doi moi / Tru cong no + xac LK thay khi sua): vao thung tra xac,
      // gui Ke toan, Ke toan duyet = da tra doi tac; hoac ket qua ngoai thung (tieu huy / khong tra / luu kho...) luc xl_luc.
      // Moc thung dung chung nhieu xac -> 1 lan / thung.
      const daThung = new Set<string>();
      const xacDs = d.don_vi.flatMap((u) => [
        ...(u.xac?.co_xac ? [{ ma: `${d.id}-${u.so_thu_tu}`, ten: u.ten_lk_thuc_te || u.ma_lk_thuc_te || lk, x: u.xac }] : []),
        ...(u.xac_sua_chua ?? []).map((x) => ({ ma: x.id, ten: x.ten_lk || x.ma_lk || "—", x })),
      ]);
      for (const { ma, ten, x } of xacDs) {
        const t = x.thung;
        const moc: [string, string | null, string, string | null][] = t
          ? daThung.has(t.id)
            ? []
            : [
                ["thung", t.tao_luc, tr("Vào thùng trả xác {0}", t.id), t.doi_tac],
                ["gui_kt", t.gui_kt_luc, tr("Gửi Kế toán duyệt thùng {0}", t.id), t.doi_tac],
                ["kt", t.kt_luc, tr("Kế toán duyệt — đã trả xác đối tác"), t.doi_tac],
              ]
          : x.tt && x.tt !== "trong_thung" && x.tt !== "da_tra"
            ? [["xl", x.xl_luc, x.tt_label, x.xl_ghi_chu]]
            : [];
        if (t) daThung.add(t.id);
        for (const [k, at, nhan, ghiChu] of moc) {
          if (!at) continue;
          pushDb({
            key: `xac-${t ? t.id : ma}-${k}`,
            rawTs: at,
            tone: "violet",
            typeLabel: tr("Trả xác đối tác: {0}", nhan),
            actor: k === "kt" ? tr("Kế toán") : tr("Admin BH"),
            summary: `${t ? t.id : ma} · ${ten}${ghiChu ? `\n${ghiChu}` : ""}`,
            jumpTab: "bao-hanh-app",
            nguon: "bh",
            cum: `xac|${d.id}`,
            cumNhan: tr("Trả xác đối tác"),
            cumTieuDe: `${d.id} · ${lk}`,
            buoc: nhan,
            noiDung: ghiChu ?? "",
            buocQt: 8,
          });
        }
      }
      // B7 (2026-11-27): luong suachua thieu moc gui xac / kho nhan / admin nhan ma phieu gui co gio -> them tu phieu gui.
      const pg = d.phieu_gui;
      if (pg) {
        const bu: [string, string, string | null, string | null, string | null][] = [
          ["gui_xe", "Gửi xe", pg.gui_xe_luc, pg.ktv, [pg.hinh_thuc_gui, pg.don_vi_van_chuyen, pg.ma_van_don].filter(Boolean).join(" · ") || null],
          ["kho_nhan", "Kho nhận", pg.kho_nhan_luc, pg.kho_nhan, pg.su_co],
          ["admin_nhan", "Admin nhận", pg.admin_nhan_luc, pg.admin_nhan, null],
        ];
        for (const [k, nhan, at, nguoi, ghiChu] of bu) {
          if (!at || daGhiChung.has(k)) continue;
          pushDb({
            key: `sc-${d.id}-pg-${k}`,
            rawTs: at,
            tone: "rose",
            typeLabel: tr("Bảo hành (app): {0}", tr(nhan)),
            actor: nguoi,
            summary: `${pg.id} · ${lk}${ghiChu ? `\n${ghiChu}` : ""}`,
            jumpTab: "bao-hanh-app",
            nguon: "bh",
            cum: `sc|${d.id}`,
            cumNhan: tr("Bảo hành (app)"),
            cumTieuDe: `${d.id} · ${lk}`,
            buoc: tr(nhan),
            noiDung: ghiChu ?? "",
            luong: luongMini,
            buocQt: BUOC_QT_SC,
          });
        }
      }
    }

    // --- He "Dat mua linh kien" (linh-kien-app): 1 DON = 1 cum (dat hang + thieu LK + phieu xuat kho cua don), luong ngang mini =
    // mocCuaDon (cung tab Mua hang). Su kien PXK lap o nhieu don cung phieu -> chi lay 1 lan. Log chi ghi du lieu cua PXK (luu ma
    // MISA / ma don hang / them don vao phieu...) = LOG PHU (an mac dinh), rut thanh chip.
    const seenLk = new Set<string>();
    for (const o of lkOrders) {
      const lkName = o.ten_lk || o.ma_lk;
      const pxk = o.phieu_xuat_kho.map((p) => p.ma_xuat_kho).filter(Boolean).join(", ");
      const luongMini = mocCuaDon(o);
      for (const [i, e] of o.timeline.entries()) {
        const dedupeKey = e.source === "phieu_xuat_kho" ? `pxk|${e.at}|${e.event}|${e.note ?? ""}` : `${o.order_id}|${i}`;
        if (seenLk.has(dedupeKey)) continue;
        seenLk.add(dedupeKey);
        let detail = e.note ?? "";
        // Log tao ticket thieu LK khong co ghi chu - lay ly do/ngay du kien tu block thieu_lk cung thoi diem.
        if (e.event === "thieu_lk_cho_kho_xu_ly" && !detail) {
          const t = (o.thieu_lk ?? []).find((x) => x.ngay_tao === e.at);
          if (t) detail = [t.ly_do ? tr("Lý do: {0}", t.ly_do) : "", t.ngay_du_kien_co_hang ? tr("Dự kiến có hàng: {0}", fmtDateTime(linhKienIsoToVnLocal(t.ngay_du_kien_co_hang))) : ""].filter(Boolean).join(" · ");
        }
        const head = e.source === "phieu_xuat_kho" ? `${pxk || "PXK"} · ${lkName}` : `${o.order_id} · ${lkName}`;
        const phu = linhKienEventLaLogPhu(e.event);
        // Chip tu log phu: "Đã lưu Mã MISA: X" -> "Mã MISA: X"; anh bien ban -> "Có ảnh biên bản".
        const chip = phu && /^Đã lưu /.test(detail) ? detail.split("\n")[0].replace(/^Đã lưu /, "") : phu && e.event === "pxk_Da tai anh bien ban" ? tr("Có ảnh biên bản") : undefined;
        pushDb({
          key: `lk-${dedupeKey}`,
          rawTs: linhKienIsoToVnLocal(e.at),
          tone: e.source === "thieu_lk" ? "lime" : "amber",
          typeLabel: `${linhKienSourceLabel(e.source, o.loai_don)}: ${linhKienEventLabel(e.event)}`,
          actor: linhKienActorDisplay(e),
          summary: detail ? `${head}\n${detail}` : head,
          jumpTab: e.source === "thieu_lk" ? "thieu-hang" : "mua-hang",
          nguon: "lk",
          cum: `lk|${o.order_id}`,
          cumNhan: o.loai_don === "tra_hang" ? tr("Trả hàng LK") : tr("Mua hàng LK"),
          cumTieuDe: `${o.order_id}${pxk ? ` · ${pxk}` : ""} · ${lkName}`,
          buoc: `${linhKienSourceLabel(e.source, o.loai_don)}: ${linhKienEventLabel(e.event)}`,
          noiDung: detail,
          phu,
          chip,
          luong: luongMini,
          // Don tra hang LK khong thuoc luong dat LK cho ca -> khong gan buoc.
          buocQt: o.loai_don === "tra_hang" ? undefined : e.source === "thieu_lk" ? 4 : e.source === "phieu_xuat_kho" ? 5 : 3,
        });
      }
    }

    // --- Luong doi tra (he theodoidoimay): ca luong = 1 cum + luong ngang mini. Gio he do la ISO UTC -> +7h (KHONG dung
    // linhKienIsoToVnLocal - loi v1.434).
    const dt = mailTimeline?.luong;
    if (dt) {
      const vnOf = (iso: string | null | undefined) => {
        if (!iso) return null;
        const ms = Date.parse(iso);
        return Number.isNaN(ms) ? null : new Date(ms + 7 * 3600_000).toISOString().slice(0, 19).replace("T", " ");
      };
      const cmDt = mailTimeline?.ca_moi;
      const thanhCong = cmDt?.ca_moi_id && cmDt.ca_moi_ht_at && /^Hoàn thành/i.test(cmDt.ca_moi_tien_do) ? cmDt.ca_moi_ht_at : null;
      const buocDt: [string, string, string | null | undefined][] = [
        ["phat-sinh", "Phát sinh mail", dt.origin_at],
        ["de-xuat", "Đề xuất đổi", dt.de_xuat_at],
        ["duyet", "Duyệt đổi", dt.duyet_at],
        ["giao", "Giao xử lý", dt.giao_xu_ly_at],
        ["so", "Lên SO", dt.len_so_at],
        ["do", "Lên DO", dt.len_do_at],
        ["ca-moi", "Mở ca mới", cmDt?.ca_moi_id ? cmDt.ca_moi_tn_at : null],
        ["thanh-cong", "Đổi thành công", thanhCong],
      ];
      const luongDt: SuaChuaMoc[] = buocDt.map(([key, label, at]) => ({ key, label, trang_thai: at ? "xong" : "chua", at: vnOf(at), nguoi: null, ghi_chu: null }));
      let sauXong = false;
      for (let i = luongDt.length - 1; i >= 0; i--) {
        if (luongDt[i].trang_thai === "xong") sauXong = true;
        else if (sauXong) luongDt[i] = { ...luongDt[i], trang_thai: "xong" };
      }
      const iDang = luongDt.findIndex((m) => m.trang_thai === "chua");
      if (iDang > 0) luongDt[iDang] = { ...luongDt[iDang], trang_thai: "dang" };
      const cum: Them = { cum: "dt", cumNhan: tr("Đổi trả"), cumTieuDe: dt.subject || undefined, luong: luongDt };
      const pushDt = (key: string, iso: string | null | undefined, label: string, actor: string | null, summary: string) => {
        pushDb({ key: `dt-${key}`, rawTs: vnOf(iso), tone: "rose", typeLabel: tr("Đổi trả: {0}", label), actor, summary, jumpTab: "luong-mail", nguon: "dt", ...cum, buoc: label, noiDung: summary === dt.subject ? "" : summary });
      };
      const dx = dt.de_xuat ?? {};
      pushDt("phat-sinh", dt.origin_at, tr("Phát sinh mail"), dt.origin_name || dt.origin_email || null, dt.subject || "—");
      pushDt("tiep-nhan", dt.tiep_nhan_at, tr("Karofi tiếp nhận"), null, "—");
      pushDt("de-xuat", dt.de_xuat_at, tr("Đề xuất đổi"), dt.de_xuat_from || null, [dx["Máy/Linh kiện đề xuất đổi"] && tr("Đề xuất: {0}", dx["Máy/Linh kiện đề xuất đổi"]), dx["Lý do đổi"]].filter(Boolean).join(" · ") || "—");
      pushDt("duyet", dt.duyet_at, tr("Duyệt đổi"), dt.duyet_from || null, "—");
      pushDt("giao", dt.giao_xu_ly_at, tr("Karofi giao xử lý"), null, "—");
      pushDt("so", dt.len_so_at, tr("Lên SO"), null, "—");
      pushDt("do", dt.len_do_at, tr("Lên DO"), null, "—");
      if (cmDt?.ca_moi_id) {
        pushDt("ca-moi", cmDt.ca_moi_tn_at, tr("Mở ca mới"), null, tr("Ca đổi {0}{1}", cmDt.ca_moi_id, cmDt.ca_moi_san_pham ? ` · ${cmDt.ca_moi_san_pham}` : ""));
        if (thanhCong) pushDt("thanh-cong", thanhCong, tr("Đổi trả thành công"), null, tr("Ca đổi {0} · {1}", cmDt.ca_moi_id, cmDt.ca_moi_tien_do));
      }
      (mailTimeline?.nhat_ky ?? []).forEach((n, i) => pushDt(`nk-${i}`, n.at, NHAT_KY_LABEL[n.hanh_dong] ?? n.hanh_dong, n.nguoi, n.chi_tiet || "—"));
    }

    qcThucTeMatched.forEach((r, i) => {
      pushSheet({ key: `qc-${r.idCrm}-${i}`, rawTs: r.ngayDanhGia, tone: "cyan", typeLabel: tr("QC thực tế"), summary: r.ketQua || "—", jumpTab: "qc-thuc-te" });
    });

    // PO dat hang: CHI khi "ID CRM" = ID ca dang xem (chot 2026-08-22).
    poDatHangMatched
      .filter((r) => r.idCrm === c?.id)
      .forEach((r, i) => {
        pushSheet({ key: `po-${r.id}-${i}`, rawTs: r.ngayTao, tone: "fuchsia", typeLabel: tr("PO đặt hàng"), summary: r.tatCa || "—", jumpTab: "po-dat-hang", buocQt: 4 });
      });

    return events.filter((e) => e.sortMs > 0).sort((a, b) => b.sortMs - a.sortMs);
  }, [c, giaiTrinhList, bienBanHopList, viPhamList, ketQuaGoiList, tienTrinhListForCase, napGasDanhGia, caLap, qcThucTeMatched, poDatHangMatched, lkOrders, donBaoHanhOdooList, mailTimeline, scDonList, lichHenList]);
  // Luong 8 buoc (lib/buocQuyTrinh.ts, dung chung giao dien v2) - dau tab "Tiến trình chung" v1.
  // Dung chung ket qua `ketQuaBuoc` (tinh 1 lan, co co "chua tai duoc du lieu" cua app LK / Bao hanh).
  const quyTrinh8Buoc = c ? ketQuaBuoc : null;

  // "Tieu de tom tat" (chot 2026-08-22) - 5 khoang thoi gian tinh theo "kieu bao trum" (min moc dau -
  // max moc cuoi cua CHINH nhom do, hoac "hien tai" neu con dang mo - CHI ap dung cho case/tranh chap
  // theo dung yeu cau; 3 nhom sheet con lai (dat hang/bao hanh/thieu hang) khong co tin hieu "da dong
  // hay chua" dang tin cay tren sheet nen CHI tinh khoang da ghi nhan duoc, khong suy doan "hien tai").
  const tienTrinhChungSummary = useMemo(() => {
    const dayDiff = (startMs: number, endMs: number) => (endMs - startMs) / 86400000;
    // extraStamps: moc tu he Dat mua LK (linh-kien-app) gop CHUNG vao cung nhom voi nguon AppSheet.
    const envelopeDays = (rows: Record<string, string>[], fields: string[], extraStamps: number[] = []): number | null => {
      const stamps: number[] = [...extraStamps];
      for (const r of rows) for (const f of fields) {
        const ms = parseSheetDateTime(r[f]);
        if (ms) stamps.push(ms);
      }
      return stamps.length >= 2 ? dayDiff(Math.min(...stamps), Math.max(...stamps)) : null;
    };

    const caseDuration = c?.thoi_gian_cskh_tiep_nhan
      ? dayDiff(parseFlexibleDbDate(c.thoi_gian_cskh_tiep_nhan).getTime(), c.thoi_gian_hoan_thanh ? parseFlexibleDbDate(c.thoi_gian_hoan_thanh).getTime() : Date.now())
      : null;

    let tranhChapDuration: number | null = null;
    if (tienTrinhListForCase.length > 0) {
      const starts = tienTrinhListForCase.map((tt) => parseFlexibleDbDate(tt.tienTrinh.ngay_tao).getTime());
      const latestTt = tienTrinhListForCase.reduce((a, b) => (parseFlexibleDbDate(b.tienTrinh.ngay_tao).getTime() > parseFlexibleDbDate(a.tienTrinh.ngay_tao).getTime() ? b : a));
      const latestLog = latestTt.logs[0]; // log[0] = moi nhat (xem canTiepNhanTranhChapMoi o tren, cung quy uoc)
      const isClosed = !!latestLog && TRANG_THAI_DONG.includes(latestLog.trang_thai_xu_ly);
      const endMs = isClosed ? parseFlexibleDbDate(latestLog.ngay_xu_ly).getTime() : Date.now();
      tranhChapDuration = dayDiff(Math.min(...starts), endMs);
    }

    const lkStamps = (pred: (source: string) => boolean) =>
      lkOrders.flatMap((o) => o.timeline.filter((e) => pred(e.source)).map((e) => parseFlexibleDbDate(linhKienIsoToVnLocal(e.at)).getTime()));
    const datHangDuration = envelopeDays([], [], lkStamps((src) => src === "mua_hang" || src === "phieu_xuat_kho"));
    // Sua chua bao hanh: moc da xong cua he Gui bao hanh (suachua) - thay nguon AppSheet cu (bo 2026-11-12).
    const scStamps = scDonList.flatMap((d) =>
      [...(d.luong ?? []), ...d.don_vi.flatMap((u) => u.luong ?? [])].filter((m) => m.at && m.trang_thai === "xong").map((m) => parseFlexibleDbDate(m.at!).getTime()),
    );
    const baoHanhDuration = envelopeDays([], [], scStamps.filter((x) => !Number.isNaN(x)));
    const thieuHangDuration = envelopeDays([], [], lkStamps((src) => src === "thieu_lk"));

    return { caseDuration, tranhChapDuration, datHangDuration, baoHanhDuration, thieuHangDuration };
  }, [c, tienTrinhListForCase, scDonList, lkOrders]);

  const summaryItems: { label: string; value: number | null }[] = [
    { label: tr("Thời gian xử lý case"), value: tienTrinhChungSummary.caseDuration },
    { label: tr("Thời gian xử lý tranh chấp, KN"), value: tienTrinhChungSummary.tranhChapDuration },
    { label: tr("Thời gian đặt hàng"), value: tienTrinhChungSummary.datHangDuration },
    { label: tr("Thời gian sửa chữa bảo hành"), value: tienTrinhChungSummary.baoHanhDuration },
    { label: tr("Thời gian xử lý thiếu hàng"), value: tienTrinhChungSummary.thieuHangDuration },
  ].filter((it) => it.value !== null);

  // Luong xu ly CA dang ngang o dau tab "Tiến trình chung" (2026-11-18). Chi hien nhanh co phat sinh; buoc dang cho to noi.
  // Ca chua dong va khong nhanh nao dang cho -> "Đóng ca" la buoc dang cho.
  const luongTongCa = useMemo<SuaChuaMoc[]>(() => {
    if (!c) return [];
    const ds: SuaChuaMoc[] = [];
    const moc = (key: string, label: string, trang_thai: SuaChuaMoc["trang_thai"], at: string | null, ghi_chu: string | null = null): SuaChuaMoc => ({ key, label, trang_thai, at, nguoi: null, ghi_chu });
    const maxAt = (xs: (string | null | undefined)[]) => {
      let best: string | null = null;
      let bestMs = -Infinity;
      for (const x of xs) {
        if (!x) continue;
        const ms = parseFlexibleDbDate(x).getTime();
        if (ms > bestMs) {
          bestMs = ms;
          best = x;
        }
      }
      return best;
    };
    const minAt = (xs: (string | null | undefined)[]) => {
      let best: string | null = null;
      let bestMs = Infinity;
      for (const x of xs) {
        if (!x) continue;
        const ms = parseFlexibleDbDate(x).getTime();
        if (ms < bestMs) {
          bestMs = ms;
          best = x;
        }
      }
      return best;
    };

    ds.push(moc("tiep_nhan", "Tiếp nhận", c.thoi_gian_cskh_tiep_nhan ? "xong" : "chua", c.thoi_gian_cskh_tiep_nhan ?? null));
    if (giaiTrinhList.length) ds.push(moc("gt_ton", "GT tồn", "xong", maxAt(giaiTrinhList.map((l) => l.ngay_giai_trinh)), tr("{0} lần", giaiTrinhList.length)));

    const donLk = lkOrders.filter((o) => o.loai_don !== "tra_hang" && !donBiHuy(o));
    if (donLk.length) {
      const mocs = donLk.map(mocCuaDon);
      ds.push(moc("dat_lk", "Đặt LK", "xong", minAt(donLk.map((o) => (o.ngay_tao ? linhKienIsoToVnLocal(o.ngay_tao) : null)))));
      const xong = mocs.every((ms) => ms.every((m) => m.trang_thai === "xong"));
      const dang = mocs.flatMap((ms) => ms.filter((m) => m.trang_thai === "dang")).map((m) => tr(m.label));
      ds.push(moc("giao_lk", "Giao LK", xong ? "xong" : "dang", xong ? maxAt(mocs.map((ms) => ms[ms.length - 1]?.at)) : null, xong ? null : [...new Set(dang)].join(", ") || null));
    }

    if (scDonList.length || donBaoHanhOdooList.length) {
      const scXong = scDonList.map((d) => {
        const ls = d.don_vi.length ? d.don_vi.flatMap((u) => u.luong ?? []) : (d.luong ?? []);
        return { xong: ls.length > 0 && ls.every((m) => m.trang_thai === "xong"), at: maxAt(ls.map((m) => m.at)) };
      });
      const odooXong = donBaoHanhOdooList.map((o) => ({ xong: !!o.ngay_hoan_thanh, at: o.ngay_hoan_thanh ?? o.ngay_tao }));
      const tatCa = [...scXong, ...odooXong];
      const xong = tatCa.every((x) => x.xong);
      ds.push(moc("bao_hanh", "Bảo hành", xong ? "xong" : "dang", xong ? maxAt(tatCa.map((x) => x.at)) : null));
    }

    const dtl = mailTimeline?.luong;
    if (dtl) {
      const cm = mailTimeline?.ca_moi;
      const ok = !!(cm?.ca_moi_ht_at && /^Hoàn thành/i.test(cm.ca_moi_tien_do));
      ds.push(moc("doi_tra", "Đổi trả", ok ? "xong" : "dang", ok && cm?.ca_moi_ht_at ? new Date(Date.parse(cm.ca_moi_ht_at) + 7 * 3600_000).toISOString().slice(0, 19).replace("T", " ") : null));
    }

    if (ketQuaGoiList.length) {
      const moi = [...ketQuaGoiList].sort((a, b) => parseFlexibleDbDate(b.ngay_gio_thuc_hien ?? "1970-01-01").getTime() - parseFlexibleDbDate(a.ngay_gio_thuc_hien ?? "1970-01-01").getTime())[0];
      ds.push(moc("khao_sat", "Khảo sát", "xong", moi.ngay_gio_thuc_hien ?? null, moi.ket_qua_cuoc_goi ?? null));
    }
    if (viPhamList.length) {
      const choChot = viPhamList.some((v) => v.chot_bo_cap_2 === null);
      ds.push(moc("vi_pham", "Vi phạm", choChot ? "dang" : "xong", choChot ? maxAt(viPhamList.map((v) => v.ngay_ghi_nhan)) : maxAt(viPhamList.map((v) => v.ngay_chot)), choChot ? tr("Chờ chốt cấp 2") : null));
    }
    if (tienTrinhListForCase.length) {
      const dong = tienTrinhListForCase.every((tt) => !!tt.logs[0] && TRANG_THAI_DONG.includes(tt.logs[0].trang_thai_xu_ly));
      ds.push(moc("tranh_chap", "Tranh chấp", dong ? "xong" : "dang", dong ? maxAt(tienTrinhListForCase.map((tt) => tt.logs[0]?.ngay_xu_ly)) : null));
    }

    const daDong = !!c.thoi_gian_hoan_thanh;
    const coDang = ds.some((m) => m.trang_thai === "dang");
    ds.push(moc("dong_ca", "Đóng ca", daDong ? "xong" : coDang ? "chua" : "dang", c.thoi_gian_hoan_thanh ?? null, c.tien_do_hoan_thanh ?? null));
    return ds;
  }, [c, giaiTrinhList, lkOrders, scDonList, donBaoHanhOdooList, mailTimeline, ketQuaGoiList, viPhamList, tienTrinhListForCase]);

  const tienTrinhChungContent = (
    <TienTrinhChung quyTrinh={quyTrinh8Buoc} events={tienTrinhChungEvents} luongTong={luongTongCa} summaryItems={summaryItems} personDir={personDir} onJump={jumpToTab} />
  );

  const lapStatus = caLap?.detection
    ? trangThaiLapOf({
        gap_days: caLap.detection.gapDays,
        chot_danh_gia_lap: caLap.giaiTrinhLap?.chot_danh_gia_lap ?? null,
        qc_chot: caLap.giaiTrinhLap?.qc_chot ?? null,
      })
    : null;

  // Ca lap CHI phat sinh tren ca DA DONG (co thoi_gian_hoan_thanh) - ma ca da dong luon doc tu
  // closedDataCache (IndexedDB) TRUOC ca goi API (xem queryFn ["case", caseId] o tren). Neu chi
  // invalidateQueries, react-query se goi lai queryFn nhung queryFn lai tra ve dung cache CU (vi
  // case.thoi_gian_hoan_thanh khong doi), khong bao gio thay du lieu giai_trinh_lap moi vua luu -
  // phai fetch that + ghi de closedDataCache, dung y het pattern cua syncCaseMutation o tren.
  async function refreshCaLapQueries() {
    const fresh = await fetchCaseDetail(caseId!);
    const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
    qc.setQueryData(["case", caseId], newEntry);
    qc.invalidateQueries({ queryKey: ["ca-lap-list"] });
    qc.invalidateQueries({ queryKey: ["ca-lap-status"] });
    qc.invalidateQueries({ queryKey: ["ca-lap-tong-quan"] });
  }

  const addBlacklist = useMutation({
    mutationFn: () => api.post("/ca-lap/blacklist", { seri_san_pham: c?.seri_san_pham }),
    onSuccess: async () => {
      addToast(tr("Đã thêm serial {0} vào blacklist", c?.seri_san_pham));
      setBlacklistConfirmOpen(false);
      await refreshCaLapQueries();
      qc.invalidateQueries({ queryKey: ["ca-lap-blacklist"] });
    },
    onError: () => addToast(tr("Không thể thêm serial vào blacklist, thử lại sau.")),
  });

  // "Bo qua" nhanh 1 dong trong Chuoi lich su theo serial (CHOT 2026-08-05) - thay vi mo modal chon
  // tay, luu thang "Bo qua" + "Tinh luong" cho DUNG PHAN nguoi dung hien dang co quyen (canGsLap ->
  // goi /gs, canQcLap -> goi /qc, Admin co ca 2 quyen se goi ca 2 cung luc) - tai dung y het 2
  // endpoint /gs, /qc hien co (khong bypass requireRole cua tung endpoint), nen 1 Giam sat thuong
  // (khong phai QC/Admin) bam nut nay chi luu duoc phan Giam sat, khong dung cham toi phan QC.
  const boQuaLap = useMutation({
    mutationFn: async (targetCaseId: string) => {
      const calls: Promise<unknown>[] = [];
      if (canGsLap) calls.push(api.post(`/ca-lap/${targetCaseId}/gs`, { chot_danh_gia_lap: "Bo qua", chot_hinh_thuc_xu_ly: "Tinh luong" }));
      if (canQcLap) calls.push(api.post(`/ca-lap/${targetCaseId}/qc`, { qc_chot: "Bo qua", chot_hinh_thuc_xu_ly: "Tinh luong" }));
      await Promise.all(calls);
    },
    onSuccess: async () => {
      addToast(tr("Đã bỏ qua đánh giá lặp"));
      await refreshCaLapQueries();
    },
    onError: () => addToast(tr("Không thể lưu, thử lại sau.")),
  });

  // "Huy ca" (Admin) - an ca khoi moi hang doi can xu ly + KPI (xem backend/src/routes/cases.ts
  // POST /:id/huy, /bo-huy), co the dao nguoc. Sau khi doi trang thai, phai fetch lai that (giong
  // refreshCaLapQueries/refreshNapGasQueries) vi case co the da nam trong closedDataCache (IndexedDB),
  // roi invalidate cac danh sach "can xu ly" khac ma ca nay vua bien mat/xuat hien tro lai.
  async function refreshAfterHuyCa() {
    const fresh = await fetchCaseDetail(caseId!);
    const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
    qc.setQueryData(["case", caseId], newEntry);
    qc.invalidateQueries({ queryKey: ["notifications-count"] });
    qc.invalidateQueries({ queryKey: ["backlog-list"] });
    qc.invalidateQueries({ queryKey: ["backlog-stats"] });
    qc.invalidateQueries({ queryKey: ["backlog-counts"] });
    qc.invalidateQueries({ queryKey: ["backlog-by-khu-vuc"] });
    qc.invalidateQueries({ queryKey: ["survey-counts"] });
    qc.invalidateQueries({ queryKey: ["survey-bao-cao-khu-vuc"] });
    qc.invalidateQueries({ queryKey: ["ca-lap-list"] });
    qc.invalidateQueries({ queryKey: ["ca-lap-status"] });
    qc.invalidateQueries({ queryKey: ["ca-lap-tong-quan"] });
    qc.invalidateQueries({ queryKey: ["missing-parts"] });
    qc.invalidateQueries({ queryKey: ["nap-gas"] });
    qc.invalidateQueries({ queryKey: ["cases-huy-bo-ids"] });
    qc.invalidateQueries({ queryKey: ["cases-huy-bo-list"] });
  }

  const huyCa = useMutation({
    mutationFn: () => api.post(`/cases/${caseId}/huy`, { ly_do: huyCaLyDo || undefined }),
    onSuccess: async () => {
      addToast(tr("Đã hủy ca {0}", caseId));
      setHuyCaConfirmOpen(false);
      setHuyCaLyDo("");
      await refreshAfterHuyCa();
    },
    onError: () => addToast(tr("Không thể hủy ca, thử lại sau.")),
  });

  const boHuyCa = useMutation({
    mutationFn: () => api.post(`/cases/${caseId}/bo-huy`, {}),
    onSuccess: async () => {
      addToast(tr("Đã bỏ hủy ca {0}", caseId));
      await refreshAfterHuyCa();
    },
    onError: () => addToast(tr("Không thể bỏ hủy ca, thử lại sau.")),
  });

  // Nap gas cung la ca DA DONG (chi ap dung khi thoi_gian_hoan_thanh + tien_do_hoan_thanh = "Hoan
  // thanh XLSC" - xem NAP_GAS_ELIGIBLE trong backend/src/routes/napGas.ts), nen dung y het pattern
  // refreshCaLapQueries() o tren: phai fetch that + ghi de closedDataCache, khong the chi
  // invalidateQueries suong (queryFn se tra ve dung cache cu vi thoi_gian_hoan_thanh khong doi).
  async function refreshNapGasQueries() {
    const fresh = await fetchCaseDetail(caseId!);
    const newEntry = fresh.case.thoi_gian_hoan_thanh ? await setCachedEntry(`case-${caseId}`, fresh) : { data: fresh, cachedAt: new Date().toISOString() };
    qc.setQueryData(["case", caseId], newEntry);
    qc.invalidateQueries({ queryKey: ["nap-gas"] });
    qc.invalidateQueries({ queryKey: ["nap-gas-by-khu-vuc"] });
    qc.invalidateQueries({ queryKey: ["notifications-count"] });
  }

  const saveNapGas = useMutation({
    mutationFn: () =>
      api.patch(`/nap-gas/${caseId}/danh-gia`, { danh_gia_nap_gas: effectiveNapGasDanhGia, phi_dich_vu: effectiveNapGasPhiDichVu }),
    onSuccess: async () => {
      addToast(tr("Đã chốt đánh giá nạp gas"));
      await refreshNapGasQueries();
    },
    onError: () => addToast(tr("Không thể chốt đánh giá nạp gas, thử lại sau.")),
  });

  const laCaNskx = coNskx && !!c && laCaQlNskx(c);
  // Tab "nskx" (mo tu QL NSKX) tren ca KHONG phai NSKX (vd bam sang ca lien quan) -> ve tab mac dinh thay vi trang rong.
  useEffect(() => {
    if (tab === "nskx" && c && !laCaNskx) onTabChange(viewMode === "compact" ? "info" : "giai-trinh");
  }, [tab, c, laCaNskx, viewMode, onTabChange]);

  if (!caseId) return null;

  const giaiTrinhContent = c && (
    <>
      {/* 2026-11-13: nut "+ Thêm giải trình" nam tren hang tieu de "Lịch sử giải trình" (GiaiTrinhLichSu nutThem), khong con 1 hang rieng. */}
      <GiaiTrinhLichSu
        nutThem={
          canGiaiTrinh && !KHUNG_MOI ? (
            <Btn size="sm" onClick={openGiaiTrinhModal}>
              {tr("+ Thêm giải trình")}
            </Btn>
          ) : null
        }
        list={giaiTrinhList}
        tenNguoi={(e) => formatPersonDisplay(e, personDir)}
        lkOrders={lkOrders}
        poRows={poTabPo}
        lienQuanPo={(r) => lyDoPoLienQuan(r, c.id, maDatHangCuaCa)}
        onMoTab={onTabChange}
        daXong={!!c.thoi_gian_hoan_thanh}
        ngayHoanThanh={c.thoi_gian_hoan_thanh}
        caseId={caseId}
      />

      {chuyenCapLogList.length > 0 && (
        <div className="mt-6">
          <div className="font-display font-bold text-sm mb-1">{tr("Nhật ký hệ thống")}</div>
          <div className="text-xs text-[var(--ink-400)] mb-3">{tr("Chỉ lưu log để nắm vấn đề, không tính là đã giải trình.")}</div>
          <div className="space-y-3">
            {chuyenCapLogList.map((g) => (
              <div key={g.id} className="relative pl-4 border-l-2 border-dashed border-[var(--line)]">
                <div className={`absolute -left-[5px] top-1 w-2 h-2 rounded-full ${g.cap === 2 ? "bg-[var(--coral-500)]" : "bg-[var(--amber-500)]"}`}></div>
                <div className="text-xs text-[var(--ink-400)] mb-0.5">
                  {fmtDateTime(g.created_at)} · {tr("Hệ thống")}
                </div>
                <div className="text-sm font-semibold">
                  {g.cap === 2 ? tr("Ca chuyển sang Tồn CEO (Cảnh báo tồn Cấp 2)") : tr("Ca chuyển sang Tồn TBP (Cảnh báo tồn Cấp 1)")}
                </div>
                {chiTieuCanhBaoText(g.chi_tieu) && <div className="text-sm text-[var(--ink-600)]">{chiTieuCanhBaoText(g.chi_tieu)}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );

  const bienBanHopContent = (
    <div>
      <div className="mb-4">
        <textarea
          value={bienBanHopNoiDung}
          onChange={(e) => setBienBanHopNoiDung(e.target.value)}
          placeholder={tr("Ghi nội dung cuộc họp về ca này…")}
          rows={3}
          className="focus-ring w-full border border-[var(--line)] rounded-lg px-3 py-2 text-sm resize-y"
        />
        <div className="flex justify-end mt-2">
          <Btn size="sm" disabled={!bienBanHopNoiDung.trim() || bienBanHopSubmit.isPending} onClick={() => bienBanHopSubmit.mutate()}>
            {bienBanHopSubmit.isPending ? tr("Đang lưu…") : tr("+ Lưu biên bản họp")}
          </Btn>
        </div>
      </div>

      <div className="font-display font-bold text-sm mb-3">{tr("Nhật ký biên bản họp")}</div>
      {bienBanHopList.length === 0 && <div className="text-sm text-[var(--ink-400)] italic">{tr("Chưa có biên bản họp nào cho ca này.")}</div>}
      <div className="space-y-3">
        {bienBanHopList.map((b) => (
          <div key={b.id} className="relative pl-4 border-l-2 border-[var(--ocean-100)]">
            <div className="absolute -left-[5px] top-1 w-2 h-2 rounded-full bg-[var(--ocean-500)]"></div>
            <div className="text-xs text-[var(--ink-400)] mb-0.5">
              {fmtDateTime(b.created_at)} · {formatPersonDisplay(b.nguoi_ghi, personDir)}
            </div>
            <div className="text-sm text-[var(--ink-600)] whitespace-pre-wrap">{b.noi_dung}</div>
          </div>
        ))}
      </div>
    </div>
  );

  const viPhamContent = (
    <div>
      {canTaoViPhamThuCong && (
        <div className="flex justify-end mb-4">
          <Btn size="sm" onClick={() => setManualViPhamOpen(true)}>
            {tr("+ Tạo vi phạm thủ công")}</Btn>
        </div>
      )}
      {viPhamList.length === 0 && <div className="text-sm text-[var(--ink-400)] italic">{tr("Chưa ghi nhận vi phạm nào cho ca này.")}</div>}
      <div className="space-y-3">
        {viPhamList.map((v) => {
          // "Khong loi" (CHOT 2026-09-14): ket qua khao sat cap 1 da ket luan KHONG vi pham - khop
          // dung XAC_NHAN_EXPR o backend (routes/viPham.ts, routes/survey.ts, notifications.ts...:
          // "COALESCE(chot_bo_cap_2, CASE WHEN ket_qua_cap_1 != 'Khong loi' THEN 1 ELSE 0 END) = 1")
          // vi_pham nay da tinh la "khong vi phạm" mac dinh, KHONG con nam trong hang doi "cho QC" o
          // bat ky route nao (xem WHERE ...ket_qua_cap_1 != 'Khong loi'...) - truoc day UI van hien
          // "chờ QC" + nut Chot/Bo loi + Giai trinh thay du QC/GS khong con viec gi phai lam.
          const laKhongLoi = v.ket_qua_cap_1 === "Khong loi";
          const trangThai = v.chot_bo_cap_2 !== null ? (v.chot_bo_cap_2 ? tr("đã xác nhận") : tr("Không vi phạm")) : laKhongLoi ? tr("Không vi phạm") : v.ket_qua_cap_1 ? tr("chờ QC") : tr("Nghi ngờ");
          const daDay = daDayViPham(v.id);
          return (
            <Card key={v.id} className="p-3">
              <div className="flex items-center justify-between mb-2 flex-wrap gap-1.5">
                <span className="font-semibold text-sm">{v.loai_loi_chi_tiet || (LOAI_LOI_META[v.loai_loi]?.label ?? v.loai_loi)}</span>
                <div className="flex items-center gap-1.5">
                  {daDay && (
                    <span title={tr("Đã đẩy sang app vi phạm")} className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--teal-600)]">
                      {tr("✓ Đã đẩy sang app vi phạm")}</span>
                  )}
                  <Badge tone={statusTone(trangThai)}>{trangThai}</Badge>
                </div>
              </div>
              {(() => {
                // QC duoc sua lai loai loi thuc te truoc khi chot (migration 0112, CHOT 2026-09-16) -
                // vd CSKH chon tam "Loi khac" luc goi, QC danh gia ky hon sua thanh 1 loai loi cu the
                // trong danh muc. Chi cho sua khi con dang "cho QC" (chua chot/bo) - sau khi da chot
                // quay lai hien tinh (read-only) nhu cu.
                const qcEditable = canChotCap2ViPham && v.ket_qua_cap_1 !== null && v.chot_bo_cap_2 === null && !laKhongLoi;
                const effectiveKetQuaCap1 = qcKetQuaCap1Override[v.id] ?? v.ket_qua_cap_1 ?? "";
                const optionsWithCurrent = ketQuaCap1OptionsForQc.some((o) => o.value === effectiveKetQuaCap1)
                  ? ketQuaCap1OptionsForQc
                  : [{ value: effectiveKetQuaCap1, label: effectiveKetQuaCap1 }, ...ketQuaCap1OptionsForQc];
                return (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[var(--ink-600)]">
                    {qcEditable ? (
                      <div>
                        <label className="text-[11px] font-semibold text-[var(--ink-400)] block mb-0.5">{tr("Kết quả cấp 1")}</label>
                        <Select
                          value={effectiveKetQuaCap1}
                          onChange={(val) => setQcKetQuaCap1Override({ ...qcKetQuaCap1Override, [v.id]: val })}
                          options={optionsWithCurrent}
                          className="w-full"
                        />
                      </div>
                    ) : (
                      <Field label={tr("Kết quả cấp 1")} value={dl(v.ket_qua_cap_1) ?? "Chưa khảo sát"} />
                    )}
                    <Field label={tr("Người ghi nhận")} value={formatPersonDisplay(v.nguoi_ghi_nhan, personDir)} />
                    <Field label={tr("Ngày ghi nhận")} value={fmtDateTime(v.ngay_ghi_nhan)} />
                    {qcEditable && (
                      <div className="flex items-center justify-end gap-1.5">
                        <Btn size="sm" variant="success" disabled={qcChotCap2.isPending} onClick={() => qcChotCap2.mutate({ id: v.id, chot: true, ket_qua_cap_1: effectiveKetQuaCap1 })}>
                          {tr("Chốt lỗi")}</Btn>
                        <Btn size="sm" variant="danger" disabled={qcChotCap2.isPending} onClick={() => qcChotCap2.mutate({ id: v.id, chot: false, ket_qua_cap_1: effectiveKetQuaCap1 })}>
                          {tr("Bỏ lỗi")}</Btn>
                      </div>
                    )}
                  </div>
                );
              })()}
              {(() => {
                // Ghi chu mo ta loi: vi_pham.ghi_chu (migration 0113 - chi co o vi pham tao thu cong/
                // dong bo Sheet KSNB), fallback ket_qua_goi.ghi_chu cua cuoc goi CSKH da sinh ra loi
                // nay - vi pham tu cuoc goi khao sat KHONG luu ghi chu rieng tren vi_pham (mo ta loi
                // CSKH nhap nam o ket_qua_goi, dung chung cho ca cuoc goi), truoc day the vi pham
                // khong hien gi (yeu cau 2026-09-30).
                const moTa = v.ghi_chu?.trim() || ketQuaGoiList.find((k) => k.id === v.ket_qua_goi_id)?.ghi_chu?.trim() || null;
                return (
                  <div className="mt-1.5">
                    <div className="text-[11px] font-semibold text-[var(--ink-400)] uppercase tracking-wide">{tr("Ghi chú mô tả lỗi")}</div>
                    {moTa ? (
                      <div className="text-sm font-medium text-[var(--ink-900)] whitespace-pre-wrap">{moTa}</div>
                    ) : (
                      <div className="text-xs text-[var(--ink-400)] italic">{tr("Không có ghi chú.")}</div>
                    )}
                  </div>
                );
              })()}
              {(() => {
                const giaiTrinhCuaLoiNay = viPhamGiaiTrinhList.filter((g) => g.vi_pham_id === v.id);
                const giaiTrinhKtv = giaiTrinhCuaLoiNay.filter((g) => g.nguon === "ktv_qua_api");
                const giaiTrinhGs = giaiTrinhCuaLoiNay.filter((g) => g.nguon !== "ktv_qua_api");
                const renderGiaiTrinhRow = (g: ViPhamGiaiTrinhRow) => {
                  const anh = g.anh_urls ? (JSON.parse(g.anh_urls) as string[]) : [];
                  // nguoi_giai_trinh gio la GS (backend mac dinh = user.email khi GS bo trong, xem
                  // routes/viPham.ts) - phai chay qua formatPersonDisplay nhu moi truong email khac
                  // trong app de ra "Ten (email)" thay vi hien email tho. Voi dong "ktv_qua_api"
                  // (chuoi hien thi co san tu vipham app, khong phai email) formatPersonDisplay khong
                  // khop dir nao nen tra nguyen chuoi goc, an toan.
                  const tenHienThi = formatPersonDisplay(g.nguoi_giai_trinh || g.nguoi_nhap, personDir);
                  return (
                    <div key={g.id} className="text-xs bg-slate-50 rounded-lg p-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap mb-0.5">
                        <span className="font-semibold">{tenHienThi}</span>
                        <span className="text-[var(--ink-400)]">{fmtDate(g.ngay_giai_trinh)}</span>
                      </div>
                      {g.noi_dung_giai_trinh && <div className="text-[var(--ink-600)]">{g.noi_dung_giai_trinh}</div>}
                      {g.ghi_chu && <div className="text-[var(--ink-400)] italic">{g.ghi_chu}</div>}
                      {anh.length > 0 && (
                        <div className="flex gap-1.5 mt-1 flex-wrap">
                          {anh.map((url, i) => (
                            <a key={i} href={url} target="_blank" rel="noreferrer" className="text-[var(--ocean-600)] underline">
                              {tr("Ảnh")} {i + 1}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                };
                return (
                  <div className="mt-2 pt-2 border-t border-[var(--line)] space-y-2">
                    {giaiTrinhCuaLoiNay.length === 0 ? (
                      <div className="text-xs text-[var(--ink-400)] italic">{laKhongLoi ? tr("Không có lỗi — không cần giải trình.") : tr("Chưa có giải trình.")}</div>
                    ) : (
                      <>
                        <div>
                          <div className="flex items-center gap-1.5 mb-1">
                            <Badge tone="ocean">{tr("Giải trình của KTV")}</Badge>
                          </div>
                          {giaiTrinhKtv.length === 0 ? (
                            <div className="text-xs text-[var(--ink-400)] italic">{tr("Chưa có.")}</div>
                          ) : (
                            <div className="space-y-1.5">{giaiTrinhKtv.map(renderGiaiTrinhRow)}</div>
                          )}
                        </div>
                        {giaiTrinhGs.length > 0 && (
                          <div>
                            <div className="flex items-center gap-1.5 mb-1">
                              <Badge tone="gray">{tr("Giải trình của giám sát")}</Badge>
                            </div>
                            <div className="space-y-1.5">{giaiTrinhGs.map(renderGiaiTrinhRow)}</div>
                          </div>
                        )}
                      </>
                    )}
                    {canGiaiTrinhViPham && !laKhongLoi && (
                      <Btn size="sm" variant="ghost" onClick={() => openViPhamGiaiTrinhModal(v.id)}>
                        {tr("Giải trình thay")}</Btn>
                    )}
                    {v.chot_bo_cap_2 !== null && (
                      <div className="pt-2 border-t border-[var(--line)] grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[var(--ink-600)]">
                        <Field label={tr("Chốt lỗi của QC")} value={v.chot_bo_cap_2 ? tr("Đã xác nhận vi phạm") : tr("Không vi phạm")} />
                        <Field label={tr("Người chốt cấp 2")} value={v.nguoi_chot ? formatPersonDisplay(v.nguoi_chot, personDir) : "—"} />
                        <Field label={tr("Ngày chốt cấp 2")} value={fmtDateTime(v.ngay_chot)} />
                      </div>
                    )}
                  </div>
                );
              })()}
            </Card>
          );
        })}
      </div>
    </div>
  );

  const khaoSatContent = (
    <div>
      <KhaoSatOdooCard c={data?.case} />
      {ketQuaGoiList.length === 0 && !coKhaoSatOdoo(data?.case) && <div className="text-sm text-[var(--ink-400)] italic">{tr("Chưa có cuộc gọi khảo sát nào cho ca này.")}</div>}
      <div className="space-y-3">
        {ketQuaGoiList.map((k) => {
          const loaiList = parseLoaiKhaoSat(k.loai_khao_sat);
          return (
            <Card key={k.id} className="p-3">
              <div className="flex items-center justify-between mb-2 flex-wrap gap-1.5">
                <span className="font-semibold text-sm">{k.ket_qua_cuoc_goi ?? "—"}</span>
                <div className="flex items-center gap-1.5">
                  {k.can_goi_lai !== null && <Badge tone={k.can_goi_lai ? "amber" : "gray"}>{k.can_goi_lai ? tr("Cần gọi lại") : tr("Không cần gọi lại")}</Badge>}
                  <span className="text-xs text-[var(--ink-400)]">{fmtDateTime(k.ngay_gio_thuc_hien)}</span>
                </div>
              </div>
              {loaiList.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-2">
                  {loaiList.map((loai) => (
                    <Badge key={loai} tone="ocean">
                      {LOAI_LOI_META[loai]?.short ?? loai}
                    </Badge>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[var(--ink-600)]">
                <Field label={tr("Đối tượng liên hệ")} value={k.doi_tuong_lien_he ?? "—"} />
                <Field label={tr("Người thực hiện")} value={formatPersonDisplay(k.nguoi_thuc_hien, personDir)} />
                {k.ly_do_that_bai && <Field label={tr("Lý do thất bại")} value={k.ly_do_that_bai} />}
                {k.ghi_chu && <Field label={tr("Ghi chú")} value={k.ghi_chu} />}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );

  // CHOT 2026-08-20: badge "X ngay" tren cung tab Ca lap truoc day hien caLap.detection.gapDays -
  // gia tri tinh san o backend theo cong thuc CU "hoan thanh ca nay - hoan thanh ca truoc" (xem
  // gap_days trong caLap.ts, van la nguon duy nhat cho nguong 45 ngay/dieu kien du lieu-lap-hay-khong
  // TOAN HE THONG - KHONG doi o day, pham vi rat rong). Chi doi SO HIEN THI cho khop cong thuc "dung"
  // (tiep nhan ca sau - hoan thanh ca truoc, xem parseFlexibleDbDate/gapDays trong .map ben duoi) -
  // tim lai chinh dong cua ca dang xem trong caLap.lichSu de tinh CUNG 1 cong thuc, fallback ve
  // gapDays cu neu khong tim thay du lieu (vd lichSu rong).
  const currentLichSuIdx = caLap?.lichSu.findIndex((h) => h.id === caseId) ?? -1;
  const currentLichSuRow = currentLichSuIdx >= 0 ? caLap!.lichSu[currentLichSuIdx] : undefined;
  const priorLichSuRow = currentLichSuIdx >= 0 ? caLap!.lichSu[currentLichSuIdx + 1] : undefined;
  const displayGapDays =
    priorLichSuRow?.thoi_gian_hoan_thanh && currentLichSuRow?.thoi_gian_cskh_tiep_nhan
      ? (parseFlexibleDbDate(currentLichSuRow.thoi_gian_cskh_tiep_nhan).getTime() - parseFlexibleDbDate(priorLichSuRow.thoi_gian_hoan_thanh).getTime()) / 86400000
      : caLap?.detection?.gapDays;

  const caLapContent = (
    <div>
      {!caLap?.detection && <div className="text-sm text-[var(--ink-400)] italic">{tr("Không phát hiện ca lặp (cùng serial, hoàn thành trong 45 ngày) cho ca này.")}</div>}
      {caLap?.detection && (
        <>
          <div className="flex items-center justify-between flex-wrap gap-1.5 mb-3 text-sm">
            <span>
              {tr("Ca liền trước:")} <span className="font-mono font-semibold">{caLap.detection.priorId}</span>
              <span className="text-[var(--ink-400)]">  {tr("· hoàn thành")} {fmtDateTime(caLap.detection.priorHt)}</span>
            </span>
            <Badge tone={caLap.detection.gapDays <= 45 ? "coral" : "gray"}>{(displayGapDays ?? caLap.detection.gapDays).toFixed(1)}  {tr("ngày")}</Badge>
          </div>

          {caLap.detection.gapDays <= 45 && lapStatus && (
            <div className="flex items-center gap-2 flex-wrap mb-4">
              <Badge tone={lapStatus.tone}>{lapStatus.label}</Badge>
              <Btn size="sm" variant={canGsLap || canQcLap ? "primary" : "subtle"} onClick={() => setCaLapModalOpen(true)}>
                {canGsLap || canQcLap ? tr("🔒 Xử lý ca lặp") : tr("👁 Xem giải trình lặp")}
              </Btn>
            </div>
          )}

          {/* Danh sach ca lap uu tien len tren, la noi dung chinh cua tab - de nguoi
              dung tien tra cuu chuoi ca lien quan ma khong bi form giai trinh choan
              man hinh (form giai trinh nay chuyen vao Modal rieng, bam nut o tren de mo). */}
          <div>
            <div className="text-xs font-semibold text-[var(--ink-400)] uppercase tracking-wide mb-2">
              {tr("Chuỗi lịch sử theo serial (")}{caLap.lichSu.length}  {tr("ca, mới nhất trên đầu)")}</div>
            <div>
              {caLap.lichSu.map((h, i) => {
                const isCurrent = h.id === caseId;
                const isCompareSelected = h.id === compareId;
                const next = caLap.lichSu[i + 1];
                // CHOT 2026-08-05: "cach ca sau X ngay" = tu luc DONG ca truoc (next, cu hon vi da
                // sap xep DESC theo thoi_gian_cskh_tiep_nhan) den luc MO ca sau (h) - dung y nghia
                // nghiep vu "may lai hong sau bao lau", KHONG phai khoang cach giua 2 lan DONG ca
                // (cong thuc cu). Vd: ca truoc hoan thanh 15/07, ca sau tiep nhan 20/07 -> 5 ngay.
                // Dung parseFlexibleDbDate() dung chung (xem dinh nghia dau file).
                const gapDays =
                  next?.thoi_gian_hoan_thanh && h.thoi_gian_cskh_tiep_nhan
                    ? (parseFlexibleDbDate(h.thoi_gian_cskh_tiep_nhan).getTime() - parseFlexibleDbDate(next.thoi_gian_hoan_thanh).getTime()) / 86400000
                    : null;
                // CHOT 2026-08-07: Show button danh gia lap cho tat ca cac ca trong danh sach (ke ca ca hien tai)
                // ngoai tru ca bi huy bo (huy_bo_at), khong co KTV, hoac ca "Khong hoan thanh XLSC".
                const canEvalThisRow = !h.huy_bo_at && h.ky_thuat_vien && h.tien_do_hoan_thanh !== "Không hoàn thành XLSC";
                // "expanded": bam dong gia goc se dong bang doi chieu, bam dong khac se
                // mo/dong bang doi chieu tai cho (khong dieu huong ca popup). "compact": giu
                // nguyen hanh vi cu - dieu huong ca popup sang ca do (mo o "expanded").
                function handleRowClick() {
                  if (viewMode === "expanded") {
                    if (isCurrent) setCompareId(null);
                    else setCompareId((prev) => (prev === h.id ? null : h.id));
                  } else if (!isCurrent) {
                    onOpenCase(h.id);
                  }
                }
                return (
                  <div key={h.id}>
                    <div
                      onClick={handleRowClick}
                      className={`flex items-start gap-2 py-1.5 px-1.5 -mx-1.5 rounded-lg border cursor-pointer hover:bg-slate-50 ${
                        isCurrent ? "border-[var(--coral-500)] bg-[var(--coral-100)]" : isCompareSelected ? "border-[var(--ocean-500)]" : "border-transparent"
                      }`}
                    >
                      <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${isCurrent ? "bg-[var(--coral-500)]" : "bg-[var(--teal-500)]"}`}></span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">
                            {/* CHOT 2026-08-12: lam noi bat ro rang dong ung voi ca DANG XEM trong
                                popup (truoc chi co border/cham mau nhat, chu he thong bao khong de
                                nhan ra giua danh sach nhieu dong) - them nen mau (xem className cha)
                                + nhan "Ca dang xem" ngay canh gio. */}
                            {isCurrent && <Badge tone="coral">{tr("📍 Ca đang xem")}</Badge>}{" "}
                            {fmtDateTime(h.thoi_gian_hoan_thanh)}
                            {/* Trang thai da chot (neu co) - CHOT 2026-08-05, xem chu thich lichSu
                                phia backend (LEFT JOIN giai_trinh_lap). Chi hien khi co IT NHAT 1
                                ben da chot, tranh "(GS: — QC: —)" ram tren moi dong chua ai xu ly. */}
                            {(h.chot_danh_gia_lap || h.qc_chot) && (
                              <span className="text-[var(--ink-400)] font-normal ml-1">
                                (GS: {h.chot_danh_gia_lap ? CA_LAP_META[h.chot_danh_gia_lap].label : "—"} QC: {h.qc_chot ? CA_LAP_META[h.qc_chot].label : "—"})
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {/* CHOT 2026-08-07: Show button danh gia lap cho tat ca cac ca trong danh sach (ke ca ca hien tai)
                                ngoai tru ca bi huy bo (huy_bo_at), khong co KTV, hoac ca "Khong hoan thanh XLSC". */}
                            {(canGsLap || canQcLap) && (
                              canEvalThisRow ? (
                                <>
                                  <Btn size="sm" variant="subtle" type="button" onClick={(e) => { e.stopPropagation(); setEvalRowCaseId(h.id); }}>
                                    {tr("🔒 Đánh giá lặp")}</Btn>
                                  {/* "Bo qua" nhanh (CHOT 2026-08-05) - luu thang "Bo qua" + "Tinh
                                      luong" cho phan nguoi dung hien co quyen, khong can mo modal.
                                      loading (CHOT 2026-09-14): truoc chi co disabled (mo opacity
                                      40%, khong doi label/spinner) nen QC bam xong tuong nhu khong
                                      phan hoi trong luc cho Promise.all(gs,qc) + refreshCaLapQueries
                                      hoan tat - them spinner + chi hien o DUNG dong vua bam (so
                                      boQuaLap.variables, vi 1 mutation dung chung cho ca danh sach). */}
                                  <Btn
                                    size="sm"
                                    variant="subtle"
                                    type="button"
                                    disabled={boQuaLap.isPending}
                                    loading={boQuaLap.isPending && boQuaLap.variables === h.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      boQuaLap.mutate(h.id);
                                    }}
                                  >
                                    {tr("Bỏ qua")}</Btn>
                                </>
                              ) : (
                                <span className="text-xs text-[var(--ink-400)] italic px-2 py-1 shrink-0">{tr("Không tính lặp")}</span>
                              )
                            )}
                            {h.link_crm && (
                              <a href={h.link_crm} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                                <Btn size="sm" variant="subtle" type="button">
                                  🔗 CRM
                                </Btn>
                              </a>
                            )}
                          </div>
                        </div>
                        <div className="text-xs text-[var(--ink-600)]">
                          {/* CHOT 2026-08-12: "ID {id}" lam noi bat (dam + mau ocean, khop style dung
                              o SearchResultsPopup/DanhSachTongModule) tren MOI dong cua danh sach -
                              chu he thong can de mat thay so ID giua nhieu dong cung mau chu nhat. */}
                          <span className="font-mono font-semibold text-[var(--ocean-600)]">ID {h.id}</span> · {h.ky_thuat_vien ?? "—"}
                          {h.tien_do_hoan_thanh && ` · ${h.tien_do_hoan_thanh}`}
                        </div>
                        {/* Dong rieng (khong gop vao dong ID/KTV/tien do) - xem CachThucXuLyLine o
                            tren, du lieu thuc te la nhat ky dai nen can preview + bam de xem full,
                            khong the gop chung 1 dong dot-separated nhu KTV/tien do (qua dai). */}
                        {h.cach_thuc_xu_ly && <CachThucXuLyLine text={h.cach_thuc_xu_ly} />}
                      </div>
                    </div>
                    {gapDays !== null && <div className="text-[11px] text-[var(--ink-400)] pl-4 pb-1">{tr("↳ cách ca sau")} {gapDays.toFixed(1)}  {tr("ngày")}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );

  const napGasContent = (
    <div>
      {!napGasEligible && (
        <div className="text-xs text-[var(--ink-400)] italic mb-2">{tr("Ca này chưa được CRM đánh dấu \"Nghi ngờ nạp gas\" — vẫn có thể đánh giá thủ công bên dưới nếu cần.")}</div>
      )}
      {canNapGas && napGasLocked && (
        <div className="text-xs text-[var(--coral-500)] italic mb-2">
          {tr("🔒 Đã quá")} {NAP_GAS_LOCK_DAYS}  {tr("ngày kể từ khi hoàn thành — khóa chốt đánh giá nạp gas.")}</div>
      )}
      {canNapGas && !napGasLocked ? (
        <Card className="p-3 space-y-2">
          <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Đánh giá nạp gas")}</label>
          <Select
            value={effectiveNapGasDanhGia}
            onChange={(v) => setNapGasForm({ ...napGasForm, danh_gia_nap_gas: v })}
            className="w-full"
            options={[{ value: "", label: tr("— Chọn đánh giá —") }, ...NAP_GAS_DANH_GIA_KEYS.map((k) => ({ value: k, label: NAP_GAS_DANH_GIA_META[k].label }))]}
          />
          <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Phí dịch vụ")}</label>
          <Select
            value={effectiveNapGasPhiDichVu}
            onChange={(v) => setNapGasForm({ ...napGasForm, phi_dich_vu: v })}
            className="w-full"
            options={[{ value: "", label: tr("— Chọn phí dịch vụ —") }, ...NAP_GAS_PHI_DICH_VU_KEYS.map((k) => ({ value: k, label: NAP_GAS_PHI_DICH_VU_META[k].label }))]}
          />
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <Btn
              size="sm"
              onClick={() => saveNapGas.mutate()}
              disabled={!effectiveNapGasDanhGia || !effectiveNapGasPhiDichVu || saveNapGas.isPending}
            >
              {saveNapGas.isPending ? tr("Đang lưu…") : napGasDanhGia ? tr("🔒 Chốt lại đánh giá") : tr("🔒 Chốt đánh giá")}
            </Btn>
            {napGasDanhGia && (
              <span className="text-xs text-[var(--ink-400)]">
                {formatPersonDisplay(napGasDanhGia.nguoi_chot, personDir)} · {fmtDateTime(napGasDanhGia.ngay_chot)}
              </span>
            )}
          </div>
        </Card>
      ) : (
        <div className="text-xs flex flex-wrap items-center gap-1.5">
          {napGasDanhGia ? (
            <>
              <Badge tone="ocean">{NAP_GAS_DANH_GIA_META[napGasDanhGia.danh_gia_nap_gas].label}</Badge>
              <span className="text-[var(--ink-400)]">{tr("Phí dịch vụ:")} {NAP_GAS_PHI_DICH_VU_META[napGasDanhGia.phi_dich_vu].label}</span>
              <span className="text-[var(--ink-400)]">
                · {formatPersonDisplay(napGasDanhGia.nguoi_chot, personDir)} · {fmtDateTime(napGasDanhGia.ngay_chot)}
              </span>
            </>
          ) : (
            <span className="text-[var(--ink-400)] italic">{tr("Chưa có đánh giá nạp gas.")}</span>
          )}
        </div>
      )}
    </div>
  );

  // Tab PO dat hang / QC thuc te tra cuu du lieu Google Sheet (hooks/usePurchaseWarrantyData.ts + lib/purchaseWarrantyMatch.ts) -
  // dung chung 1 banner dong bo (CacheBanner). 3 nguon AppSheet mua hang / bao hanh / thieu hang da bo khoi chi tiet ca (2026-11-12).
  function statusWordTone(text: string): BadgeTone {
    const t = text.toLowerCase();
    if (t.includes("hoàn thành") || t.includes("xong") || t.includes("đã xử lý")) return "teal";
    if (t.includes("từ chối") || t.includes("hủy")) return "coral";
    if (t.includes("đang")) return "amber";
    return "gray";
  }
  function qcKetQuaTone(ketQua: string): BadgeTone {
    if (ketQua.toLowerCase().includes("không đạt")) return "coral";
    if (ketQua.toLowerCase().includes("đạt")) return "teal";
    return "gray";
  }

  const purchaseSyncBanner = purchaseSyncedAt ? (
    <CacheBanner cachedAt={purchaseSyncedAt} onSync={refreshPurchaseData} isSyncing={purchaseRefreshing} />
  ) : (
    <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg bg-slate-100 text-xs text-[var(--ink-600)]">
      <LoadingInline />  {tr("Đang đồng bộ dữ liệu mua hàng/bảo hành/QC từ Google Sheet lần đầu…")}</div>
  );

  // Khoi "He Dat mua linh kien" (linh-kien-app) dau tab Mua hang/Thieu hang - nguon AppSheet ben duoi
  // giu nguyen (chot 2026-09-30: 2 nguon song song).
  const lkStatusLine = lkLoading ? (
    <div className="flex items-center gap-2 text-xs text-[var(--ink-500)]">
      <LoadingInline />  {tr("Đang tải từ hệ Đặt mua linh kiện…")}</div>
  ) : lkTimeline && !lkTimeline.configured ? (
    <div className="text-xs text-[var(--ink-400)] italic">{tr("Chưa cấu hình kết nối hệ Đặt mua linh kiện.")}</div>
  ) : lkTimeline && !lkTimeline.ok ? (
    <div className="text-xs text-red-600 italic">{tr("Không tải được dữ liệu từ hệ Đặt mua linh kiện (")}{lkTimeline.error}).</div>
  ) : null;
  const lkOrdersBlock = (
    <div className="mb-4">
      <div className="text-xs font-semibold text-[var(--ink-500)] mb-2">{tr("Hệ Đặt mua linh kiện")}</div>
      {lkStatusLine}
      {!lkLoading && lkTimeline?.ok && lkOrders.length === 0 && <div className="text-sm text-[var(--ink-400)] italic">{tr("Không có đơn nào gắn với ca này.")}</div>}
      {/* Thiet ke lai 2026-11-13: luong dat -> giao ngang + don huy thu gon (components/MuaHangPanel.tsx). */}
      <MuaHangDonList orders={lkOrders} />
    </div>
  );
  const lkThieuBlock = (
    <div className="mb-4">
      <div className="text-xs font-semibold text-[var(--ink-500)] mb-2">{tr("Hệ Đặt mua linh kiện")}</div>
      {lkStatusLine}
      {!lkLoading && lkTimeline?.ok && lkThieuTickets.length === 0 && (
        <div className="text-sm text-[var(--ink-400)] italic">
          {lkThieuCount > 0
            ? tr("Có yêu cầu thiếu linh kiện (xem mốc trong Tiến trình chung) — hệ Đặt mua LK chưa trả chi tiết lý do/ngày hàng về.")
            : tr("Không có yêu cầu thiếu linh kiện nào.")}
        </div>
      )}
      {/* Thiet ke lai 2026-11-13: luong ngang tung ticket + thu gon ticket huy (components/ThieuHangPanel.tsx). */}
      <ThieuHangTicketList items={lkThieuTickets} />
    </div>
  );

  const muaHangContent = (
    <div>
      {lkOrdersBlock}
    </div>
  );

  const loiLinhKienContent = (
    <>
      {!anTruong.has("Thông số nước") && <ThongSoNuocStrip c={data?.case} />}
      <LoiLinhKienPanel parts={linhKienLoiList} orders={donBaoHanhOdooList} />
    </>
  );
  const lichHenContent = <LichHenPanel items={lichHenList} />;
  const yeuCauHuyContent = <CancelRequestPanel items={yeuCauHuyList} />;

  // Dung chung cho ca goc + cot ca doi chieu (2026-10-08) - moi ben truyen du lieu cua chinh ca do.
  // hienBanner (2026-10-30): banner dong bo mua hang/bao hanh chi hien 1 lan tren man hinh - an o day khi cot phai (expanded)
  // dang mo 1 tab cung nguon da co banner, va luon an o cot ca doi chieu.
  // Don bao hanh Odoo cua 1 ca (the "Gửi BH" trong Thong tin xu ly) - nguon AppSheet cu da bo (chu he thong 2026-11-12).
  function renderBaoHanh(parts: ReturnType<typeof parseLinhKienLoi>, orders: DonBaoHanhOdooRow[]) {
    if (!orders.length) return <div className="text-sm text-[var(--ink-400)] italic">{tr("Không tìm thấy đơn bảo hành liên quan đến ca này.")}</div>;
    return (
      <div>
        <div className="text-xs font-semibold text-[var(--ink-500)] mb-2">{tr("Nguồn Odoo (")}{orders.length}{tr(") — chi tiết theo linh kiện ở mục \"Lỗi\"")}</div>
        <DonBaoHanhOdooList parts={parts} orders={orders} />
      </div>
    );
  }
  const baoHanhContent = renderBaoHanh(linhKienLoiList, donBaoHanhOdooList);

  // Tab "Bảo hành" (2026-11-06 vong 2, cung khuon tab "Mua hàng"): App Gửi bảo hành (suachua, luong quy trinh tung don).
  // Don Odoo van o Thong tin case > Gửi BH. Nguon AppSheet bao hanh cu da bo (2026-11-12).
  const baoHanhAppContent = <SuaChuaPanel data={scTimeline} isLoading={scLoading} />;

  // Cot doi chieu (Phan 1) - thuan tham khao, khong nut hanh dong, chi hien khi co compareId.
  const compareContent = compareId && (
    <>
      <div className="flex items-start justify-between gap-2 mb-3">
        {/* Ticker trang thai + Link CRM nhu tieu de ca goc (2026-10-08) - cung du lieu GET /cases/:id. */}
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <div className="text-xs font-semibold text-[var(--ocean-600)] uppercase tracking-wide">{tr("Ca đối chiếu:")} {compareId}</div>
          {compareC && caseStatusBadge(compareC)}
          {compareC && mucDoBadge(compareC.muc_do)}
          {compareC && soLuongAnhBadge(compareC)}
          {compareC && khongHaiLongBadge(compareC)}
          {compareC &&
            computeCaseTickers(compareC, compareData?.giaiTrinh ?? [], compareData?.viPham ?? [], activeLyDo, compareData?.caLap).map((t, i) => (
              <Badge key={i} tone={t.tone}>
                {t.label}
              </Badge>
            ))}
          {compareC?.link_crm && (
            <a href={compareC.link_crm} target="_blank" rel="noreferrer">
              <Btn size="sm" variant="subtle" type="button">
                🔗 Link CRM
              </Btn>
            </a>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCompareId(null)}
          className="focus-ring w-6 h-6 rounded hover:bg-slate-100 text-[var(--ink-400)] text-xs shrink-0"
        >
          ✕
        </button>
      </div>
      {!compareC && <LoadingInline />}
      {compareC && (
        <>
          {renderCaseFieldsGrid(
            compareC,
            compareData?.caLap.serialBlacklisted ? <Badge tone="gray">{tr("🚫 Đã blacklist")}</Badge> : undefined,
            compareData?.caLap.serialBlacklisted,
            undefined,
            compareData?.caLap.lichSu.length ? () => setSerialHistorySource("compare") : undefined,
            {
              active: compareXuLyTab,
              onChange: setCompareXuLyTab,
              layout: caseInfoLayout,
              onLayoutChange: changeCaseInfoLayout,
              an: anTruong,
              onAnChange: changeAnTruong,
              cardRef: compareCardRef,
              countLoi: compareLoiList.length,
              countBaoHanh: compareOrders.length,
              countLichHen: compareLichHenList.length,
              countYeuCauHuy: compareYeuCauHuyList.length,
              panels: {
                "loi-linh-kien": (
                  <>
                    {!anTruong.has("Thông số nước") && <ThongSoNuocStrip c={compareC} />}
                    <LoiLinhKienPanel parts={compareLoiList} orders={compareOrders} />
                  </>
                ),
                "bao-hanh": renderBaoHanh(compareLoiList, compareOrders),
                "lich-hen": <LichHenPanel items={compareLichHenList} />,
                "yeu-cau-huy": <CancelRequestPanel items={compareYeuCauHuyList} />,
              },
            },
            compareData?.lada,
          )}
        </>
      )}
    </>
  );

  // Noi dung "Thong tin khach hang" - o "expanded" la 1 cot ghim ben trai (luon hien), o "compact"
  // la 1 tab nhu ban thiet ke cu. Banner cache chi hien O DAY (trong noi dung) khi "compact" - ban
  // "expanded" hien gon hon ngay trong thanh tieu de (xem headerBar) vi tren do con nhieu cho trong.
  const infoContent = c && (
    <>
      {/* 2026-10-09: trang thai / muc do / huy ca chuyen len thanh tieu de (headerBar); "+ Thêm giải trình" chi con o tab GT ton. */}
      {viewMode === "compact" && isFromCache && entry && (
        <CacheBanner cachedAt={entry.cachedAt} onSync={() => syncCaseMutation.mutate()} isSyncing={syncCaseMutation.isPending} />
      )}

      {/* 2026-12-05: khieu nai tu App Khieu nai - chi hien khi ca co khieu nai, mo ca tu xin ket qua moi nhat. */}
      <KhieuNaiCaPanel caseId={String(c.id)} />

      {renderCaseFieldsGrid(
        c,
        caLap?.serialBlacklisted ? (
          <Badge tone="gray">{tr("🚫 Đã blacklist")}</Badge>
        ) : (
          c.seri_san_pham &&
          (canGsLap || canQcLap) && (
            <button
              type="button"
              onClick={() => setBlacklistConfirmOpen(true)}
              className="text-xs font-bold text-white bg-[var(--coral-500)] rounded-full px-3 py-1 shadow-sm hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              ➕ Blacklist
            </button>
          )
        ),
        caLap?.serialBlacklisted,
        !!currentUser?.vai_tro && KTV_PHONE_EDIT_ROLES.includes(currentUser.vai_tro),
        caLap?.lichSu.length ? () => setSerialHistorySource("root") : undefined,
        {
          active: xuLyTab,
          onChange: setXuLyTab,
          layout: caseInfoLayout,
          onLayoutChange: changeCaseInfoLayout,
          an: anTruong,
          onAnChange: changeAnTruong,
          cardRef: xuLyCardRef,
          countLoi: linhKienLoiList.length,
          countBaoHanh: donBaoHanhOdooList.length,
          countLichHen: lichHenList.length,
          countYeuCauHuy: yeuCauHuyList.length,
          panels: {
            "loi-linh-kien": loiLinhKienContent,
            "bao-hanh": baoHanhContent,
            "lich-hen": lichHenContent,
            "yeu-cau-huy": yeuCauHuyContent,
          },
        },
        data?.lada,
      )}
    </>
  );

  // Tiến trinh chung tro toi "loi-linh-kien"/"bao-hanh"/"lich-hen"/"yeu-cau-huy" (nay la tab con trong
  // the Thong tin xu ly): mo dung tab con + cuon toi the; compact phai chuyen ve tab "info" truoc vi
  // the nam trong do.
  function jumpToTab(key: string) {
    if (key === "co-ban" || key === "loi-linh-kien" || key === "bao-hanh" || key === "lich-hen" || key === "yeu-cau-huy") {
      setXuLyTab(key);
      if (viewMode === "compact") onTabChange("info");
      // Kieu 3 xep doc -> cuon toi dung phan (data-sec); Kieu 1/2 -> cuon toi dau the.
      setTimeout(() => {
        const card = xuLyCardRef.current;
        (card?.querySelector(`[data-sec="${key}"]`) ?? card)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
      return;
    }
    onTabChange(key);
  }

  const thieuHangContent = (
    <div>
      {lkThieuBlock}
    </div>
  );

  const poDatHangContent = (
    <div>
      {purchaseSyncBanner}
      {!purchaseSyncing && poTabPo.length === 0 && (
        <div className="text-sm text-[var(--ink-400)] italic">{tr("Không tìm thấy PO đặt hàng liên quan đến ca này.")}</div>
      )}
      <PoDatHangList rows={poTabPo} onXemDayDu={(title, raw) => setDetailModalRow({ title, raw })} lienQuan={(r) => lyDoPoLienQuan(r, c?.id, maDatHangCuaCa)} />
    </div>
  );

  const qcThucTeContent = (
    <div>
      {purchaseSyncBanner}
      {!purchaseSyncing && qcThucTeMatched.length === 0 && (
        <div className="text-sm text-[var(--ink-400)] italic">{tr("Không tìm thấy kết quả QC thực tế liên quan đến ca này.")}</div>
      )}
      <div className="space-y-3">
        {qcThucTeMatched.map((r, i) => (
          <Card key={`${r.idCrm}-${i}`} className="p-3">
            <div className="flex items-center justify-between mb-2 flex-wrap gap-1.5">
              <span className="font-semibold text-sm">{r.tenKtv || tr("(chưa rõ KTV)")}</span>
              {r.ketQua && <Badge tone={qcKetQuaTone(r.ketQua)}>{r.ketQua}</Badge>}
            </div>
            <div className="text-xs text-[var(--ink-400)] font-mono mb-2">{r.idCrm}</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[var(--ink-600)]">
              <Field label={tr("Ngày KTV đóng ca")} value={r.ngayKtvDongCa || "—"} />
              <Field label={tr("Số lượng lỗi")} value={r.soLuongLoi || "—"} />
              <Field label={tr("Điểm chuẩn / trừ / thực")} value={`${r.diemTieuChuan || "—"} / ${r.diemTru || "—"} / ${r.diemThuc || "—"}`} />
              <Field label={tr("Ngày đánh giá")} value={r.ngayDanhGia || "—"} />
              <Field label={tr("Người đánh giá")} value={r.nguoiDanhGia || "—"} />
              {r.danhGiaLoi && <Field label={tr("Đánh giá lỗi báo cáo CRM")} value={r.danhGiaLoi} />}
              {r.chiTietDanhGia && <Field label={tr("Chi tiết đánh giá lỗi báo cáo CRM")} value={r.chiTietDanhGia} />}
              {r.ghiChu && <Field label={tr("Ghi chú")} value={r.ghiChu} />}
            </div>
            <div className="flex justify-end mt-2">
              <Btn size="sm" variant="ghost" onClick={() => setDetailModalRow({ title: tr("QC thực tế {0}", r.idCrm), raw: parseRawRow(r) })}>
                {tr("🔍 Xem đầy đủ")}</Btn>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );

  const canWriteTranhChapForCase = !!(currentUser && canWriteTranhChap(currentUser, c?.khu_vuc ?? null));
  // "Cho xac nhan AI" (nghi_ngo_tranh_chap = 2) ngay trong the chi tiet ca (CHOT 2026-08-22) - khop
  // dung dieu kien TRANH_CHAP_AI_CHO_XAC_NHAN + "NOT EXISTS tien_trinh" ben backend (list rong nghia
  // la chua tung tao tien trinh nao).
  const aiChoXacNhan = !!(c && c.nghi_ngo_tranh_chap === 2 && tienTrinhListForCase.length === 0);
  const canConfirmAiForCase = !!(currentUser && canConfirmAiTranhChap(currentUser, c?.khu_vuc ?? null));

  const tranhChapContent = (
    <div className="space-y-4">
      {tienTrinhListForCase.length === 0 && (
        <div className="text-sm text-[var(--ink-400)] italic">
          {aiChoXacNhan
            ? tr("AI phát hiện ca này có khả năng là tranh chấp, đang chờ xác nhận.")
            : tranhChapEligible
              ? tr("Ca này chưa có tiến trình xử lý tranh chấp nào.")
              : tr("Ca này chưa được CRM đánh dấu nghi ngờ tranh chấp — vẫn có thể tạo yêu cầu xử lý thủ công bên dưới nếu cần.")}
        </div>
      )}
      {(aiChoXacNhan || (canTiepNhanTranhChapMoi && canWriteTranhChapForCase)) && (
        <div className="flex justify-end gap-2">
          {aiChoXacNhan && canConfirmAiForCase && (
            <>
              <Btn size="sm" variant="success" disabled={xacNhanAiCaseDetail.isPending} onClick={() => xacNhanAiCaseDetail.mutate("dung")}>
                {tr("Đúng là tranh chấp")}</Btn>
              <Btn size="sm" variant="ghost" disabled={xacNhanAiCaseDetail.isPending} onClick={() => xacNhanAiCaseDetail.mutate("khong_phai")}>
                {tr("Không phải tranh chấp")}</Btn>
            </>
          )}
          {canTiepNhanTranhChapMoi && canWriteTranhChapForCase && (
            <Btn size="sm" onClick={() => setTiepNhanTranhChapOpen(true)}>
              {tr("+ Tạo yêu cầu giải quyết tranh chấp, khiếu nại")}</Btn>
          )}
        </div>
      )}
      {tienTrinhListForCase.map((tt) => (
        <TienTrinhPanel
          key={tt.tienTrinh.id}
          id={tt.tienTrinh.id}
          detail={tt}
          giaiTrinhNguoiGiaiTrinh={giaiTrinhNguoiGiaiTrinhEmails}
          currentUser={currentUser}
          phanLoaiOptions={phanLoaiOptions?.rows.filter((r) => r.bat_tat) ?? []}
          ketQuaOptions={ketQuaOptions?.rows.filter((r) => r.bat_tat) ?? []}
          lyDoTonOptions={lyDoTonOptions?.rows.filter((r) => r.bat_tat) ?? []}
        />
      ))}
    </div>
  );

  const nskxTab: TabItem[] = laCaNskx ? [{ key: "nskx", label: "NSKX" }] : [];
  const fullTabsList: TabItem[] =
    viewMode === "compact"
      ? [
          { key: "info", label: tr("Thông tin") },
          { key: "tien-trinh-chung", label: tr("Tiến trình chung"), count: tienTrinhChungEvents.length },
          ...nskxTab,
          { key: "giai-trinh", label: tr("GT tồn"), count: giaiTrinhList.length },
          { key: "bien-ban-hop", label: tr("Biên bản họp"), count: bienBanHopList.length },
          { key: "vi-pham", label: tr("Vi phạm"), count: viPhamList.length },
          { key: "khao-sat", label: tr("Khảo sát"), count: ketQuaGoiList.length + (coKhaoSatOdoo(data?.case) ? 1 : 0) },
          { key: "ca-lap", label: tr("Ca lặp"), count: caLap?.detection ? 1 : 0 },
          { key: "nap-gas", label: tr("Nạp gas"), count: napGasDanhGia ? 1 : 0 },
          { key: "bao-hanh-app", label: tr("Bảo hành"), count: scDonList.length },
          { key: "mua-hang", label: tr("Mua hàng"), count: lkOrders.length },
          { key: "thieu-hang", label: tr("Thiếu hàng"), count: lkThieuCount },
          { key: "po-dat-hang", label: tr("PO đặt hàng"), count: poTabPo.length },
          { key: "qc-thuc-te", label: tr("QC thực tế"), count: qcThucTeMatched.length },
          { key: "tranh-chap", label: tr("Tranh chấp"), count: tienTrinhListForCase.length },
          { key: "luong-mail", label: tr("Đổi trả"), count: mailTimeline?.thu.length ?? 0 },
        ]
      : [
          { key: "tien-trinh-chung", label: tr("Tiến trình chung"), count: tienTrinhChungEvents.length },
          ...nskxTab,
          { key: "giai-trinh", label: tr("GT tồn"), count: giaiTrinhList.length },
          { key: "bien-ban-hop", label: tr("Biên bản họp"), count: bienBanHopList.length },
          { key: "vi-pham", label: tr("Vi phạm"), count: viPhamList.length },
          { key: "khao-sat", label: tr("Khảo sát"), count: ketQuaGoiList.length + (coKhaoSatOdoo(data?.case) ? 1 : 0) },
          { key: "ca-lap", label: tr("Ca lặp"), count: caLap?.detection ? 1 : 0 },
          { key: "nap-gas", label: tr("Nạp gas"), count: napGasDanhGia ? 1 : 0 },
          { key: "bao-hanh-app", label: tr("Bảo hành"), count: scDonList.length },
          { key: "mua-hang", label: tr("Mua hàng"), count: lkOrders.length },
          { key: "thieu-hang", label: tr("Thiếu hàng"), count: lkThieuCount },
          { key: "po-dat-hang", label: tr("PO đặt hàng"), count: poTabPo.length },
          { key: "qc-thuc-te", label: tr("QC thực tế"), count: qcThucTeMatched.length },
          { key: "tranh-chap", label: tr("Tranh chấp"), count: tienTrinhListForCase.length },
          { key: "luong-mail", label: tr("Đổi trả"), count: mailTimeline?.thu.length ?? 0 },
        ];

  // "info"/"giai-trinh" la 2 tab loi luon hien; tab dang active cung luon hien (khong tu bien mat
  // khoi thanh khi dang xem no du no dang rong) - phan con lai chi an neu count === 0.
  const CORE_TAB_KEYS = new Set(["info", "nskx", "tien-trinh-chung", "giai-trinh"]);
  const emptyTabKeys = new Set(fullTabsList.filter((t) => !CORE_TAB_KEYS.has(t.key) && t.key !== tab && !t.count).map((t) => t.key));
  const tabsList = showAllTabs ? fullTabsList : fullTabsList.filter((t) => !emptyTabKeys.has(t.key));

  // 2026-11-13 (tiet kiem cho trong): nut "Xem thêm N tab trống" nam CUNG HANG thanh tab, khong con 1 hang rieng phia tren.
  const tabsBar = (
    <Tabs
      active={tab}
      onChange={onTabChange}
      tabs={tabsList}
      extra={
        emptyTabKeys.size > 0 ? (
          <button
            type="button"
            onClick={() => setShowAllTabs((v) => !v)}
            className="focus-ring text-xs font-semibold text-[var(--ocean-600)] hover:underline whitespace-nowrap"
          >
            {showAllTabs ? tr("Thu gọn ▲") : tr("+{0} tab trống ▾", emptyTabKeys.size)}
          </button>
        ) : undefined
      }
    />
  );

  const viewModeToggle = (
    <div className="hidden md:flex items-center rounded-lg border border-[var(--line)] overflow-hidden text-xs font-semibold shrink-0">
      <button
        type="button"
        onClick={() => onViewModeChange("compact")}
        className={`px-2.5 py-1.5 ${viewMode === "compact" ? "bg-[var(--ocean-500)] text-white" : "text-[var(--ink-400)] hover:bg-slate-50"}`}
      >
        {tr("Ngắn gọn")}</button>
      <button
        type="button"
        onClick={() => onViewModeChange("expanded")}
        className={`px-2.5 py-1.5 ${viewMode === "expanded" ? "bg-[var(--ocean-500)] text-white" : "text-[var(--ink-400)] hover:bg-slate-50"}`}
      >
        {tr("Mở rộng")}</button>
    </div>
  );

  // Chon giao dien v1 (tab cu) / v2 (8 buoc) - hien ca tren dien thoai, luu rieng may.
  const giaoDienToggle = KHUNG_MOI ? (
    <ONhom<GiaoDienCt>
      nho
      ariaLabel={tr("Giao diện chi tiết ca")}
      value={giaoDienCt}
      onChange={changeGiaoDienCt}
      options={[
        { value: "v1", label: "v1", title: tr("Giao diện cũ (các tab)") },
        { value: "v2", label: "v2", title: tr("Giao diện 8 bước quy trình") },
      ]}
    />
  ) : (
    <div className="flex items-center rounded-lg border border-[var(--line)] overflow-hidden text-xs font-semibold shrink-0" role="group" aria-label={tr("Giao diện chi tiết ca")}>
      {(["v1", "v2"] as GiaoDienCt[]).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => changeGiaoDienCt(v)}
          aria-pressed={giaoDienCt === v}
          title={v === "v2" ? tr("Giao diện 8 bước quy trình") : tr("Giao diện cũ (các tab)")}
          className={`px-2.5 py-1.5 ${giaoDienCt === v ? "bg-[var(--ocean-500)] text-white" : "text-[var(--ink-400)] hover:bg-slate-50"}`}
        >
          {v}
        </button>
      ))}
    </div>
  );

  // ===== Giao dien v2: noi dung tung buoc = DUNG LAI khoi cua v1 (khong chep logic) =====
  const phieuXuatKhoContent = (
    <div className="space-y-2">
      {lkOrders.filter((o) => o.phieu_xuat_kho.length > 0 || o.timeline.some((e) => e.source === "phieu_xuat_kho")).length === 0 ? (
        <div className="text-sm text-[var(--ink-400)] italic">{tr("Chưa có phiếu xuất kho cho ca này.")}</div>
      ) : (
        lkOrders
          .filter((o) => o.phieu_xuat_kho.length > 0 || o.timeline.some((e) => e.source === "phieu_xuat_kho"))
          .map((o) => (
            <div key={o.order_id} className="rounded-xl bg-[var(--surface-100)] px-3 py-2 text-sm">
              <div className="font-semibold">
                {o.order_id} · {o.ma_lk}
                {o.ten_lk ? ` — ${o.ten_lk}` : ""}
              </div>
              <div className="text-xs text-[var(--ink-500)] mt-0.5">
                {o.phieu_xuat_kho.map((p) => p.ma_xuat_kho).join(", ") || tr("Chưa có mã phiếu")}
                {o.nguoi_nhan_hang_ten || o.nguoi_nhan_hang ? ` · ${tr("Người nhận")}: ${o.nguoi_nhan_hang_ten ?? o.nguoi_nhan_hang}` : ""}
              </div>
              {o.timeline
                .filter((e) => e.source === "phieu_xuat_kho")
                .map((e, i) => (
                  <div key={i} className="text-xs text-[var(--ink-700)] mt-0.5">
                    {fmtDateTime(e.at)} · {e.event}
                    {e.actor_name || e.actor ? ` · ${e.actor_name ?? e.actor}` : ""}
                  </div>
                ))}
            </div>
          ))
      )}
    </div>
  );
  const khoiTheoBuoc: Record<number, KhoiNoiDung[]> = {
    1: [
      { key: "info", tieuDe: tr("Thông tin case"), cu: tr("cột Thông tin (Cơ bản · Xử lý · Bổ sung · Lỗi · Gửi BH · Lịch hẹn · Xin hủy)"), node: infoContent },
      { key: "yeu-cau-huy", tieuDe: tr("Xin hủy"), cu: tr("tab con Xin hủy"), node: yeuCauHuyContent, dem: yeuCauHuyList.length },
    ],
    2: [{ key: "lich-hen", tieuDe: tr("Lịch hẹn"), cu: tr("tab con Lịch hẹn"), node: lichHenContent, dem: lichHenList.length }],
    3: [
      { key: "mua-hang", tieuDe: tr("Đơn linh kiện"), cu: tr("tab Mua hàng"), node: muaHangContent, dem: lkOrders.length },
      { key: "loi-linh-kien", tieuDe: tr("Lỗi linh kiện"), cu: tr("tab con Lỗi"), node: loiLinhKienContent, dem: linhKienLoiList.length },
    ],
    4: [
      { key: "thieu-hang", tieuDe: tr("Thiếu hàng"), cu: tr("tab Thiếu hàng"), node: thieuHangContent, dem: lkThieuCount },
      { key: "po-dat-hang", tieuDe: tr("PO đặt hàng"), cu: tr("tab PO đặt hàng"), node: poDatHangContent, dem: poTabPo.length },
    ],
    5: [{ key: "phieu-xuat-kho", tieuDe: tr("Phiếu xuất kho"), cu: tr("tab Mua hàng"), node: phieuXuatKhoContent }],
    6: [
      ...(giaiTrinhContent ? [{ key: "giai-trinh", tieuDe: tr("Giải trình tồn"), cu: tr("tab GT tồn"), node: giaiTrinhContent, dem: giaiTrinhList.length }] : []),
      { key: "bien-ban-hop", tieuDe: tr("Biên bản họp"), cu: tr("tab Biên bản họp"), node: bienBanHopContent, dem: bienBanHopList.length },
      { key: "qc-thuc-te", tieuDe: tr("QC thực tế"), cu: tr("tab QC thực tế"), node: qcThucTeContent, dem: qcThucTeMatched.length },
    ],
    7: [{ key: "bao-hanh-app", tieuDe: tr("Gửi xác / bảo hành (App Bảo hành đổi trả)"), cu: tr("tab Bảo hành"), node: baoHanhAppContent, dem: scDonList.length }],
    8: [
      { key: "bao-hanh-app-8", tieuDe: tr("Kho / Admin BH nhận xác"), cu: tr("tab Bảo hành"), node: baoHanhAppContent, dem: scDonList.length },
      { key: "gui-bh-odoo", tieuDe: tr("Gửi BH (Odoo)"), cu: tr("tab con Gửi BH"), node: baoHanhContent },
    ],
  };
  const TAB_PHU_V2 = new Set(["tien-trinh-chung", "nskx", "vi-pham", "khao-sat", "ca-lap", "nap-gas", "tranh-chap", "luong-mail"]);
  const noiDungTabPhuV2 = (key: string) => {
    // v2 da co dai 8 buoc + luoi the buoc o tren -> tab Tien trinh chung KHONG lap lai luong 8 buoc (2026-11-28, chu he thong).
    if (key === "tien-trinh-chung")
      return <TienTrinhChung v2 events={tienTrinhChungEvents} luongTong={luongTongCa} summaryItems={summaryItems} personDir={personDir} onJump={jumpToTab} />;
    if (key === "nskx") return laCaNskx && c ? <NskxPanel caseId={c.id} linhKienLoi={c.linh_kien_loi} /> : null;
    if (key === "vi-pham") return viPhamContent;
    if (key === "khao-sat") return khaoSatContent;
    if (key === "ca-lap") return caLapContent;
    if (key === "nap-gas") return napGasContent;
    if (key === "tranh-chap") return tranhChapContent;
    if (key === "luong-mail") return c ? <LuongMailPanel caseId={c.id} khuVuc={c.khu_vuc} onOpenCase={onOpenCase} /> : null;
    return null;
  };
  const hanhDongV2 = (
    <>
      {canGiaiTrinh && c && (
        <Btn size="sm" onClick={openGiaiTrinhModal}>
          {tr("+ Thêm giải trình")}
        </Btn>
      )}
      {canTaoViPhamThuCong && (
        <Btn size="sm" variant="subtle" onClick={() => setManualViPhamOpen(true)}>
          {tr("+ Tạo vi phạm thủ công")}
        </Btn>
      )}
    </>
  );

  // Ticker "nhom van de" gan sau ma ca - de nhin luot biet ca dang thuoc nhom nao (tong ton chua
  // giai trinh, lo ke hoach, ca lap can xu ly, vi pham cho khao sat...) ma khong can mo tung tab.
  const tickers = c ? computeCaseTickers(c, giaiTrinhList, viPhamList, activeLyDo, caLap) : [];

  // Thanh tieu de dung chung cho ca 2 che do - rieng banner cache RUT GON (chi 1 dong "gio +
  // nut dong bo") chi hien khi "expanded" (khoang trong giua tieu de va nut dong/mo rong o ban
  // nay rat rong, con "compact" da co CacheBanner day du trong noi dung nen khong lap lai o day).
  const headerBar = (
    // Dien thoai: cum nut phai (v1/v2 + dong) ghim goc tren phai -> tieu de + nut dong cung 1 dong (2026-11-28).
    <div className={`relative flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4 border-b border-[var(--line)] shrink-0 flex-wrap${KHUNG_MOI ? " ct-dau" : ""}`}>
      <div className="flex items-center gap-2 min-w-0 flex-wrap">
        {canGoBack && (
          <>
            <Btn size="sm" variant="ghost" type="button" onClick={onBack}>
              {tr("← Quay lại")}</Btn>
            <Btn size="sm" variant="ghost" type="button" onClick={onBackToRoot}>
              {tr("⏮ Về ca")} {rootCaseId}
            </Btn>
          </>
        )}
        <h3 className="font-display font-bold text-[var(--ink-900)] truncate max-md:w-full max-md:pr-[96px]">{tr("Chi tiết ca")} {caseId}</h3>
        {c && caseStatusBadge(c)}
        {c && mucDoBadge(c.muc_do)}
        {c && soLuongAnhBadge(c)}
        {c && khongHaiLongBadge(c)}
        {c?.huy_bo_at && (
          <Badge tone="gray" solid>
            {tr("🚫 Đã hủy")}{c.huy_bo_ly_do ? `: ${c.huy_bo_ly_do}` : ""}
          </Badge>
        )}
        {tickers.map((t, i) => (
          <Badge key={i} tone={t.tone}>
            {t.label}
          </Badge>
        ))}
        {/* GĐ3 (v1.709): khung mới -> Link CRM / Hủy ca / Đồng bộ lại nằm ở thanh việc đáy popup */}
        {!KHUNG_MOI && c?.link_crm && (
          <a href={c.link_crm} target="_blank" rel="noreferrer">
            <Btn size="sm" variant="subtle" type="button">
              🔗 Link CRM
            </Btn>
          </a>
        )}
        {!KHUNG_MOI &&
          c &&
          canHuyCa &&
          (c.huy_bo_at ? (
            <Btn size="sm" variant="ghost" onClick={() => boHuyCa.mutate()} disabled={boHuyCa.isPending}>
              {boHuyCa.isPending ? tr("Đang bỏ hủy…") : tr("Bỏ hủy ca")}
            </Btn>
          ) : (
            <Btn size="sm" variant="danger" onClick={() => setHuyCaConfirmOpen(true)}>
              {tr("Hủy ca")}</Btn>
          ))}
      </div>

      {!KHUNG_MOI && viewMode === "expanded" && isFromCache && entry && (
        <div className="flex items-center gap-2 text-xs text-[var(--ink-400)] shrink-0">
          <span>
            {tr("💾 Dữ liệu khách hàng đã lưu về máy bạn · 🕐")} {fmtDateTime(entry.cachedAt)}
          </span>
          <button
            type="button"
            onClick={() => syncCaseMutation.mutate()}
            disabled={syncCaseMutation.isPending}
            className="focus-ring font-semibold text-[var(--ocean-600)] hover:underline disabled:opacity-40 disabled:no-underline"
          >
            {syncCaseMutation.isPending ? tr("Đang đồng bộ…") : tr("🔄 Đồng bộ lại")}
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 shrink-0 max-md:absolute max-md:top-2.5 max-md:right-3">
        {dieuHuongDs && (
          <div className="flex items-center rounded-full bg-[var(--surface-100,#f5f5f7)] text-xs font-semibold shrink-0" role="group" aria-label={tr("Chuyển ca trong danh sách")}>
            <button
              type="button"
              onClick={dieuHuongDs.onTruoc}
              disabled={dieuHuongDs.viTri <= 0}
              title={tr("Ca trước trong danh sách (phím ←)")}
              className="focus-ring w-8 h-8 rounded-full text-base text-[var(--ink-700)] hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              ‹
            </button>
            <span className="px-1 tabular-nums text-[var(--ink-500)] whitespace-nowrap">
              {dieuHuongDs.viTri + 1}/{dieuHuongDs.tong}
            </span>
            <button
              type="button"
              onClick={dieuHuongDs.onSau}
              disabled={dieuHuongDs.viTri >= dieuHuongDs.tong - 1}
              title={tr("Ca sau trong danh sách (phím →)")}
              className="focus-ring w-8 h-8 rounded-full text-base text-[var(--ink-700)] hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              ›
            </button>
          </div>
        )}
        {giaoDienToggle}
        {viewModeToggle}
        <button onClick={onClose} className="focus-ring w-8 h-8 rounded-lg hover:bg-slate-100 text-[var(--ink-400)] shrink-0">
          ✕
        </button>
      </div>
    </div>
  );

  return (
    <div className={`${viewMode === "expanded" ? (KHUNG_MOI ? "fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.28)] backdrop-blur-[8px]" : "fixed inset-0 z-50 flex items-center justify-center bg-[rgba(6,32,51,0.45)] backdrop-blur-[2px]") : "fixed inset-0 z-50"}${KHUNG_MOI ? " gd ct-noi" : ""}`}>
      {viewMode === "compact" && <div onClick={onClose} className={KHUNG_MOI ? "absolute inset-0 bg-[rgba(0,0,0,0.28)] backdrop-blur-[8px]" : "absolute inset-0 bg-[rgba(6,32,51,0.45)]"}></div>}

      <div
        className={
          viewMode === "expanded"
            ? giaoDienCt === "v2"
              ? "bg-[var(--bg)] rounded-[22px] shadow-2xl w-[98vw] h-[98dvh] flex flex-col overflow-hidden anim-in"
              : "bg-[var(--surface)] rounded-[22px] shadow-2xl w-[98vw] h-[98dvh] flex flex-col overflow-hidden anim-in"
            : "absolute right-0 top-0 h-full w-full max-w-2xl bg-[var(--surface)] shadow-2xl flex flex-col anim-in"
        }
      >
        {headerBar}

        {isLoading && (
          <div className="p-5">
            <LoadingInline />
          </div>
        )}

        {c && giaoDienCt === "v2" && (
          <div className={`cdv2-root flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5 ${viewMode === "compact" ? "bg-[var(--bg)]" : ""}`}>
            {/* 2026-12-05: khieu nai tu App Khieu nai - chi hien khi ca co khieu nai. */}
            <KhieuNaiCaPanel caseId={String(c.id)} className="mb-3 rounded-[20px] bg-[var(--surface)] p-4 shadow-[var(--shadow)]" />
            <ChiTietCaV2
              c={c}
              kq={ketQuaBuoc}
              khoiTheoBuoc={khoiTheoBuoc}
              tabPhu={fullTabsList.filter((t) => TAB_PHU_V2.has(t.key))}
              noiDungTabPhu={noiDungTabPhuV2}
              tabPhuDangChon={v2TabPhu}
              onChonTabPhu={setV2TabPhu}
              hanhDong={KHUNG_MOI ? null : hanhDongV2}
              doiChieu={compareContent || null}
              yeuCauMo={v2YeuCauMo}
            />
          </div>
        )}

        {c && giaoDienCt === "v1" && viewMode === "expanded" && (
          <div
            className={`flex-1 min-h-0 grid grid-cols-1 ${
              compareId ? "md:grid-cols-[minmax(280px,36%)_minmax(280px,36%)_minmax(240px,1fr)]" : "md:grid-cols-[minmax(320px,38%)_1fr]"
            } divide-y md:divide-y-0 md:divide-x divide-[var(--line)] overflow-hidden`}
          >
            {/* Cot trai: Thong tin khach hang cua CA GOC - LUON hien thi, khong con nam sau tab, de
                "toan canh" khong bien mat khi nguoi dung chuyen qua cac the phu ben phai. */}
            <div className="overflow-y-auto p-5">{infoContent}</div>

            {/* Cot giua: ca doi chieu (Phan 1) - chi xuat hien khi nguoi dung bam 1 ca KHAC trong
                "Chuoi lich su theo serial" o tab Ca lap, de GS/QC doi chieu song song voi ca goc
                ma khong mat ngu canh (khong dieu huong ca popup). */}
            {compareId && <div className="overflow-y-auto p-5 bg-[var(--ocean-100)]/10">{compareContent}</div>}

            {/* Cot phai: cac the phu co the doi qua lai (Giai trinh ton / Vi pham / Ca lap) */}
            <div className="overflow-y-auto p-5">
              {tabsBar}
              {tab === "nskx" && laCaNskx && c && <NskxPanel caseId={c.id} linhKienLoi={c.linh_kien_loi} />}
              {tab === "tien-trinh-chung" && tienTrinhChungContent}
              {tab === "giai-trinh" && giaiTrinhContent}
              {tab === "bien-ban-hop" && bienBanHopContent}
              {tab === "vi-pham" && viPhamContent}
              {tab === "khao-sat" && khaoSatContent}
              {tab === "ca-lap" && caLapContent}
              {tab === "nap-gas" && napGasContent}
              {tab === "bao-hanh-app" && baoHanhAppContent}
              {tab === "mua-hang" && muaHangContent}
              {tab === "thieu-hang" && thieuHangContent}
              {tab === "po-dat-hang" && poDatHangContent}
              {tab === "qc-thuc-te" && qcThucTeContent}
              {tab === "tranh-chap" && tranhChapContent}
              {tab === "luong-mail" && c && <LuongMailPanel caseId={c.id} khuVuc={c.khu_vuc} onOpenCase={onOpenCase} />}
            </div>
          </div>
        )}

        {c && giaoDienCt === "v1" && viewMode === "compact" && (
          <div className="overflow-y-auto flex-1 p-5">
            {tabsBar}
            {tab === "info" && infoContent}
            {tab === "nskx" && laCaNskx && c && <NskxPanel caseId={c.id} linhKienLoi={c.linh_kien_loi} />}
            {tab === "tien-trinh-chung" && tienTrinhChungContent}
            {tab === "giai-trinh" && giaiTrinhContent}
            {tab === "bien-ban-hop" && bienBanHopContent}
            {tab === "vi-pham" && viPhamContent}
            {tab === "khao-sat" && khaoSatContent}
            {tab === "ca-lap" && caLapContent}
            {tab === "nap-gas" && napGasContent}
            {tab === "bao-hanh-app" && baoHanhAppContent}
              {tab === "mua-hang" && muaHangContent}
            {tab === "thieu-hang" && thieuHangContent}
            {tab === "po-dat-hang" && poDatHangContent}
            {tab === "qc-thuc-te" && qcThucTeContent}
            {tab === "tranh-chap" && tranhChapContent}
            {tab === "luong-mail" && c && <LuongMailPanel caseId={c.id} khuVuc={c.khu_vuc} onOpenCase={onOpenCase} />}
          </div>
        )}
        {/* GĐ3 (v1.709, khung Apple mới): THANH VIỆC ĐÁY POPUP - bước hiện tại + người xử lý + tóm tắt, nút chính "+ Thêm giải trình",
            nút phụ (Tạo vi phạm thủ công, Link CRM, Đồng bộ lại, Hủy / Bỏ hủy ca). Trước nằm rải ở thanh tiêu đề / thẻ tóm tắt v2. */}
        {KHUNG_MOI && c && (
          <ThanhViec
            trong
            z={70}
            buoc={
              quyTrinh8Buoc?.buocHienTai
                ? tr("Bước {0} · {1}", quyTrinh8Buoc.buocHienTai.so, quyTrinh8Buoc.buocHienTai.tenNgan)
                : quyTrinh8Buoc?.daDongCa
                  ? tr("✓ Đã đóng ca")
                  : tr("Chi tiết ca")
            }
            vaiTro={quyTrinh8Buoc?.buocHienTai?.choAi ?? quyTrinh8Buoc?.buocHienTai?.ai} // v1.752: dang cho ai (lib/buocQuyTrinh.ts)
            moTa={quyTrinh8Buoc?.tomTat}
            chinh={canGiaiTrinh ? { label: tr("+ Thêm giải trình"), onClick: openGiaiTrinhModal } : null}
            hienPhu={2}
            phu={[
              ...(canTaoViPhamThuCong ? [{ label: tr("+ Tạo vi phạm thủ công"), onClick: () => setManualViPhamOpen(true) }] : []),
              ...(c.link_crm ? [{ label: "🔗 Link CRM", onClick: () => window.open(c.link_crm!, "_blank", "noreferrer") }] : []),
              ...(isFromCache && entry
                ? [{ label: syncCaseMutation.isPending ? tr("Đang đồng bộ…") : tr("🔄 Đồng bộ lại"), onClick: () => syncCaseMutation.mutate(), title: tr("💾 Dữ liệu khách hàng đã lưu về máy bạn · 🕐") + " " + fmtDateTime(entry.cachedAt) }]
                : []),
              ...(canHuyCa
                ? c.huy_bo_at
                  ? [{ label: boHuyCa.isPending ? tr("Đang bỏ hủy…") : tr("Bỏ hủy ca"), onClick: () => boHuyCa.mutate() }]
                  : [{ label: tr("Hủy ca"), onClick: () => setHuyCaConfirmOpen(true), nguyHiem: true }]
                : []),
            ]}
          />
        )}
      </div>

      {giaiTrinhModalOpen && (() => {
        const thieuLinhKien = lyDoChon?.thuoc_thieu_linh_kien === 1;
        // 2026-11-28: ma don bat buoc. 2026-11-30: danh sach gop 2 nguon - DDH- (app Dat linh kien) + DH- (don gui BH, app Bao hanh doi tra)
        // cua ca; don da nhan hang -> khong chon duoc; ngoai danh sach -> nhap tay dung dang, server kiem ma ton tai tren app khi luu.
        // v1.681: co ket qua goi y (don cua ca + don chua xong cung ma LK cua chinh KTV) thi dung no, chua co thi dung don cua ca.
        const lkNguon = donGoiY?.lk.ok ? donGoiY.lk.orders : lkOrders;
        const scNguon = donGoiY?.sc.ok ? (donGoiY.sc.don as typeof scDonList) : scDonList;
        const maCuaCa = new Set([...lkOrders.map((o) => o.order_id.toUpperCase()), ...scDonList.map((d) => String(d.id).toUpperCase())]);
        const lkTaiDuoc = !!lkTimeline?.ok || !!donGoiY?.lk.ok;
        const scTaiDuoc = !!scTimeline?.ok || !!donGoiY?.sc.ok;
        const maNhap = form.ma_xuat_hang.trim().toUpperCase();
        const donChon = [
          ...lkNguon
            .filter((o) => o.loai_don !== "tra_hang" && !donLkHuyTuChoi(o))
            .map((o) => {
              const n = donLkNhanHang(o);
              return {
                ma: o.order_id.toUpperCase(),
                nguon: "lk" as const,
                maLk: o.ma_lk,
                tenLk: o.ten_lk,
                trangThai: linhKienTrangThaiLabel(o.trang_thai_hien_tai, o.trang_thai_pxk),
                ngay: linhKienIsoToVnLocal(o.ngay_tao),
                caGoc: o.ma_yeu_cau_su_co ?? null,
                nhan: n ? { nhan: donLkNhanHangLabel(n), nguoi: n.nguoi, luc: n.luc ? linhKienIsoToVnLocal(n.luc) : null } : null,
              };
            }),
          ...scNguon.filter((d) => !donBhHuyTuChoi(d)).map((d) => {
            const n = donBhNhanHang(d);
            return {
              ma: String(d.id).toUpperCase(),
              nguon: "bh" as const,
              maLk: d.ma_lk,
              tenLk: d.ten_lk,
              trangThai: d.trang_thai_cha_label ?? d.giai_doan_label ?? d.trang_thai_cha,
              ngay: d.tao_luc,
              caGoc: d.case_id ?? null,
              nhan: n ? { nhan: donBhNhanHangLabel(n), nguoi: n.nguoi, luc: n.luc } : null,
            };
          }),
        ]
          .filter((d, i, arr) => arr.findIndex((x) => x.ma === d.ma) === i)
          .map((d) => ({ ...d, dungMa: !!form.linh_kien_thieu && d.maLk === form.linh_kien_thieu, cuaCa: maCuaCa.has(d.ma) }))
          .sort(
            (a, b) =>
              Number(!!a.nhan) - Number(!!b.nhan) ||
              Number(b.cuaCa) - Number(a.cuaCa) ||
              Number(b.dungMa) - Number(a.dungMa) ||
              String(b.ngay ?? "").localeCompare(String(a.ngay ?? "")),
          );
        const donDangChon = donChon.find((d) => d.ma === maNhap);
        const ddhHopLe = MA_DON_LK_DUNG.test(maNhap) && !donDangChon?.nhan;
        const missingRequired =
          !lyDoChon ||
          !form.noi_dung.trim() ||
          !form.ngay_du_kien ||
          (thieuLinhKien && (!form.linh_kien_thieu || !form.ngay_yeu_cau_co_hang || !ddhHopLe));
        return (
      <Modal open onClose={() => setGiaiTrinhModalOpen(false)} title={tr("Thêm giải trình — Ca {0}", caseId)} width="max-w-xl">
          {giaiTrinhList.length > 0 && (
            <div className="text-xs text-[var(--ocean-600)] bg-[var(--ocean-100)]/50 rounded-lg px-3 py-2 mb-3">
              {tr("Đã tự động điền lại theo giải trình gần nhất — kiểm tra lại nội dung trước khi gửi.")}</div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (missingRequired) return;
              submit.mutate();
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">
                {tr("Lý do chậm")} <span className="text-[var(--coral-500)]">*</span>
              </label>
              <ChoiceSelect
                value={form.ly_do_cham || lyDoChon?.ten_ly_do || ""}
                onChange={(v) => setForm({ ...form, ly_do_cham: v })}
                className="w-full mt-1"
                options={lyDoChonDuoc.map((l) => ({ value: l.ten_ly_do, label: dl(l.ten_ly_do) }))}
              />
            </div>
            {thieuLinhKien && (
              <>
                <div className="text-xs text-[var(--amber-600)] bg-[var(--amber-100)]/50 rounded-lg px-3 py-2">
                  {tr("Lý do liên quan thiếu linh kiện — bắt buộc nhập đầy đủ linh kiện thiếu, ngày yêu cầu có hàng và mã đơn của linh kiện thiếu (DDH- đặt LK hoặc DH- gửi bảo hành).")}</div>
                <div>
                  <label className="text-xs font-semibold text-[var(--ink-400)]">
                    {tr("Linh kiện thiếu")} <span className="text-[var(--coral-500)]">*</span>
                  </label>
                  <Select
                    value={form.linh_kien_thieu}
                    onChange={(v) => setForm({ ...form, linh_kien_thieu: v })}
                    className="w-full mt-1"
                    options={activeLinhKien.map((l) => ({ value: l.ma_linh_kien, label: `${l.ma_linh_kien} · ${l.ten_linh_kien}` }))}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--ink-400)]">
                    {tr("Ngày yêu cầu có hàng")} <span className="text-[var(--coral-500)]">*</span>
                  </label>
                  <input
                    type="date"
                    value={form.ngay_yeu_cau_co_hang}
                    onChange={(e) => setForm({ ...form, ngay_yeu_cau_co_hang: e.target.value })}
                    className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--ink-400)]">
                    {tr("Mã đơn của linh kiện thiếu (DDH- đặt LK / DH- gửi bảo hành)")} <span className="text-[var(--coral-500)]">*</span>
                  </label>
                  {(lkLoading || scLoading || (goiYLoading && !!form.linh_kien_thieu)) && (
                    <div className="mt-1 text-xs text-[var(--ink-400)]">{tr("Đang tải danh sách đơn của ca…")}</div>
                  )}
                  {donGoiY?.ktv && donChon.some((d) => !d.cuaCa) && (
                    <div className="mt-1 text-[11px] text-[var(--ink-500)]">
                      {tr("Gồm cả đơn chưa xong cùng mã linh kiện của KTV {0}.", donGoiY.ktv)}
                    </div>
                  )}
                  {!lkLoading && !scLoading && (!lkTaiDuoc || !scTaiDuoc) && (
                    <div className="mt-1 text-xs text-[var(--amber-600)] bg-[var(--amber-100)]/50 rounded-lg px-3 py-2">
                      {!lkTaiDuoc && !scTaiDuoc
                        ? tr("Không tải được danh sách đơn từ app Đặt linh kiện và app Bảo hành đổi trả — nhập tay mã đơn.")
                        : !lkTaiDuoc
                          ? tr("Không tải được đơn từ app Đặt linh kiện — đơn DDH- nhập tay.")
                          : tr("Không tải được đơn từ app Bảo hành đổi trả — đơn DH- nhập tay.")}
                    </div>
                  )}
                  {!lkLoading && !scLoading && donChon.length === 0 && (lkTaiDuoc || scTaiDuoc) && (
                    <div className="mt-1 text-xs text-[var(--ink-500)] bg-[var(--surface-100)] rounded-lg px-3 py-2">
                      {tr("Ca này chưa có đơn đặt linh kiện (DDH-) hay đơn gửi bảo hành (DH-) nào mang mã ca — nhập tay mã đơn nếu KTV đặt / gửi chung với ca khác.")}
                    </div>
                  )}
                  {donChon.length > 0 && (
                    <div className="mt-1 space-y-1.5 max-h-60 overflow-y-auto">
                      {donChon.map((d) => {
                        const chon = d.ma === maNhap;
                        return (
                          <button
                            key={d.ma}
                            type="button"
                            disabled={!!d.nhan}
                            onClick={() => setForm({ ...form, ma_xuat_hang: d.ma })}
                            title={d.nhan ? tr("Đơn đã nhận hàng — không chọn được") : undefined}
                            className={`w-full text-left rounded-xl px-3 py-2 text-xs border transition ${
                              d.nhan
                                ? "bg-[#f5f5f7] border-transparent text-[var(--ink-400)] cursor-not-allowed"
                                : chon
                                  ? "bg-[#0071e3]/10 border-[#0071e3]"
                                  : "bg-white border-[var(--line)] hover:border-[#0071e3]/60"
                            }`}
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold">{chon ? "✓ " : ""}{d.ma}</span>
                              <span className={`rounded-full px-1.5 text-[10.5px] font-semibold ${d.nguon === "bh" ? "bg-[var(--violet-100)] text-[var(--violet-700)]" : "bg-[var(--ocean-100)] text-[var(--ocean-600)]"}`}>
                                {d.nguon === "bh" ? tr("Gửi bảo hành") : tr("Đặt LK")}
                              </span>
                              <span>{d.maLk ?? ""}{d.tenLk ? ` · ${d.tenLk}` : ""}</span>
                              {d.dungMa && !d.nhan && <span className="text-[#34c759] font-medium">{tr("đúng mã LK thiếu")}</span>}
                              <span className="ml-auto">{d.trangThai}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-[var(--ink-400)]">
                              {tr("Tạo")} {d.ngay ? fmtDateTime(d.ngay) : "—"}
                              {!d.cuaCa && (
                                <span className="text-[var(--amber-600)] font-medium">
                                  {" · "}
                                  {d.caGoc ? tr("cùng KTV · ca {0}", d.caGoc) : tr("cùng KTV · chưa gắn ca")}
                                </span>
                              )}
                              {d.nhan && (
                                <span className="text-[var(--coral-500)] font-medium">
                                  {" · "}{d.nhan.nhan}
                                  {d.nhan.nguoi ? ` (${d.nhan.nguoi})` : ""}
                                  {d.nhan.luc ? ` ${fmtDateTime(d.nhan.luc)}` : ""}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <input
                    value={form.ma_xuat_hang}
                    onChange={(e) => setForm({ ...form, ma_xuat_hang: e.target.value })}
                    placeholder={tr("Hoặc nhập tay mã đơn: DDH-000123 / DH-009204")}
                    className="focus-ring w-full mt-1.5 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
                  />
                  {maNhap && !MA_DON_LK_DUNG.test(maNhap) && (
                    <div className="mt-1 text-[11px] text-[var(--coral-500)]">{tr("Mã đơn phải có dạng DDH-xxxxxx hoặc DH-xxxxxx.")}</div>
                  )}
                  {donDangChon?.nhan && (
                    <div className="mt-1 text-[11px] text-[var(--coral-500)]">{tr("Đơn {0} đã nhận hàng — chọn đơn còn thiếu khác.", maNhap)}</div>
                  )}
                  {maNhap && MA_DON_LK_DUNG.test(maNhap) && !donDangChon && (
                    <div className="mt-1 text-[11px] text-[var(--ink-500)]">{tr("Mã không có trong danh sách của ca — hệ thống kiểm mã trên app khi lưu.")}</div>
                  )}
                </div>
              </>
            )}
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">
                {tr("Nội dung giải trình")} <span className="text-[var(--coral-500)]">*</span>
              </label>
              <textarea
                value={form.noi_dung}
                onChange={(e) => setForm({ ...form, noi_dung: e.target.value })}
                rows={3}
                placeholder={tr("Mô tả tình trạng xử lý, kế hoạch tiếp theo…")}
                className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">
                {tr("Ngày dự kiến hoàn thành mới")} <span className="text-[var(--coral-500)]">*</span>
              </label>
              <input
                type="date"
                value={form.ngay_du_kien}
                onChange={(e) => setForm({ ...form, ngay_du_kien: e.target.value })}
                className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
            </div>
            <div className="flex justify-end items-center gap-2 pt-1">
              {missingRequired && <span className="text-xs text-[var(--ink-400)] mr-auto">{tr("Vui lòng điền đủ các trường bắt buộc (*).")}</span>}
              <Btn variant="ghost" type="button" onClick={() => setGiaiTrinhModalOpen(false)}>
                {tr("Hủy")}</Btn>
              <Btn className="whitespace-nowrap" disabled={submit.isPending || missingRequired}>{submit.isPending ? tr("Đang gửi…") : tr("Gửi giải trình")}</Btn>
            </div>
          </form>
        </Modal>
        );
      })()}

      {viPhamGiaiTrinhTarget && (
        <Modal open onClose={() => setViPhamGiaiTrinhTarget(null)} title={tr("Giải trình thay cho KTV")} width="max-w-lg">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!viPhamGiaiTrinhForm.ngay_giai_trinh) return;
              submitViPhamGiaiTrinh.mutate(viPhamGiaiTrinhTarget);
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">
                {tr("Ngày giải trình")} <span className="text-[var(--coral-500)]">*</span>
              </label>
              <input
                type="date"
                value={viPhamGiaiTrinhForm.ngay_giai_trinh}
                onChange={(e) => setViPhamGiaiTrinhForm({ ...viPhamGiaiTrinhForm, ngay_giai_trinh: e.target.value })}
                className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Nội dung giải trình")}</label>
              <textarea
                value={viPhamGiaiTrinhForm.noi_dung_giai_trinh}
                onChange={(e) => setViPhamGiaiTrinhForm({ ...viPhamGiaiTrinhForm, noi_dung_giai_trinh: e.target.value })}
                rows={3}
                className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Ghi chú")}</label>
              <textarea
                value={viPhamGiaiTrinhForm.ghi_chu}
                onChange={(e) => setViPhamGiaiTrinhForm({ ...viPhamGiaiTrinhForm, ghi_chu: e.target.value })}
                rows={2}
                className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Ảnh bằng chứng (tối đa 5 ảnh)")}</label>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                {viPhamGiaiTrinhPhotos.map((url, i) => (
                  <a key={i} href={url} target="_blank" rel="noreferrer" className="text-xs text-[var(--ocean-600)] underline bg-slate-50 rounded-lg px-2 py-1">
                    {tr("Ảnh")} {i + 1}
                  </a>
                ))}
                {viPhamGiaiTrinhPhotos.length < 5 && (
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={viPhamGiaiTrinhUploading}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleViPhamGiaiTrinhPhoto(viPhamGiaiTrinhTarget, f);
                      e.target.value = "";
                    }}
                    className="text-xs"
                  />
                )}
              </div>
            </div>
            <div className="flex justify-end items-center gap-2 pt-1">
              <Btn variant="ghost" type="button" onClick={() => setViPhamGiaiTrinhTarget(null)}>
                {tr("Hủy")}</Btn>
              <Btn disabled={submitViPhamGiaiTrinh.isPending || !viPhamGiaiTrinhForm.ngay_giai_trinh}>
                {submitViPhamGiaiTrinh.isPending ? tr("Đang lưu…") : tr("Lưu giải trình")}
              </Btn>
            </div>
          </form>
        </Modal>
      )}

      {manualViPhamOpen && (
        <Modal open onClose={() => setManualViPhamOpen(false)} title={tr("Tạo vi phạm thủ công — Ca {0}", caseId)} width="max-w-lg">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualViPhamForm.ket_qua_cap_1) return;
              if (batBuocGhiChuByTenLoi.get(manualViPhamForm.ket_qua_cap_1) && !manualViPhamForm.ghi_chu.trim()) return;
              createViPhamThuCong.mutate();
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">
                {tr("Loại lỗi")} <span className="text-[var(--coral-500)]">*</span>
              </label>
              <Select
                value={manualViPhamForm.ket_qua_cap_1}
                onChange={(val) => setManualViPhamForm({ ...manualViPhamForm, ket_qua_cap_1: val })}
                options={[{ value: "", label: tr("— Chọn loại lỗi —") }, ...ketQuaCap1OptionsForQc, { value: "Khong loi", label: tr("Không có lỗi") }]}
                className="w-full mt-1"
              />
              {/* "Khong loi" (2026-09-30): van ghi nhan nhung backend tu chot QC bo loi, khong gui KTV giai trinh. */}
              {manualViPhamForm.ket_qua_cap_1 === "Khong loi" && (
                <div className="text-[11px] text-[var(--ink-400)] mt-0.5">{tr("Vẫn ghi nhận lên hệ thống nhưng tự động chốt QC bỏ lỗi, không gửi KTV giải trình.")}</div>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">
                {tr("Ghi chú")}{batBuocGhiChuByTenLoi.get(manualViPhamForm.ket_qua_cap_1) && <span className="text-[var(--coral-500)]"> *</span>}
              </label>
              <textarea
                value={manualViPhamForm.ghi_chu}
                onChange={(e) => setManualViPhamForm({ ...manualViPhamForm, ghi_chu: e.target.value })}
                rows={3}
                className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Ngày ghi nhận")}</label>
              <input
                type="date"
                value={manualViPhamForm.ngay_ghi_nhan}
                onChange={(e) => setManualViPhamForm({ ...manualViPhamForm, ngay_ghi_nhan: e.target.value })}
                className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
              <div className="text-[11px] text-[var(--ink-400)] mt-0.5">{tr("Để trống sẽ dùng thời điểm hiện tại.")}</div>
            </div>
            <div className="flex justify-end items-center gap-2 pt-1">
              <Btn variant="ghost" type="button" onClick={() => setManualViPhamOpen(false)}>
                {tr("Hủy")}</Btn>
              <Btn
                disabled={
                  createViPhamThuCong.isPending ||
                  !manualViPhamForm.ket_qua_cap_1 ||
                  (!!batBuocGhiChuByTenLoi.get(manualViPhamForm.ket_qua_cap_1) && !manualViPhamForm.ghi_chu.trim())
                }
              >
                {createViPhamThuCong.isPending ? tr("Đang lưu…") : tr("Tạo vi phạm")}
              </Btn>
            </div>
          </form>
        </Modal>
      )}

      {/* CHOT 2026-08-05: "Xu ly ca lap" tach thanh component dung chung CaLapEvalModal (nhan caseId
          lam prop) - dung 2 lan doc lap: nut o dau tab (danh gia CHINH ca dang mo) va tu 1 dong bat
          ky trong "Chuoi lich su theo serial" (danh gia ca do, xem evalRowCaseId). */}
      {caLapModalOpen && caLap?.detection && <CaLapEvalModal caseId={caseId!} canGsLap={canGsLap} canQcLap={canQcLap} onClose={() => setCaLapModalOpen(false)} />}
      {evalRowCaseId && <CaLapEvalModal caseId={evalRowCaseId} canGsLap={canGsLap} canQcLap={canQcLap} onClose={() => setEvalRowCaseId(null)} />}

      {blacklistConfirmOpen && (
        <Modal open onClose={() => setBlacklistConfirmOpen(false)} title={tr("Xác nhận thêm vào blacklist")} width="max-w-md">
          <div className="text-sm text-[var(--ink-600)] mb-4">
            {tr("Thêm serial")} <span className="font-mono font-semibold">{c?.seri_san_pham}</span>  {tr("vào blacklist? Serial này sẽ bị loại khỏi phát hiện Ca lặp cho tất cả các ca liên quan.")}</div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setBlacklistConfirmOpen(false)}>
              {tr("Hủy")}</Btn>
            <Btn onClick={() => addBlacklist.mutate()} disabled={addBlacklist.isPending}>
              {addBlacklist.isPending ? tr("Đang thêm…") : tr("Xác nhận thêm")}
            </Btn>
          </div>
        </Modal>
      )}

      {serialHistorySource && (
        <Modal open onClose={() => setSerialHistorySource(null)} title={tr("Các ca trùng serial {0}", serialHistorySeri ?? "")} width="max-w-lg">
          <div className="text-xs text-[var(--ink-400)] italic mb-3">{serialHistoryRows.length}  {tr("ca cùng serial này, mới nhất trên đầu — bấm vào 1 ca để mở chi tiết ca đó.")}</div>
          <div className="space-y-1.5">
            {serialHistoryRows.map((h) => {
              const isActive = h.id === serialHistoryActiveId;
              return (
                <div
                  key={h.id}
                  onClick={() => {
                    if (isActive) return;
                    onOpenCase(h.id);
                    setSerialHistorySource(null);
                  }}
                  className={`flex items-start gap-2 py-1.5 px-2 rounded-lg border ${
                    isActive ? "border-[var(--coral-500)] bg-[var(--coral-100)] cursor-default" : "border-[var(--line)] cursor-pointer hover:bg-slate-50"
                  }`}
                >
                  <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${isActive ? "bg-[var(--coral-500)]" : "bg-[var(--teal-500)]"}`}></span>
                  <div className="flex-1 min-w-0 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold font-mono">
                        {isActive && <Badge tone="coral">{tr("📍 Ca đang xem")}</Badge>}{" "}
                        {h.id}
                      </span>
                      {h.huy_bo_at && <Badge tone="gray">{tr("🚫 Đã hủy")}</Badge>}
                    </div>
                    <div className="text-xs text-[var(--ink-400)]">
                      {tr("Tiếp nhận")} {fmtDateTime(h.thoi_gian_cskh_tiep_nhan)}  {tr("· Hoàn thành")} {fmtDateTime(h.thoi_gian_hoan_thanh)}
                    </div>
                    <div className="text-xs text-[var(--ink-600)]">
                      KTV {h.ky_thuat_vien ?? "—"} · {h.tien_do_hoan_thanh ?? "—"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {detailModalRow && (
        <Modal open onClose={() => setDetailModalRow(null)} title={detailModalRow.title} width="max-w-lg">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {Object.entries(detailModalRow.raw).map(([header, value]) => (
              <Field key={header} label={header} value={value || "—"} />
            ))}
          </div>
        </Modal>
      )}

      {huyCaConfirmOpen && (
        <Modal open onClose={() => setHuyCaConfirmOpen(false)} title={tr("Xác nhận hủy ca")} width="max-w-md">
          <div className="text-sm text-[var(--ink-600)] mb-4">
            {tr("Hủy ca")} <span className="font-mono font-semibold">{caseId}</span>{tr("? Ca sẽ bị ẩn khỏi mọi hàng đợi cần xử lý (giải trình tồn, khảo sát, ca lặp, thiếu linh kiện, nạp gas) và không tính vào KPI/doanh thu — vẫn xem được ở đây và trong \"Danh sách tổng\". Có thể bỏ hủy sau nếu cần.")}</div>
          <div className="mb-4">
            <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Lý do hủy (tùy chọn)")}</label>
            <textarea
              rows={2}
              value={huyCaLyDo}
              onChange={(e) => setHuyCaLyDo(e.target.value)}
              className="focus-ring w-full mt-1 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setHuyCaConfirmOpen(false)}>
              {tr("Hủy bỏ")}</Btn>
            <Btn variant="danger" onClick={() => huyCa.mutate()} disabled={huyCa.isPending}>
              {huyCa.isPending ? tr("Đang hủy…") : tr("Xác nhận hủy ca")}
            </Btn>
          </div>
        </Modal>
      )}

      {tiepNhanTranhChapOpen && c && (
        <TiepNhanModal
          caseRow={{ id: c.id, khach_hang: c.khach_hang, khu_vuc: c.khu_vuc }}
          phanLoaiOptions={phanLoaiOptions?.rows.filter((r) => r.bat_tat) ?? []}
          ketQuaOptions={ketQuaOptions?.rows.filter((r) => r.bat_tat) ?? []}
          lyDoTonOptions={lyDoTonOptions?.rows.filter((r) => r.bat_tat) ?? []}
          onClose={() => setTiepNhanTranhChapOpen(false)}
          onSubmit={(body) => tiepNhanTranhChap.mutate(body)}
          isPending={tiepNhanTranhChap.isPending}
        />
      )}
    </div>
  );
}
