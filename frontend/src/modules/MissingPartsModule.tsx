import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { useNavigate } from "react-router-dom";
import { LocTren } from "../components/LocTren";
import { BangMay } from "../components/ui/BangMay";
import { MultiSelectFilter } from "../components/MultiSelectFilter";
import { ThanhViec } from "../components/ThanhViec";
import { coNhomDvbh, useKhuVucHieuLuc } from "../lib/phamVi";
import { useMemo, useState } from "react";
import { dl } from "../lib/banDichDuLieu";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Btn } from "../components/ui/Btn";
import { Badge } from "../components/ui/Badge";
import { StatCard } from "../components/ui/StatCard";
import { HeroStat } from "../components/ui/HeroStat";
import { Pill } from "../components/ui/Pill";
import { Tabs } from "../components/ui/Tabs";
import { Card } from "../components/ui/Card";
import { Select } from "../components/ui/Select";
import { KhuVucFilterControl } from "../components/KhuVucFilterControl";
import { PaginatedTable, type Column } from "../components/ui/PaginatedTable";
import { useMissingPartsDaDongChunked, type MissingPartClosedCase } from "../hooks/useMissingPartsDaDongChunked";
import { usePurchaseWarrantyData } from "../hooks/usePurchaseWarrantyData";
import { matchPoDatHangByLinhKien } from "../lib/purchaseWarrantyMatch";
import { poBiHuy, poDangCho } from "../lib/ngayHangVeTheoKv";
import { poSortKey } from "../lib/poDatHangEo";
import type { SheetRow } from "../lib/purchaseWarrantySync";
import { api, buildQuery } from "../api/client";
import { fmtDate, fmtDateTime, type Paged } from "../types";
import { exportRowsToExcel } from "../lib/exportExcel";
import { CASE_FIELD_LABELS } from "../lib/caseFieldLabels";
import { useAuth } from "../auth/AuthContext";
import { QLDVBH_FILTER_VALUE } from "../constants";
import { useLocalStorageState } from "../hooks/useLocalStorageState";
import { shortKhuVuc, soSanhNhom, gopTheoKhuVuc } from "../lib/khuVucShortLabel";
import { IdSerialSearchInput } from "../components/IdSerialSearchInput";
import { isVipKh, vipRowClassName, VipBadge } from "../lib/vipHighlight";
import { useToast } from "../components/ui/Toast";
import { TonKhoSyncBar, TonKhoCauHinhTab, useTonKhoTongHop, useLayTonKhoTongHop, fmtSl } from "../components/TonKhoLk";
import { useMoHoSoLinhKien, MaLinhKienLink } from "../components/HoSoLinhKienProvider";
import { TonKhoKtvTab } from "../components/TonKhoKtvTab";
import { useDiaGioiIndex, useDiaGioiLoc, gomTheoDiaGioi, congDong, soSanhTen, DG_TRONG } from "../lib/diaGioi";
import { tr } from "../i18n/tr";
import { ktvHienThi } from "../lib/ktvHienThi";


// Tab "Da dong" cua man Thieu linh kien: chon 1 thang, dung useMissingPartsDaDongChunked (chunk R2
// theo ngay dung chung voi cases.ts) roi loc khu_vuc/dim + phan trang thuan phia client - thay the
// ClosedCasesTab (mo hinh cache theo request cu).
function MissingPartsDaDongList({
  columns,
  khuVucFilter,
  dimFilter,
  onRowClick,
}: {
  columns: Column<MissingPartClosedCase>[];
  khuVucFilter: string;
  dimFilter: { dim?: string; dim_value?: string };
  onRowClick: (c: MissingPartClosedCase) => void;
}) {
  const { data: monthsData } = useQuery({
    queryKey: ["dashboard-months"],
    queryFn: () => api.get<{ months: string[] }>("/dashboard/months"),
  });
  const currentMonth = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 7);
  const [thang, setThang] = useState(currentMonth);
  const [page, setPage] = useState(1);
  const [idSearch, setIdSearch] = useState("");
  const pageSize = 10;

  const { rows: allRows, isLoading, isError, refetch, throttled } = useMissingPartsDaDongChunked(thang);
  const { mode: dgMode, idx: dgIdx } = useDiaGioiIndex();

  const rows = useMemo(() => {
    let r = allRows;
    if (khuVucFilter === QLDVBH_FILTER_VALUE) {
      r = r.filter((row) => (row.khu_vuc ?? "").includes("qldvbh"));
    } else if (khuVucFilter) {
      const set = new Set(
        khuVucFilter
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
      );
      r = r.filter((row) => row.khu_vuc && set.has(row.khu_vuc));
    }
    if (dimFilter.dim === "tinh" && dimFilter.dim_value) {
      // Dong "Tinh" da gom theo che do "Dia gioi cu / moi" (2026-10-10) - so theo ten da chuan hoa.
      const can = dimFilter.dim_value === DG_TRONG ? "" : dimFilter.dim_value;
      r = r.filter((row) => dgIdx.tinh(dgMode, row as { tinh?: string | null; tinh_moi?: string | null }) === can);
    } else if (dimFilter.dim && dimFilter.dim_value && dimFilter.dim !== "khu_vuc") {
      const key = dimFilter.dim as keyof MissingPartClosedCase;
      r = r.filter((row) => row[key] === dimFilter.dim_value);
    }
    const q = idSearch.trim().toLowerCase();
    if (q) r = r.filter((row) => row.id.toLowerCase().includes(q) || (row.seri_san_pham ?? "").toLowerCase().includes(q));
    return r;
  }, [allRows, khuVucFilter, dimFilter, idSearch, dgMode, dgIdx]);

  const trangRows = rows.slice((page - 1) * pageSize, page * pageSize);
  // Cot "Tên linh kiện" (2026-10-31): chi tra ten cho cac ma cua TRANG dang xem (toi da 10 ma, tra khoa chinh linh_kien).
  const maTrang = [...new Set(trangRows.map((r) => r.last_linh_kien_thieu).filter((v): v is string => !!v))].sort();
  const { data: tenLkData } = useQuery({
    queryKey: ["missing-parts-ten-linh-kien", maTrang.join(",")],
    queryFn: () => api.get<{ ten: Record<string, string> }>(`/missing-parts/ten-linh-kien${buildQuery({ ma: maTrang.join(",") })}`),
    enabled: maTrang.length > 0,
    staleTime: 10 * 60 * 1000,
  });
  const pagedRows = trangRows.map((r) => ({ ...r, ten_linh_kien_thieu: (r.last_linh_kien_thieu && tenLkData?.ten[r.last_linh_kien_thieu]) || null }));

  const monthOptions = (monthsData?.months ?? []).map((m) => ({ value: m, label: m }));
  if (!monthOptions.some((o) => o.value === currentMonth)) {
    monthOptions.unshift({ value: currentMonth, label: tr("{0} (hiện tại)", currentMonth) });
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <span className="text-xs font-semibold text-[var(--ink-400)]">{tr("Tháng:")}</span>
        <Select
          value={thang}
          onChange={(v) => {
            setThang(v);
            setPage(1);
          }}
          options={monthOptions}
        />
        <IdSerialSearchInput
          value={idSearch}
          onChange={(v) => {
            setIdSearch(v);
            setPage(1);
          }}
        />
      </div>
      {throttled.length > 0 && (
        <div className="text-xs text-[var(--ink-400)] italic mb-2">
          {throttled.length}  {tr("ngày đang chờ đồng bộ (đã đạt giới hạn tải, tự thử lại sau ít phút) — vẫn hiển thị dữ liệu đã lưu gần nhất.")}</div>
      )}
      <PaginatedTable
        columns={columns}
        rows={pagedRows}
        isLoading={isLoading}
        isError={isError}
        onRetry={refetch}
        page={page}
        pageSize={pageSize}
        total={rows.length}
        onPageChange={setPage}
        onRowClick={onRowClick}
        rowKey={(c) => c.id}
        emptyText={tr("Không có ca thiếu linh kiện đã đóng trong tháng này.")}
        storageKey="missing-parts-closed"
      />
    </div>
  );
}

interface MissingPartCase {
  id: string;
  khach_hang: string | null;
  nhom_kh: string | null;
  khu_vuc: string | null;
  ky_thuat_vien: string | null;
  last_ly_do_cham: string | null;
  last_linh_kien_thieu: string | null;
  last_ngay_yeu_cau_co_hang: string | null;
  last_ngay_du_kien_hoan_thanh: string | null;
  thoi_gian_hoan_thanh: string | null;
  dt_linh_kien: number | null;
  tuoi_ton: number | null;
}

interface KhuVucRow {
  nhom: string;
  tong_ton: number;
  tren_3: number;
  tren_5: number;
  tren_7: number;
  tren_14: number;
  tong_gia_tri_linh_kien: number;
  so_ma_linh_kien: number;
  lo_ke_hoach: number;
}

const REPORT_DIM_OPTIONS = [
  { value: "khu_vuc", label: tr("Khu vực") },
  { value: "tinh", label: tr("Tỉnh") },
  { value: "doi_tac", label: tr("Đối tác") },
  { value: "hang", label: tr("Hãng") },
  { value: "nhom_san_pham", label: "Model" },
  { value: "nhom_kh", label: tr("Nhóm KH") },
  { value: "nganh", label: tr("Ngành") },
];

const VIEWS = [
  { key: "bao-cao", label: tr("Báo cáo") },
  { key: "danh-sach", label: tr("Danh sách chi tiết") },
];
// v1.797 (chu he thong: "day rieng cac table trong linh kien thanh cac menu phu"): "Linh kiện thiếu" / "Tồn trên tay KTV" / "Cấu hình kho"
// thanh 3 muc menu rieng (khoa module "linh-kien-thieu" / "ton-ktv" / "cau-hinh-kho", App.tsx render lai module nay voi forceView,
// quyen di theo "missing-parts"). Module goc chi con 2 tab ca: Báo cáo + Danh sách chi tiết.
export type MissingPartsView = "linh-kien-thieu" | "ton-ktv" | "cau-hinh-kho";

interface LinhKienThieuRow {
  ma_lk: string;
  ten_lk: string | null;
  so_ca: number;
  // GD3 (2026-10-08) - cache cu (truoc v1.423) co the chua co -> optional
  tuoi_max?: number | null;
  tong_tuoi?: number | null;
  so_ca_mb?: number;
  so_ca_mn?: number;
}

// O ton kho: > 0 to dam xanh (dang co hang ma ca van bao thieu -> can dieu chuyen), 0/khong co dong = "0" mo.
// Đợt C (v1.720): ô số tồn trong bảng dùng chung (trước là <td> của bảng tự viết)
function TonKhoSo({ value, loaded }: { value: number | undefined; loaded: boolean }) {
  if (!loaded) return <span className="text-xs text-[var(--ink-400)]">…</span>;
  const v = value ?? 0;
  return <span className={`text-xs ${v > 0 ? "font-bold text-[var(--teal-600)]" : "text-[var(--ink-400)]"}`}>{fmtSl(v)}</span>;
}

// GD3 ton kho linh kien (2026-10-08): phan loai TUNG ma LK dang thieu theo "viec can lam" (loai tru nhau, thu tu uu
// tien xu ly) + 1 co doc lap "lech mien". Ton = ton cuoi ky MISA keo tu linh-kien-app (MB/MN theo tab Cấu hình kho).
type TinhTrangLk = "co-hang-kho" | "chi-ktv" | "het-chua-po" | "het-po-tre" | "het-cho-po";
const TINH_TRANG_LK: Record<TinhTrangLk, { label: string; mo_ta: string; tone: "teal" | "amber" | "coral" | "orange" | "gray" }> = {
  "co-hang-kho": { label: tr("Kho có hàng"), mo_ta: tr("Tồn MB/MN > 0 mà ca vẫn báo thiếu → điều chuyển ngay"), tone: "teal" },
  "chi-ktv": { label: tr("Chỉ KTV đang giữ"), mo_ta: tr("Kho MB/MN hết, KTV còn hàng → điều phối KTV"), tone: "amber" },
  "het-chua-po": { label: tr("Hết hàng, chưa có PO"), mo_ta: tr("Kho + KTV đều 0 và chưa có PO → cần đặt hàng"), tone: "coral" },
  "het-po-tre": { label: tr("Hết hàng, PO trễ"), mo_ta: tr("Có PO nhưng đã quá ngày dự kiến hàng về"), tone: "orange" },
  "het-cho-po": { label: tr("Hết hàng, chờ PO"), mo_ta: tr("Có PO, chưa tới ngày dự kiến (hoặc PO chưa ghi ngày)"), tone: "gray" },
};

// "dd/mm/yyyy[ hh:mm]" hoac "yyyy-mm-dd..." -> "yyyy-mm-dd" (so sanh chuoi voi hom nay); khong doc duoc -> null.
function ngaySheet(v: string | undefined): string | null {
  if (!v) return null;
  const a = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (a) return `${a[3]}-${a[2].padStart(2, "0")}-${a[1].padStart(2, "0")}`;
  const b = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return b ? `${b[1]}-${b[2]}-${b[3]}` : null;
}

// Tab "Linh kien thieu": gom nhom ca "dang ton" theo ma linh kien (backend /linh-kien-thieu), doi
// chieu voi du lieu PO/mua hang/bao hanh dong bo tu Google Sheet (usePurchaseWarrantyData - CHI co o
// frontend, khong co o backend nen doi chieu hoan toan phia client, giong CaseDetail.tsx). CHOT
// 2026-08-16 (sau khi hoi lai chu he thong): khong tach "ngay ve kho HN/kho HCM" rieng vi du lieu that
// chua xac nhan duoc co tach theo kho hay khong - dung dung 2 truong san co "Kho can dat hang" +
// "Ngay ve gan nhat toan quoc".
function LinhKienThieuTab({ rows, isLoading }: { rows: LinhKienThieuRow[]; isLoading: boolean }) {
  const { poDatHang, isSyncing, poSyncedAt, poError, refreshAll } = usePurchaseWarrantyData();
  const addToast = useToast();
  const moHoSo = useMoHoSoLinhKien();
  // Dong bo thu cong (2026-10-03): du lieu PO doc tu Google Sheet va luu cache IndexedDB cua TUNG trinh
  // duyet (TTL 2 gio) - 1 lan tai hong tung lam ca bang hien "Chua co PO" ma khong co cach nao tai lai.
  const [syncingPo, setSyncingPo] = useState(false);
  async function dongBoPo() {
    setSyncingPo(true);
    try {
      await refreshAll();
      addToast(tr("Đã đồng bộ lại dữ liệu PO / mua hàng / bảo hành từ Google Sheet."));
    } catch (err) {
      addToast(tr("Không đồng bộ được: {0}", err instanceof Error ? err.message : String(err)));
    } finally {
      setSyncingPo(false);
    }
  }
  const [search, setSearch] = useState("");
  // Ton kho MB/MN theo ma hang (keo tu linh-kien-app, 2026-10-08) - ma_lk o day = ma hang MISA (cung bo ma).
  const { map: tonKho } = useTonKhoTongHop();

  // 2026-12-16 (chu he thong): "Linh kiện thiếu cũng cho xem PO đã hủy khi bấm" - mac dinh BO PO huy / SL dat = 0 (poBiHuy, giong
  // Ho so linh kien) khoi cot PO / PO moi nhat / tinh trang; bam nut tren thanh loc thi tinh ca PO huy nhu truoc.
  const [xemPoHuy, setXemPoHuy] = useState(false);
  const enriched = useMemo(
    () =>
      rows.map((r) => {
        const poTatCa = matchPoDatHangByLinhKien(r.ma_lk, poDatHang);
        const soPoHuy = poTatCa.filter(poBiHuy).length;
        const po = xemPoHuy || soPoHuy === 0 ? poTatCa : poTatCa.filter((x) => !poBiHuy(x));
        // Uu tien PO cap nhat/tao gan nhat de hien tom tat 1 dong o bang danh sach - xem het trong modal chi tiet.
        // So theo khoa yyyy-mm-dd (fix 2026-10-20: truoc so chuoi "dd/mm/yyyy" -> 05/10 bi coi cu hon 28/09).
        const latestPo = [...po].sort((a, b) => poSortKey(b.ngayCapNhat || b.ngayTao).localeCompare(poSortKey(a.ngayCapNhat || a.ngayTao)))[0] as SheetRow | undefined;
        const t = tonKho?.get(r.ma_lk);
        const tonMb = t?.ton_mb ?? 0;
        const tonMn = t?.ton_mn ?? 0;
        const tonKtv = t?.ton_ktv ?? 0;
        const homNay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
        const ngayVe = ngaySheet(latestPo?.ngayDuKienGanNhat);
        const tinhTrang: TinhTrangLk | null = !tonKho
          ? null
          : tonMb + tonMn > 0
            ? "co-hang-kho"
            : tonKtv > 0
              ? "chi-ktv"
              : po.length === 0
                ? "het-chua-po"
                : ngayVe && ngayVe < homNay
                  ? "het-po-tre"
                  : "het-cho-po";
        // Ca thieu o mien nay nhung kho mien nay het, kho mien kia con -> dieu chuyen lien mien.
        const lechMien = !!tonKho && (((r.so_ca_mb ?? 0) > 0 && tonMb <= 0 && tonMn > 0) || ((r.so_ca_mn ?? 0) > 0 && tonMn <= 0 && tonMb > 0));
        return { ...r, po, soPoHuy, latestPo, tonMb, tonMn, tonKtv, tinhTrang, lechMien };
      }),
    [rows, poDatHang, tonKho, xemPoHuy],
  );
  const soMaCoPoHuy = useMemo(() => enriched.filter((r) => r.soPoHuy > 0).length, [enriched]);

  // The bao cao hanh dong (GD3): bam 1 the = loc bang theo dung nhom do, bam lai = bo loc.
  const [locTinhTrang, setLocTinhTrang] = useState<TinhTrangLk | "lech-mien" | null>(null);
  const [sapXep, setSapXep] = useState("so-ca");
  const demTinhTrang = useMemo(() => {
    const m: Record<string, { ma: number; ca: number }> = {};
    for (const r of enriched) {
      for (const k of [r.tinhTrang, r.lechMien ? "lech-mien" : null]) {
        if (!k) continue;
        m[k] ??= { ma: 0, ca: 0 };
        m[k].ma += 1;
        m[k].ca += r.so_ca;
      }
    }
    return m;
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = enriched
      .filter((r) => !locTinhTrang || (locTinhTrang === "lech-mien" ? r.lechMien : r.tinhTrang === locTinhTrang))
      .filter((r) => !q || r.ma_lk.toLowerCase().includes(q) || (r.ten_lk ?? "").toLowerCase().includes(q));
    if (sapXep === "uu-tien") return [...list].sort((a, b) => (b.tong_tuoi ?? 0) - (a.tong_tuoi ?? 0));
    if (sapXep === "lau-nhat") return [...list].sort((a, b) => (b.tuoi_max ?? 0) - (a.tuoi_max ?? 0));
    return list;
  }, [enriched, search, locTinhTrang, sapXep]);

  function xuatExcel() {
    exportRowsToExcel(
      filtered.map((r) => ({
        ma_lk: r.ma_lk,
        ten_lk: r.ten_lk ?? "",
        so_ca: r.so_ca,
        so_ca_mb: r.so_ca_mb ?? "",
        so_ca_mn: r.so_ca_mn ?? "",
        tuoi_max: r.tuoi_max ?? "",
        tong_tuoi: r.tong_tuoi ?? "",
        ton_mb: r.tonMb,
        ton_mn: r.tonMn,
        ton_ktv: r.tonKtv,
        tinh_trang: r.tinhTrang ? TINH_TRANG_LK[r.tinhTrang].label : "",
        lech_mien: r.lechMien ? "Có" : "",
        so_po: r.po.length,
        kho_can_dat: r.latestPo?.khoCanDat ?? "",
        ngay_du_kien: r.latestPo?.ngayDuKienGanNhat ?? "",
      })),
      "linh_kien_thieu_ton_kho.xlsx",
      "Data",
      {
        ma_lk: "Mã LK",
        ten_lk: "Tên linh kiện",
        so_ca: "Số ca thiếu",
        so_ca_mb: "Ca MB",
        so_ca_mn: "Ca MN",
        tuoi_max: "Ca lâu nhất (ngày)",
        tong_tuoi: "Tổng ngày chờ",
        ton_mb: "Tồn kho MB",
        ton_mn: "Tồn kho MN",
        ton_ktv: "Tồn KTV",
        tinh_trang: "Tình trạng",
        lech_mien: "Lệch miền",
        so_po: "Số PO",
        kho_can_dat: "Kho cần đặt",
        ngay_du_kien: "Ngày dự kiến hàng về",
      },
    );
  }


  return (
    <Card className="p-3 mt-3">
      <div className="mb-2 flex items-start justify-between gap-2 flex-wrap">
        <div>
          <div className="font-display font-bold text-sm">{tr("Danh sách linh kiện đang thiếu")}</div>
          <div className="text-xs text-[var(--ink-400)] mt-0.5">
            {tr("Bấm vào 1 dòng để mở Hồ sơ linh kiện: tồn từng kho / KTV đang giữ, ca đang thiếu, ticket thiếu hàng, lịch sử đặt hàng, PO.")}</div>
          <div className="mt-1">
            <TonKhoSyncBar />
          </div>
          <div className="text-xs mt-0.5">
            {isSyncing || syncingPo ? (
              <span className="text-[var(--ink-400)]">{tr("Đang đồng bộ PO…")}</span>
            ) : poError && poDatHang.length === 0 ? (
              <span className="text-[var(--coral-500)] font-semibold">{tr("Không tải được dữ liệu PO (")}{poError}{tr(") — bấm \"Đồng bộ PO\" để thử lại.")}</span>
            ) : (
              <span className={poDatHang.length === 0 ? "text-[var(--coral-500)] font-semibold" : "text-[var(--ink-400)]"}>
                PO: {poDatHang.length.toLocaleString("vi-VN")}  {tr("dòng")}{poSyncedAt ? " " + tr("· đồng bộ lúc {0}", fmtDateTime(poSyncedAt)) : ""}
              </span>
            )}
          </div>
        </div>
        <LocTren className="flex items-center gap-2">
          {/* GĐ3 (v1.712): khung mới -> "Đồng bộ PO" ở thanh việc đáy */}
          {!KHUNG_MOI && (
          <Btn size="sm" variant="ghost" onClick={dongBoPo} disabled={syncingPo || isSyncing}>
            {syncingPo ? tr("⏳ Đang đồng bộ…") : tr("🔄 Đồng bộ PO")}
          </Btn>
          )}
          {KHUNG_MOI && (
            <ThanhViec
              buoc={tr("Linh kiện đang thiếu")}
              moTa={poSyncedAt ? tr("PO đồng bộ lúc {0}", fmtDateTime(poSyncedAt)) : tr("Bấm 1 dòng để mở Hồ sơ linh kiện")}
              chinh={{ label: syncingPo ? tr("⏳ Đang đồng bộ…") : tr("🔄 Đồng bộ PO"), onClick: () => void dongBoPo(), tat: syncingPo || isSyncing }}
            />
          )}
          <IdSerialSearchInput value={search} onChange={setSearch} placeholder={tr("Tìm theo mã/tên linh kiện…")} />
          {soMaCoPoHuy > 0 && (
            <button
              type="button"
              onClick={() => setXemPoHuy((v) => !v)}
              className="rounded-full px-3 py-1 text-xs font-semibold border whitespace-nowrap"
              style={xemPoHuy ? { borderColor: "var(--coral-500)", color: "var(--coral-600)", background: "var(--coral-100)" } : { borderColor: "var(--line)", color: "var(--ink-500)" }}
              title={xemPoHuy ? tr("Đang tính cả PO đã hủy / SL đặt = 0 vào cột PO và tình trạng — bấm để bỏ ra") : tr("{0} mã có PO đã hủy / SL đặt = 0 (đang bỏ ra) — bấm để tính vào", soMaCoPoHuy)}
            >
              {xemPoHuy ? tr("▴ Ẩn PO hủy / SL 0") : tr("▾ Xem PO hủy / SL 0 ({0} mã)", soMaCoPoHuy)}
            </button>
          )}
          <Select
            value={sapXep}
            onChange={setSapXep}
            options={[
              { value: "so-ca", label: tr("Sắp xếp: nhiều ca nhất") },
              { value: "uu-tien", label: tr("Sắp xếp: ưu tiên (tổng ngày chờ)") },
              { value: "lau-nhat", label: tr("Sắp xếp: ca chờ lâu nhất") },
            ]}
          />
          <Btn size="sm" variant="ghost" onClick={xuatExcel}>
            {tr("⬇ Xuất Excel")}</Btn>
        </LocTren>
      </div>
      {tonKho && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-3">
          {(Object.keys(TINH_TRANG_LK) as TinhTrangLk[]).map((k) => (
            <div key={k} title={TINH_TRANG_LK[k].mo_ta}>
              <StatCard
                size="sm"
                label={TINH_TRANG_LK[k].label}
                value={demTinhTrang[k]?.ma ?? 0}
                sub={tr("{0} ca đang chờ", demTinhTrang[k]?.ca ?? 0)}
                tone={TINH_TRANG_LK[k].tone}
                muted={!demTinhTrang[k]}
                active={locTinhTrang === k}
                onClick={() => setLocTinhTrang((v) => (v === k ? null : k))}
              />
            </div>
          ))}
          <div title={tr("Ca thiếu ở miền này nhưng kho miền này hết, kho miền kia còn → điều chuyển liên miền")}>
            <StatCard
              size="sm"
              label={tr("Lệch tồn giữa miền")}
              value={demTinhTrang["lech-mien"]?.ma ?? 0}
              sub={tr("{0} ca đang chờ", demTinhTrang["lech-mien"]?.ca ?? 0)}
              tone="ocean"
              muted={!demTinhTrang["lech-mien"]}
              active={locTinhTrang === "lech-mien"}
              onClick={() => setLocTinhTrang((v) => (v === "lech-mien" ? null : "lech-mien"))}
            />
          </div>
        </div>
      )}
      {/* Đợt C (v1.720): bảng dùng chung - lọc / sắp xếp trên tiêu đề cột; không sắp theo cột thì giữ thứ tự ô "Sắp xếp" */}
      <BangMay<(typeof filtered)[number]>
        rows={filtered}
        isLoading={isLoading}
        rowKey={(r) => r.ma_lk}
        onRowClick={(r) => moHoSo?.(r.ma_lk, r.ten_lk)}
        chinh
        storageKey="missing-parts-lk-thieu"
        tieuDe={tr("Linh kiện đang thiếu")}
        emptyText={enriched.length === 0 ? tr("Không có linh kiện nào đang thiếu.") : tr("Không tìm thấy linh kiện phù hợp.")}
        cot={[
          { key: "ma_lk", header: tr("Mã LK"), kieu: "text", render: (r) => <span className="font-mono font-semibold text-[var(--ocean-600)]">{r.ma_lk}</span> },
          { key: "ten_lk", header: tr("Tên linh kiện"), kieu: "text", render: (r) => r.ten_lk ?? <span className="text-[var(--ink-400)] italic text-xs">{tr("Không rõ (mã ngoài danh mục)")}</span> },
          {
            key: "so_ca",
            header: tr("Số ca đang báo thiếu"),
            kieu: "number",
            render: (r) => (
              <>
                <Pill tone="coral">{r.so_ca}</Pill>
                {r.so_ca_mb || r.so_ca_mn ? (
                  <span className="ml-1 text-[10px] text-[var(--ink-400)] whitespace-nowrap">
                    MB {r.so_ca_mb ?? 0} · MN {r.so_ca_mn ?? 0}
                  </span>
                ) : null}
              </>
            ),
          },
          { key: "tuoi_max", header: tr("Ca lâu nhất"), kieu: "number", className: "text-right", render: (r) => <span className="text-xs">{r.tuoi_max != null ? tr("{0} ngày", r.tuoi_max) : "—"}</span> },
          { key: "tonMb", header: tr("Tồn kho MB"), kieu: "number", className: "text-right", render: (r) => <TonKhoSo value={r.tonMb} loaded={!!tonKho} /> },
          { key: "tonMn", header: tr("Tồn kho MN"), kieu: "number", className: "text-right", render: (r) => <TonKhoSo value={r.tonMn} loaded={!!tonKho} /> },
          { key: "tonKtv", header: tr("Tồn KTV"), kieu: "number", className: "text-right", render: (r) => <TonKhoSo value={r.tonKtv} loaded={!!tonKho} /> },
          {
            key: "tinhTrang",
            header: tr("Tình trạng"),
            kieu: "list",
            lay: (r) => (r.tinhTrang ? TINH_TRANG_LK[r.tinhTrang].label : null),
            render: (r) => (
              <span className="text-xs whitespace-nowrap">
                {r.tinhTrang && <Badge tone={TINH_TRANG_LK[r.tinhTrang].tone}>{TINH_TRANG_LK[r.tinhTrang].label}</Badge>}
                {r.lechMien && (
                  <span className="ml-1">
                    <Badge tone="ocean">{tr("Lệch miền")}</Badge>
                  </span>
                )}
              </span>
            ),
          },
          { key: "kho_can_dat", header: tr("Kho cần đặt hàng"), kieu: "list", lay: (r) => r.latestPo?.khoCanDat || null, render: (r) => <span className="text-xs">{r.latestPo?.khoCanDat || "—"}</span> },
          { key: "ngay_du_kien", header: tr("Ngày dự kiến hàng về"), kieu: "date", lay: (r) => r.latestPo?.ngayDuKienGanNhat || null, render: (r) => <span className="text-xs">{r.latestPo?.ngayDuKienGanNhat || "—"}</span> },
          { key: "ngay_ve_tq", header: tr("Ngày về gần nhất toàn quốc"), kieu: "date", lay: (r) => r.latestPo?.ngayVeGanNhatToanQuoc || null, render: (r) => <span className="text-xs">{r.latestPo?.ngayVeGanNhatToanQuoc || "—"}</span> },
          { key: "sl_ve", header: tr("SL hàng về dự kiến"), kieu: "text", lay: (r) => r.latestPo?.soLuongDat || null, render: (r) => <span className="text-xs">{r.latestPo?.soLuongDat || "—"}</span> },
          {
            key: "po",
            header: "PO",
            kieu: "number",
            lay: (r) => r.po.length,
            render: (r) => (
              <span className="text-xs font-semibold">
                {r.po.length === 0 ? (
                  <span className="text-[var(--ink-400)] italic font-normal">{tr("Chưa có PO")}</span>
                ) : (
                  <span className="text-[var(--ocean-500)]">{r.po.length > 1 ? `+${r.po.length} PO →` : "Xem →"}</span>
                )}
                {r.soPoHuy > 0 && (
                  <span className="ml-1 font-normal" style={{ color: xemPoHuy ? "var(--coral-600)" : "var(--ink-400)" }} title={tr("PO đã hủy / SL đặt = 0")}>
                    {xemPoHuy ? tr("(gồm {0} hủy)", r.soPoHuy) : tr("· {0} hủy", r.soPoHuy)}
                  </span>
                )}
              </span>
            ),
          },
        ]}
      />

    </Card>
  );
}

const AGE_BUCKETS: { key: string; label: string; tuoiTu?: string; tuoiDen?: string }[] = [
  { key: "", label: tr("Tất cả tuổi tồn") },
  { key: "gt-1", label: tr("Tồn trên 1 ngày"), tuoiTu: "1" },
  { key: "gt-3", label: tr("Tồn trên 3 ngày"), tuoiTu: "3" },
  { key: "gt-5", label: tr("Tồn trên 5 ngày"), tuoiTu: "5" },
  { key: "gt-7", label: tr("Tồn trên 7 ngày"), tuoiTu: "7" },
  // v1.769 (chu he thong): "thêm lựa chọn trên 14 ngày" - backend tuoi_tu da nhan so bat ky.
  { key: "gt-14", label: tr("Tồn trên 14 ngày"), tuoiTu: "14" },
  { key: "custom", label: tr("Tùy chỉnh…") },
];

const KHU_VUC_BUCKET_COLS: { key: keyof KhuVucRow; label: string; tuoiTu?: string }[] = [
  { key: "tren_3", label: tr("Trên 3 ngày"), tuoiTu: "3" },
  { key: "tren_5", label: tr("Trên 5 ngày"), tuoiTu: "5" },
  { key: "tren_7", label: tr("Trên 7 ngày"), tuoiTu: "7" },
  { key: "tren_14", label: tr("Trên 14 ngày"), tuoiTu: "14" },
];

export function MissingPartsModule({
  openCase,
  headerExtra,
  forceView,
}: {
  openCase: (id: string, tab?: string) => void;
  /** Mo thang 1 bang lam muc menu rieng (an thanh tab). */
  forceView?: MissingPartsView;
  /** Node DOM cua slot canh tieu de trang (App.tsx) - co thi "portal" bo loc khu vuc/model/doi tac
   * len do thay vi render 1 hang rieng ben duoi (CHOT 2026-08-16, theo yeu cau gop chung len dong
   * tieu de). */
  headerExtra?: HTMLElement | null;
}) {
  const auth = useAuth();
  const myAreas = auth.status === "authenticated" ? auth.user.khu_vuc_phu_trach : [];
  const [viewLuu, setView] = useLocalStorageState("filters:missing-parts-view", "bao-cao");
  // View cu da luu tren may (linh-kien-thieu / cau-hinh-kho...) khong con la tab -> ve "Báo cáo".
  const view: string = forceView ?? (VIEWS.some((v) => v.key === viewLuu) ? viewLuu : "bao-cao");
  const navigate = useNavigate();
  const [trangThai, setTrangThai] = useLocalStorageState("filters:missing-parts-trang-thai", "dang-ton");
  const [page, setPage] = useState(1);
  const [khuVucFilterLuu, setKhuVucFilter] = useLocalStorageState("filters:missing-parts-khu-vuc", "");
  // Nuoc khac VN: "Tất cả DVBH" = "Tất cả khu vực" (lib/phamVi.ts khuVucHieuLuc), gia tri da luu giu nguyen.
  const khuVucFilter = useKhuVucHieuLuc(khuVucFilterLuu);
  // CHOT 2026-08-12: bo loc chung "Model"/"Doi tac" - doc lap voi reportDim (dim CHI dung de nhom
  // bang pivot/drill-down, khong phai bo loc dai han) - ap dung dong thoi cho ca bao cao pivot lan
  // "Danh sach chi tiet", giong y nghia cua khuVucFilter.
  const [modelFilter, setModelFilter] = useLocalStorageState("filters:missing-parts-model", "");
  const [doiTacFilter, setDoiTacFilter] = useLocalStorageState("filters:missing-parts-doi-tac", "");
  const [reportDim, setReportDim] = useLocalStorageState("filters:missing-parts-report-dim", "khu_vuc");
  const [drillDim, setDrillDim] = useState("khu_vuc");
  const [drillValue, setDrillValue] = useState("");
  const [ageBucketKey, setAgeBucketKey] = useLocalStorageState("filters:missing-parts-age-bucket", "gt-3");
  const [tuoiTuCustom, setTuoiTuCustom] = useState("");
  const [tuoiDenCustom, setTuoiDenCustom] = useState("");
  const [idSearch, setIdSearch] = useState("");
  // CHOT 2026-08-12: nut filter nhanh "Loc tong, BCN" (gop 2 Model, khong the chon qua Select don gia
  // tri modelFilter o tren) - rieng biet, loai tru lan nhau voi modelFilter (chon 1 trong 2).
  const [quickFilterLocTongBcn, setQuickFilterLocTongBcn] = useState(false);
  // CHOT: nut filter nhanh the "SL KH VIP" - loc danh sach chi tiet theo c.nhom_kh LIKE '%VIP%'
  // (backend param nhom_kh_group=vip), doc lap voi quickFilterLocTongBcn (co the bat ca 2 cung luc).
  const [quickFilterVip, setQuickFilterVip] = useState(false);
  const pageSize = 10;

  // Chi gui dim/dim_value cho danh sach chi tiet khi drill-down tu 1 dong KHONG phai khu_vuc -
  // khu_vuc da co san co che loc rieng (khuVucFilter) tu truoc gio.
  const dimFilter = drillDim !== "khu_vuc" ? { dim: drillDim, dim_value: drillValue } : {};
  // Drill-down dong "Tinh" (2026-10-10): danh sach dang ton loc qua "dg_loc" (gia tri tho theo che do cu/moi).
  const diaGioi = useDiaGioiLoc();
  const dimQuery = drillDim === "tinh" ? { dg_loc: diaGioi.buildDgLoc([drillValue]) ?? undefined } : dimFilter;

  const ageRange =
    ageBucketKey === "custom"
      ? { tuoiTu: tuoiTuCustom || undefined, tuoiDen: tuoiDenCustom || undefined }
      : { tuoiTu: AGE_BUCKETS.find((b) => b.key === ageBucketKey)?.tuoiTu, tuoiDen: AGE_BUCKETS.find((b) => b.key === ageBucketKey)?.tuoiDen };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["missing-parts", page, khuVucFilter, modelFilter, doiTacFilter, quickFilterLocTongBcn, quickFilterVip, ageRange.tuoiTu, ageRange.tuoiDen, drillDim, drillValue, dimQuery, idSearch],
    queryFn: () =>
      api.get<Paged<MissingPartCase>>(
        `/missing-parts${buildQuery({
          page,
          pageSize,
          khu_vuc: khuVucFilter,
          nhom_san_pham: quickFilterLocTongBcn ? undefined : modelFilter,
          nhom_san_pham_group: quickFilterLocTongBcn ? "loc_tong_bcn" : undefined,
          nhom_kh_group: quickFilterVip ? "vip" : undefined,
          doi_tac: doiTacFilter,
          tuoi_tu: ageRange.tuoiTu,
          tuoi_den: ageRange.tuoiDen,
          id: idSearch || undefined,
          ...dimQuery,
        })}`,
      ),
    enabled: view === "danh-sach" && trangThai === "dang-ton",
  });
  const { data: khuVucOptions } = useQuery({
    queryKey: ["dashboard-filters"],
    queryFn: () => api.get<{ khuVuc: string[]; hang: string[]; nhomSanPham: (string | null)[]; doiTac: (string | null)[] }>("/dashboard/filters"),
  });
  // CHOT 2026-08-12: dem rieng so ca "Loc tong, BCN" cho nut filter nhanh (doc lap voi modelFilter -
  // luon hien dung so ca thuc te thuoc nhom nay du dang chon Model nao khac tren Select), chi tra
  // theo khu_vuc/doi_tac dang loc (giong "Ca dang cho linh kien" dung chung 1 kieu voi bo loc chung).
  // CHOT 2026-09-04: gate theo dung view/trangThai dang xem - truoc day 4 query nay (locTongBcnStats,
  // nhomKhStats, linhKienThieuQuery, khuVucStats ben duoi) chay KHONG DIEU KIEN ngay khi module mount,
  // du dang xem tab nao, cong don tai vao dung luc voi query danh sach chinh - gop phan lam "Danh sach
  // chi tiet" cam giac lag (nhat_ky_lam_viec.md 2026-09-04). 2 the "Loc tong"/"SL KH VIP" chi hien o
  // view=danh-sach + trangThai=dang-ton (xem JSX ben duoi) nen enabled khop dung dieu kien do.
  const { data: locTongBcnStats } = useQuery({
    queryKey: ["missing-parts-by-khu-vuc", khuVucFilter, doiTacFilter, "nhom_san_pham", "loc-tong-bcn-quick-count"],
    queryFn: () => api.get<{ rows: KhuVucRow[] }>(`/missing-parts/by-khu-vuc${buildQuery({ khu_vuc: khuVucFilter, doi_tac: doiTacFilter, dim: "nhom_san_pham" })}`),
    enabled: view === "danh-sach" && trangThai === "dang-ton",
  });
  const locTongBcnCount = (locTongBcnStats?.rows ?? []).filter((r) => r.nhom === "Lọc tổng").reduce((s, r) => s + r.tong_ton, 0);
  // CHOT 2026-08-16: "SL KH VIP" thay cho the "Gia tri LK du kien" cu - dung chung 1 kieu voi
  // locTongBcnCount o tren (goi lai /by-khu-vuc voi dim="nhom_kh", cong don cac nhom co chua "VIP").
  const { data: nhomKhStats } = useQuery({
    queryKey: ["missing-parts-by-khu-vuc", khuVucFilter, doiTacFilter, "nhom_kh", "vip-quick-count"],
    queryFn: () => api.get<{ rows: KhuVucRow[] }>(`/missing-parts/by-khu-vuc${buildQuery({ khu_vuc: khuVucFilter, doi_tac: doiTacFilter, dim: "nhom_kh" })}`),
    enabled: view === "danh-sach" && trangThai === "dang-ton",
  });
  const slKhVip = (nhomKhStats?.rows ?? []).filter((r) => (r.nhom ?? "").toUpperCase().includes("VIP")).reduce((s, r) => s + r.tong_ton, 0);
  // Danh sach linh kien thieu gom nhom tu TOAN BO backlog dang mo (khong gioi han theo trang hien
  // tai nhu soMaLinhKien cu) - dung cho ca the "Ma LK thieu" (so luong, view=danh-sach) lan tab "Linh
  // kien thieu" (view=linh-kien-thieu) - enabled ca 2, chi tat khi dang o tab "Bao cao".
  const layTonKhoTongHop = useLayTonKhoTongHop();
  const linhKienThieuQuery = useQuery({
    queryKey: ["missing-parts-linh-kien-thieu", khuVucFilter, modelFilter, doiTacFilter, quickFilterLocTongBcn],
    queryFn: () =>
      api.get<{ rows: LinhKienThieuRow[] }>(
        `/missing-parts/linh-kien-thieu${buildQuery({
          khu_vuc: khuVucFilter,
          nhom_san_pham: quickFilterLocTongBcn ? undefined : modelFilter,
          nhom_san_pham_group: quickFilterLocTongBcn ? "loc_tong_bcn" : undefined,
          doi_tac: doiTacFilter,
        })}`,
      ),
    enabled: view === "danh-sach" || view === "linh-kien-thieu" || view === "ton-ktv",
  });
  // Tab "Tồn trên tay KTV" (2026-12-14): ma LK -> so ca dang thieu (cung bo loc thanh tren voi tab "Linh kiện thiếu").
  const soCaThieuTheoMa = useMemo(() => new Map((linhKienThieuQuery.data?.rows ?? []).map((r) => [r.ma_lk, r.so_ca])), [linhKienThieuQuery.data]);
  // Dung cho bang pivot tab "Bao cao" LAN the "Ton >7 ngay" o tab "Danh sach chi tiet" (khuVucTotal.tren_7
  // ben duoi) - chi tat khi dang o tab "Linh kien thieu" (khong dung toi ca 2 cho do).
  const { data: khuVucStats } = useQuery({
    queryKey: ["missing-parts-by-khu-vuc", khuVucFilter, modelFilter, doiTacFilter, reportDim],
    queryFn: () =>
      api.get<{ rows: KhuVucRow[] }>(`/missing-parts/by-khu-vuc${buildQuery({ khu_vuc: khuVucFilter, nhom_san_pham: modelFilter, doi_tac: doiTacFilter, dim: reportDim })}`),
    enabled: view !== "linh-kien-thieu" && view !== "cau-hinh-kho" && view !== "ton-ktv",
  });

  // Dong "Tong cong" dau bang - cong don cac cot so tren cac dong dang hien. "so_ma_linh_kien" KHONG
  // cong duoc (COUNT DISTINCT ma linh kien - 1 ma co the xuat hien o nhieu nhom khac nhau, cong don
  // se bi dem trung), de trong (—) thay vi hien so sai.
  const khuVucTotal = useMemo(() => {
    const rows = khuVucStats?.rows ?? [];
    const sum = (key: keyof KhuVucRow) => rows.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
    return {
      tong_ton: sum("tong_ton"),
      tren_3: sum("tren_3"),
      tren_5: sum("tren_5"),
      tren_7: sum("tren_7"),
      tren_14: sum("tren_14"),
      tong_gia_tri_linh_kien: sum("tong_gia_tri_linh_kien"),
      lo_ke_hoach: sum("lo_ke_hoach"),
    };
  }, [khuVucStats]);

  // Cot dau tien sap A-Z.
  // Nhom theo "Tinh" (2026-10-10): gom cap tho (tinh, tinh_moi) theo che do "Dia gioi cu / moi"; "so_ma_linh_kien"
  // (COUNT DISTINCT) khong cong duoc khi 1 nhom gop nhieu cap tho -> de trong.
  const sortedKhuVucRows: (Omit<KhuVucRow, "so_ma_linh_kien"> & { so_ma_linh_kien: number | null; _dg?: string })[] =
    reportDim === "tinh"
      ? gomTheoDiaGioi(khuVucStats?.rows ?? [], (r) => r.nhom, diaGioi.mode, diaGioi.idx)
          .map((g) => ({ ...congDong(g.rows, { nhom: g.label }), so_ma_linh_kien: g.rows.length === 1 ? g.rows[0].so_ma_linh_kien : null, _dg: g.value }))
          .sort((a, b) => soSanhTen(a.nhom, b.nhom))
      : reportDim === "khu_vuc"
        ? gopTheoKhuVuc<Omit<KhuVucRow, "so_ma_linh_kien"> & { so_ma_linh_kien: number | null }>(khuVucStats?.rows ?? [], (r) => r.nhom, (ds, k) => ({ ...congDong(ds, { nhom: k }), so_ma_linh_kien: ds.length === 1 ? ds[0].so_ma_linh_kien : null })).map((r) => ({ ...r, _dg: r._kv }))
        : [...(khuVucStats?.rows ?? [])].sort((a, b) => soSanhNhom(a.nhom, b.nhom));

  function drillDown(value: string, opts?: { tuoiTu?: string; tuoiDen?: string }) {
    if (reportDim === "khu_vuc") {
      setKhuVucFilter(value);
      setDrillDim("khu_vuc");
      setDrillValue("");
    } else {
      setDrillDim(reportDim);
      setDrillValue(value);
    }
    setTrangThai("dang-ton");
    setPage(1);
    if (opts) {
      const preset = AGE_BUCKETS.find((b) => b.tuoiTu === opts.tuoiTu && b.tuoiDen === opts.tuoiDen);
      setAgeBucketKey(preset?.key ?? "custom");
      setTuoiTuCustom(opts.tuoiTu ?? "");
      setTuoiDenCustom(opts.tuoiDen ?? "");
    } else {
      setAgeBucketKey("");
    }
    setView("danh-sach");
  }

  // Khop dung cot hien tren PaginatedTable "columns" ben duoi (rows thuc te la nguyen CaseRow +
  // cac field last_* tu giai_trinh, xem SELECT_COLS o backend/src/routes/missingParts.ts).
  const EXPORT_LABELS: Record<string, string> = {
    ...CASE_FIELD_LABELS,
    last_linh_kien_thieu: "Mã linh kiện thiếu",
    ten_linh_kien_thieu: "Tên linh kiện thiếu",
    ton_kho_mb: "Tồn kho MB",
    ton_kho_mn: "Tồn kho MN",
    so_po: "Số PO (còn hiệu lực)",
    so_po_huy: "Số PO hủy / SL 0",
    last_ngay_yeu_cau_co_hang: "Ngày yêu cầu có hàng",
    last_ngay_du_kien_hoan_thanh: "Ngày dự kiến HT",
    last_ly_do_cham: "Lý do tồn gần nhất",
    tuoi_ton: "Tuổi tồn",
  };

  // Khop dung thead cua bang pivot "Bao cao linh kien ton theo ..." o duoi (cot "nhom" doi ten theo
  // dim dang chon).
  const KHU_VUC_EXPORT_LABELS: Record<string, string> = {
    nhom: REPORT_DIM_OPTIONS.find((d) => d.value === reportDim)?.label ?? "Nhóm",
    tong_ton: "Tổng tồn",
    ...Object.fromEntries(KHU_VUC_BUCKET_COLS.map((c) => [c.key, c.label])),
    tong_gia_tri_linh_kien: "Giá trị linh kiện dự kiến",
    so_ma_linh_kien: "Số mã linh kiện",
    lo_ke_hoach: "Lỡ kế hoạch",
  };

  async function handleExport() {
    const all = await api.get<Paged<MissingPartCase>>(
      `/missing-parts${buildQuery({
        page: 1,
        pageSize: 5000,
        khu_vuc: khuVucFilter,
        nhom_san_pham: quickFilterLocTongBcn ? undefined : modelFilter,
        nhom_san_pham_group: quickFilterLocTongBcn ? "loc_tong_bcn" : undefined,
        nhom_kh_group: quickFilterVip ? "vip" : undefined,
        doi_tac: doiTacFilter,
        tuoi_tu: ageRange.tuoiTu,
        tuoi_den: ageRange.tuoiDen,
        id: idSearch || undefined,
        ...dimFilter,
      })}`,
    );
    // 3 cot canh "Linh kiện thiếu" (2026-10-29): ten LK + ton kho MB/MN cua chinh ma do - lay DUNG nguon tab "Linh kiện
    // thiếu" (ten = danh sach ma thieu da tai, join danh muc linh_kien; ton = /ton-kho-lk/tong-hop) -> 2 tab cung con so,
    // khong them truy van D1 theo tung ca. Ca khong co ma / ma khong co trong ton kho -> de trong.
    const tenLk = new Map(((linhKienThieuQuery.data ?? (await linhKienThieuQuery.refetch()).data)?.rows ?? []).map((r) => [r.ma_lk, r.ten_lk ?? ""]));
    const tonKhoMap = await layTonKhoTongHop();
    await exportRowsToExcel(
      all.rows.map((r) => {
        const ma = r.last_linh_kien_thieu ?? "";
        const t = ma ? tonKhoMap.get(ma) : undefined;
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries({ ...r, khu_vuc: shortKhuVuc(r.khu_vuc) })) {
          out[k] = v;
          if (k === "last_linh_kien_thieu") {
            out.ten_linh_kien_thieu = (ma && tenLk.get(ma)) || "";
            out.ton_kho_mb = t ? t.ton_mb : "";
            out.ton_kho_mn = t ? t.ton_mn : "";
            const poMa = ma ? poCaThieu.filter((x) => x.maLinhKienDeXuat === ma || (!!x.maLinhKienGoc && x.maLinhKienGoc === ma)) : [];
            out.so_po = ma ? poMa.filter((x) => !poBiHuy(x)).length : "";
            out.so_po_huy = ma ? poMa.filter(poBiHuy).length : "";
          }
        }
        return out;
      }),
      "ca_thieu_linh_kien.xlsx",
      "Data",
      EXPORT_LABELS,
    );
  }

  // Cot "Tên linh kiện" (2026-10-31): ten theo ma lay tu danh sach tab "Linh kiện thiếu" (cung bo loc, query da bat san o
  // view danh-sach) - khong them truy van D1 theo tung ca, giong cot ten LK trong file Excel.
  const tenLkTheoMa = new Map((linhKienThieuQuery.data?.rows ?? []).map((r) => [r.ma_lk, r.ten_lk ?? ""]));

  // Cot "PO" (2026-12-16, chu he thong: "Thêm cột PO" + "cho xem PO đã hủy khi bấm"): PO cua ma LK thieu lay tu cache PO tren trinh duyet
  // (usePurchaseWarrantyData, cung nguon Linh kien thieu / Ho so linh kien) - khong them truy van D1. Mac dinh bo PO huy / SL 0 (poBiHuy),
  // nut "Xem PO hủy / SL 0" tren thanh tren tinh ca PO huy. Chi la cot hien thi (bang phan trang server, khong loc / sap theo cot nay).
  const { poDatHang: poCaThieu } = usePurchaseWarrantyData();
  const moHoSoCa = useMoHoSoLinhKien();
  const [xemPoHuyCa, setXemPoHuyCa] = useState(false);
  const poTheoMa = useMemo(() => {
    const ma = new Set<string>();
    for (const r of data?.rows ?? []) if (r.last_linh_kien_thieu) ma.add(r.last_linh_kien_thieu);
    const m = new Map<string, { hieuLuc: number; cho: number; huy: number }>();
    if (!ma.size) return m;
    for (const r of poCaThieu) {
      for (const k of [r.maLinhKienDeXuat, r.maLinhKienGoc]) {
        if (!k || !ma.has(k)) continue;
        const x = m.get(k) ?? { hieuLuc: 0, cho: 0, huy: 0 };
        if (poBiHuy(r)) x.huy += 1;
        else {
          x.hieuLuc += 1;
          if (poDangCho(r)) x.cho += 1;
        }
        m.set(k, x);
        break; // 1 PO chi dem 1 lan (ma goc = ma de xuat)
      }
    }
    return m;
  }, [data, poCaThieu]);
  const soCaCoPoHuy = (data?.rows ?? []).filter((r) => (poTheoMa.get(r.last_linh_kien_thieu ?? "")?.huy ?? 0) > 0).length;

  const columns: Column<MissingPartCase>[] = [
    { key: "id", header: "ID", render: (c) => <span className="font-mono text-[var(--ocean-600)] font-semibold">{c.id}</span> },
    {
      key: "khach_hang",
      header: tr("Khách hàng"),
      render: (c) => (
        <>
          {isVipKh(c.nhom_kh) && <VipBadge />}
          {c.khach_hang ?? "—"}
        </>
      ),
    },
    { key: "ky_thuat_vien", header: tr("Kỹ thuật viên"), render: (c) => <span className="text-xs">{ktvHienThi(c) ?? "—"}</span> },
    {
      key: "linh_kien",
      header: tr("Mã linh kiện thiếu"),
      render: (c) => (c.last_linh_kien_thieu ? <Badge tone="amber"><MaLinhKienLink ma={c.last_linh_kien_thieu} /></Badge> : <span className="text-[var(--ink-400)] text-xs italic">{tr("Chưa chọn")}</span>),
    },
    {
      key: "ten_linh_kien",
      header: tr("Tên linh kiện"),
      render: (c) => <span className="text-xs">{(c.last_linh_kien_thieu && tenLkTheoMa.get(c.last_linh_kien_thieu)) || "—"}</span>,
    },
    {
      key: "po",
      header: "PO",
      render: (c) => {
        if (!c.last_linh_kien_thieu) return <span className="text-[var(--ink-400)] text-xs">—</span>;
        const p = poTheoMa.get(c.last_linh_kien_thieu) ?? { hieuLuc: 0, cho: 0, huy: 0 };
        const tong = xemPoHuyCa ? p.hieuLuc + p.huy : p.hieuLuc;
        return (
          <button
            type="button"
            className="text-xs text-left whitespace-nowrap hover:underline"
            title={tr("Mở Hồ sơ linh kiện để xem từng PO")}
            onClick={(e) => {
              e.stopPropagation();
              moHoSoCa?.(c.last_linh_kien_thieu!, tenLkTheoMa.get(c.last_linh_kien_thieu!) || null);
            }}
          >
            {tong === 0 ? (
              <span className="text-[var(--ink-400)] italic">{tr("Chưa có PO")}</span>
            ) : (
              <span className="font-semibold text-[var(--ocean-600)]">
                {tr("{0} PO", tong)}
                {p.cho > 0 && <span className="ml-1 font-normal text-[var(--amber-700)]">{tr("· {0} chờ hàng", p.cho)}</span>}
              </span>
            )}
            {p.huy > 0 && (
              <span className="ml-1" style={{ color: xemPoHuyCa ? "var(--coral-600)" : "var(--ink-400)" }}>
                {xemPoHuyCa ? tr("(gồm {0} hủy)", p.huy) : tr("· {0} hủy", p.huy)}
              </span>
            )}
          </button>
        );
      },
    },
    { key: "ngay_yeu_cau", header: tr("Ngày yêu cầu có hàng"), render: (c) => <span className="text-xs">{fmtDate(c.last_ngay_yeu_cau_co_hang)}</span> },
    { key: "ngay_du_kien", header: tr("Ngày dự kiến HT"), render: (c) => <span className="text-xs">{fmtDate(c.last_ngay_du_kien_hoan_thanh)}</span> },
    { key: "last_ly_do_cham", header: tr("Lý do tồn gần nhất"), render: (c) => <span className="text-xs">{dl(c.last_ly_do_cham) ?? "—"}</span> },
    {
      key: "tuoi_ton",
      header: tr("Tuổi tồn"),
      render: (c) =>
        c.tuoi_ton == null ? (
          <span className="font-mono text-xs text-[var(--ink-400)]">—</span>
        ) : (
          <Pill tone={c.tuoi_ton > 7 ? "coral" : c.tuoi_ton > 3 ? "amber" : "gray"}>{c.tuoi_ton}</Pill>
        ),
    },
    { key: "khu_vuc", header: tr("Khu vực"), render: (c) => shortKhuVuc(c.khu_vuc) },
    { key: "action", header: "", render: () => <span className="text-[var(--ocean-500)] text-xs font-semibold">Xem →</span> },
  ];

  const closedColumns: Column<MissingPartClosedCase>[] = [
    { key: "id", header: "ID", render: (c) => <span className="font-mono text-[var(--ocean-600)] font-semibold">{c.id}</span> },
    { key: "khach_hang", header: tr("Khách hàng"), render: (c) => c.khach_hang ?? "—" },
    {
      key: "linh_kien",
      header: tr("Mã linh kiện thiếu"),
      render: (c) => (c.last_linh_kien_thieu ? <Badge tone="amber"><MaLinhKienLink ma={c.last_linh_kien_thieu} /></Badge> : <span className="text-[var(--ink-400)] text-xs italic">{tr("Chưa chọn")}</span>),
    },
    { key: "ten_linh_kien", header: tr("Tên linh kiện"), render: (c) => <span className="text-xs">{c.ten_linh_kien_thieu || "—"}</span> },
    { key: "hoan_thanh", header: tr("Hoàn thành"), render: (c) => <span className="text-xs">{fmtDateTime(c.thoi_gian_hoan_thanh)}</span> },
    { key: "khu_vuc", header: tr("Khu vực"), render: (c) => shortKhuVuc(c.khu_vuc) },
    { key: "action", header: "", render: () => <span className="text-[var(--ocean-500)] text-xs font-semibold">Xem →</span> },
  ];

  return (
    <div className="anim-in">
      {forceView !== "ton-ktv" && forceView !== "cau-hinh-kho" && <div className="text-xs text-[var(--ink-400)] mb-2">
        {tr("Ca có lý do")} <b>{tr("“thuộc nhóm thiếu linh kiện”")}</b>  {tr("— theo dõi tách riêng để kiểm soát tồn kho / cấp hàng.")}</div>}

      {(() => {
        const allFilters = (
          <>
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
            {/* Đợt B (v1.719): Model / Đối tác chọn nhiều (nối "|", server lọc IN) */}
            <MultiSelectFilter
              label="Model"
              nhanTatCa={tr("Tất cả Model")}
              value={modelFilter}
              onChange={(v) => {
                setModelFilter(v);
                setQuickFilterLocTongBcn(false);
                setPage(1);
              }}
              options={(khuVucOptions?.nhomSanPham.filter((v): v is string => !!v) ?? []).map((v) => ({ value: v, label: v }))}
            />
            <MultiSelectFilter
              label={tr("Đối tác")}
              nhanTatCa={tr("Tất cả đối tác")}
              value={doiTacFilter}
              onChange={(v) => {
                setDoiTacFilter(v);
                setPage(1);
              }}
              options={(khuVucOptions?.doiTac.filter((v): v is string => !!v) ?? []).map((v) => ({ value: v, label: v }))}
            />
            {view === "danh-sach" && trangThai !== "da-dong" && (
              <>
                <Select
                  value={ageBucketKey}
                  onChange={(v) => {
                    setAgeBucketKey(v);
                    setPage(1);
                  }}
                  options={AGE_BUCKETS.map((b) => ({ value: b.key, label: b.label }))}
                />
                {ageBucketKey === "custom" && (
                  <>
                    <input
                      type="number"
                      min={0}
                      value={tuoiTuCustom}
                      onChange={(e) => setTuoiTuCustom(e.target.value)}
                      placeholder={tr("Từ (ngày)")}
                      className="focus-ring w-24 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
                    />
                    <input
                      type="number"
                      min={0}
                      value={tuoiDenCustom}
                      onChange={(e) => setTuoiDenCustom(e.target.value)}
                      placeholder={tr("Đến (ngày)")}
                      className="focus-ring w-24 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
                    />
                  </>
                )}
                <IdSerialSearchInput
                  value={idSearch}
                  onChange={(v) => {
                    setIdSearch(v);
                    setPage(1);
                  }}
                />
              </>
            )}
          </>
        );
        return headerExtra ? (
          createPortal(<div className="flex items-center gap-2 flex-wrap">{allFilters}</div>, headerExtra)
        ) : (
          <div className="flex items-center gap-2 flex-wrap mb-2">{allFilters}</div>
        );
      })()}

      {!forceView && <Tabs active={view} onChange={setView} tabs={VIEWS} lenTren />}

      {view === "cau-hinh-kho" ? (
        <TonKhoCauHinhTab />
      ) : view === "ton-ktv" ? (
        <TonKhoKtvTab soCaThieu={soCaThieuTheoMa} dangTaiCaThieu={linhKienThieuQuery.isLoading} />
      ) : view === "linh-kien-thieu" ? (
        <LinhKienThieuTab rows={linhKienThieuQuery.data?.rows ?? []} isLoading={linhKienThieuQuery.isLoading} />
      ) : view === "bao-cao" ? (
        <Card className="p-3 mt-3">
          <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
            <div>
              <div className="font-display font-bold text-sm">{tr("Báo cáo linh kiện tồn theo")} {REPORT_DIM_OPTIONS.find((d) => d.value === reportDim)?.label.toLowerCase()}</div>
              <div className="text-xs text-[var(--ink-400)] mt-0.5">{tr("Bấm vào 1 ô số để lọc thẳng xuống danh sách chi tiết.")}</div>
            </div>
            <LocTren className="flex items-center gap-2">
              <Select value={reportDim} onChange={setReportDim} options={REPORT_DIM_OPTIONS} />
              <Btn
                variant="ghost"
                size="sm"
                onClick={() =>
                  exportRowsToExcel(
                    reportDim === "khu_vuc" ? sortedKhuVucRows.map((r) => ({ ...r, nhom: shortKhuVuc(r.nhom) })) : sortedKhuVucRows,
                    "bao_cao_linh_kien_ton.xlsx",
                    "Data",
                    KHU_VUC_EXPORT_LABELS,
                  )
                }
              >
                {tr("⬇ Xuất Excel")}</Btn>
            </LocTren>
          </div>
          {/* Đợt C (v1.720): bảng dùng chung + dòng tổng theo dòng sau lọc cột ("Số mã linh kiện" không cộng được -> —); bấm số = mở danh sách */}
          <BangMay<(typeof sortedKhuVucRows)[number] & { tong?: boolean }>
            key={reportDim}
            rows={sortedKhuVucRows}
            rowKey={(r) => r.nhom}
            chinh
            storageKey="missing-parts-bao-cao"
            tieuDe={REPORT_DIM_OPTIONS.find((d) => d.value === reportDim)?.label}
            soDongTrang={50}
            emptyText={tr("Không có dữ liệu.")}
            dongTong={(ds) => (ds.length ? { ...congDong(ds, { nhom: tr("Tổng cộng"), so_ma_linh_kien: null }), tong: true } : null)}
            cot={[
              { key: "nhom", header: REPORT_DIM_OPTIONS.find((d) => d.value === reportDim)?.label ?? "", kieu: "text", lay: (r) => (reportDim === "khu_vuc" ? shortKhuVuc(r.nhom) : r.nhom), render: (r) => <span className="font-semibold">{!r.tong && reportDim === "khu_vuc" ? shortKhuVuc(r.nhom) : r.nhom}</span> },
              { key: "tong_ton", header: tr("Tổng tồn"), kieu: "number", render: (r) => (r.tong ? <span className="font-mono">{r.tong_ton}</span> : <Pill tone={r.tong_ton > 0 ? "indigo" : "gray"} onClick={() => drillDown(r._dg ?? r.nhom, { tuoiTu: "1" })}>{r.tong_ton}</Pill>) },
              ...KHU_VUC_BUCKET_COLS.map((col) => ({
                key: String(col.key),
                header: col.label,
                kieu: "number" as const,
                lay: (r: (typeof sortedKhuVucRows)[number]) => Number(r[col.key as keyof typeof r]) || 0,
                render: (r: (typeof sortedKhuVucRows)[number] & { tong?: boolean }) => {
                  const v = Number(r[col.key as keyof typeof r]) || 0;
                  return r.tong ? <span className="font-mono">{v}</span> : <Pill tone={v > 0 ? "coral" : "gray"} onClick={() => drillDown(r._dg ?? r.nhom, { tuoiTu: col.tuoiTu })}>{v}</Pill>;
                },
              })),
              {
                key: "so_ma_linh_kien",
                header: tr("Số mã linh kiện"),
                kieu: "number",
                render: (r) => (
                  <span className="font-mono" title={r.so_ma_linh_kien === null ? (r.tong ? tr("Không cộng được (đếm mã linh kiện khác nhau, có thể trùng giữa các nhóm)") : tr("Không cộng được khi gộp nhiều tên tỉnh (đếm mã linh kiện khác nhau)")) : undefined}>
                    {r.so_ma_linh_kien ?? "—"}
                  </span>
                ),
              },
              { key: "lo_ke_hoach", header: tr("Lỡ kế hoạch"), kieu: "number", render: (r) => <span className="font-mono">{r.lo_ke_hoach}</span> },
            ]}
          />
        </Card>
      ) : (
        <div className="mt-3">
          {trangThai === "dang-ton" && (
            <div className="flex flex-wrap items-start gap-2 mb-2">
              <StatCard size="sm" label={tr("Chờ linh kiện")} value={data?.total ?? 0} tone="amber" />
              <HeroStat
                label={tr("Tồn ≥7 ngày")}
                value={khuVucTotal.tren_7}
                tone="coral"
                onClick={() => {
                  setAgeBucketKey("gt-7");
                  setPage(1);
                }}
              />
              <StatCard size="sm" label={tr("Mã LK thiếu")} value={linhKienThieuQuery.data?.rows.length ?? 0} tone="coral" onClick={() => navigate("/linh-kien-thieu")} />
              <StatCard
                size="sm"
                label="SL KH VIP"
                value={slKhVip}
                tone="ocean"
                muted={!slKhVip}
                active={quickFilterVip}
                onClick={() => {
                  setQuickFilterVip((prev) => !prev);
                  setPage(1);
                }}
              />
              {/* CHOT 2026-08-12: nut filter nhanh Model = "Loc tong" HOAC "Loc nuoc BCN" - modelFilter
                  (Select don gia tri) khong the giu ca 2 cung luc nen tach rieng 1 cong tac boolean. */}
              <StatCard
                size="sm"
                label={tr("Lọc tổng")}
                value={locTongBcnCount}
                tone="amber"
                muted={!locTongBcnCount}
                active={quickFilterLocTongBcn}
                onClick={() => {
                  setQuickFilterLocTongBcn((prev) => !prev);
                  setModelFilter("");
                  setPage(1);
                }}
              />
              {/* GĐ3 (v1.712): khung mới -> nút này ở dải công cụ bảng (congCuTren) */}
              {!KHUNG_MOI && (
              <Btn variant="ghost" size="sm" className="ml-auto" onClick={handleExport}>
                {tr("⬇ Xuất Excel")}</Btn>
              )}
            </div>
          )}
          <Tabs
            active={trangThai}
            onChange={(k) => {
              setTrangThai(k);
              setPage(1);
            }}
            tabs={[
              { key: "dang-ton", label: tr("Đang tồn") },
              { key: "da-dong", label: tr("Đã đóng") },
            ]}
          />
          {trangThai === "da-dong" ? (
            <MissingPartsDaDongList columns={closedColumns} khuVucFilter={khuVucFilter} dimFilter={dimFilter} onRowClick={(c) => openCase(c.id, "giai-trinh")} />
          ) : (
            <PaginatedTable
              columns={columns}
              rows={data?.rows ?? []}
              isLoading={isLoading}
              isError={isError}
              onRetry={refetch}
              page={page}
              pageSize={pageSize}
              total={data?.total ?? 0}
              onPageChange={setPage}
              onRowClick={(c) => openCase(c.id, "giai-trinh")}
              rowKey={(c) => c.id}
              rowClassName={(c) => (isVipKh(c.nhom_kh) ? vipRowClassName(c.nhom_kh) : (c.tuoi_ton ?? 0) > 7 ? "bg-[var(--coral-100)]" : "")}
              emptyText={tr("Không có ca thiếu linh kiện.")}
              storageKey="missing-parts-list"
              tieuDe={tr("Ca thiếu linh kiện")}
              congCuTren={
                <>
                  {soCaCoPoHuy > 0 && (
                    <button
                      type="button"
                      onClick={() => setXemPoHuyCa((v) => !v)}
                      className="rounded-full px-3 py-1 text-xs font-semibold border whitespace-nowrap"
                      style={xemPoHuyCa ? { borderColor: "var(--coral-500)", color: "var(--coral-600)", background: "var(--coral-100)" } : { borderColor: "var(--line)", color: "var(--ink-500)" }}
                      title={xemPoHuyCa ? tr("Đang tính cả PO đã hủy / SL đặt = 0 vào cột PO — bấm để bỏ ra") : tr("{0} ca trên trang có PO đã hủy / SL đặt = 0 (đang bỏ ra) — bấm để tính vào", soCaCoPoHuy)}
                    >
                      {xemPoHuyCa ? tr("▴ Ẩn PO hủy / SL 0") : tr("▾ Xem PO hủy / SL 0")}
                    </button>
                  )}
                  {KHUNG_MOI && (
                    <Btn variant="ghost" size="sm" onClick={handleExport}>
                      {tr("⬇ Xuất Excel")}</Btn>
                  )}
                </>
              }
            />
          )}
        </div>
      )}
    </div>
  );
}
