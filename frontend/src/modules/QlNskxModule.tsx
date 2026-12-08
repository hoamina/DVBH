import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { BoLocMan } from "../components/BoLocMan";
import { LocTren } from "../components/LocTren";
import { BangMay } from "../components/ui/BangMay";
import { ThanhViec, useViecThem } from "../components/ThanhViec";
// Menu "QL NSKX" (2026-11-11) - moi ca doi tac NSKX (VN) theo thang tiep nhan. 3 tab:
//  - Danh sach: loc/sap xep kieu Excel tren tieu de cot (server-side, backend routes/qlNskx.ts GET /danh-sach).
//  - Danh gia loi loc: GS khu vuc xac nhan co thay / khong thay loi, thay loi gi (de xuat tu linh kien sua chua co chu "lõi",
//    chon lai tu danh muc linh kien dong bo tu linh-kien-app).
//  - Bao cao: nhanh theo khu vuc / KTV.
// Nut "Đồng bộ đơn lõi lọc" (header): hoi linh-kien-app ca nao da co don "HỖ TRỢ NGOÀI BẢO HÀNH TG12…" (bo don huy/tu choi).
import { SlaCheDoToggle, useSlaCheDo } from "../components/SlaCheDoToggle";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Tabs } from "../components/ui/Tabs";
import { Btn } from "../components/ui/Btn";
import { Badge } from "../components/ui/Badge";
import { Card } from "../components/ui/Card";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { useToast } from "../components/ui/Toast";
import { KhuVucFilterControl } from "../components/KhuVucFilterControl";
import { LocCotPopover, locCotDangBat, tomTatLoc, GIA_TRI_TRONG, type GiaTriLoc, type KieuLocCot, type LocCot } from "../components/ui/LocCotPopover";
import { PaginatedTable, type Column } from "../components/ui/PaginatedTable";
import { cotGuiBh, xuatGuiBh, NHAN_XUAT_GUI_BH, type DongCotGuiBh } from "../components/cotGuiBh";
import { api, buildQuery, ApiError } from "../api/client";
import { fmtDate, fmtDateTime } from "../types";
import { exportRowsToExcel } from "../lib/exportExcel";
import { useExportRunner } from "../hooks/useExportRunner";
import { useAuth } from "../auth/AuthContext";
import { DatLoiNskxModal } from "../components/DatLoiNskxModal";
import { useLocalStorageState } from "../hooks/useLocalStorageState";
import { shortKhuVuc, soSanhNhom, gopTheoKhuVuc } from "../lib/khuVucShortLabel";
import { congDong } from "../lib/diaGioi";
import { parseLinhKienLoi } from "../components/LoiLinhKienPanel";
import { TT_DON, TT_LOI_LOC, parseJsonArr as parseJson, laLoi, deXuatLoi as deXuatLoiTu, type LoiDaThay } from "../components/NskxPanel";
import { useDiaGioiIndex, useDiaGioiLoc, NHAN_CAP_1 } from "../lib/diaGioi";
import { dl } from "../lib/banDichDuLieu";
import { tr } from "../i18n/tr";

interface DonLoi {
  don_id: string;
  ma_lk: string;
  ten_lk: string | null;
  loai_de_xuat: string;
  so_luong_de_xuat: number;
  trang_thai_hien_tai: string | null;
  ngay_tao: string;
}
const nhanSvip = (v: string) => (v === "co" ? "SVIP" : v === "khong" ? tr("Không SVIP") : v);

interface NskxRow extends DongCotGuiBh {
  id: string;
  khach_hang: string | null;
  khu_vuc: string | null;
  ky_thuat_vien: string | null;
  ktv_trien_khai: string | null;
  tinh: string | null;
  seri_san_pham: string | null;
  nhom_san_pham: string | null;
  hang: string | null;
  nganh: string | null;
  nhom_kh: string | null;
  nhom_yeu_cau: string | null;
  loai_yeu_cau: string | null;
  mo_ta_loi: string | null;
  noi_dung_xu_ly: string | null;
  tien_do_hoan_thanh: string | null;
  dung_han: string | null;
  xu_ly_24h_bucket: string | null;
  thoi_gian_cskh_tiep_nhan: string | null;
  thoi_gian_hoan_thanh: string | null;
  linh_kien_loi: string | null;
  tuoi_ton: number | null;
  trang_thai: string;
  de_xuat_loi: "co" | "khong";
  tt_loi_loc: string;
  tt_don: string;
  /** v1.705: "co" | "khong" - SVIP cua QL NSKX (mua trong 2 thang lich toi ngay tiep nhan, hoac nhom KH CRM co "SVIP"). */
  svip: string;
  ngay_mua: string | null;
  ngay_san_xuat?: string | null;
  thay_loi: number | null;
  ds_loi: string | null;
  ghi_chu_loi: string | null;
  nguoi_xac_nhan: string | null;
  ngay_xac_nhan: string | null;
  don_loi: string | null;
  ngay_dong_bo: string | null;
}
interface ThangPayload {
  rows: { thang: string; n: number }[];
  dong_bo: { so_ca: number; da_len_don: number; chua_len_don: number; thay_doi: number; luc: string | null; nguoi: string | null } | null;
}
interface BaoCaoRow {
  nhom: string | null;
  khu_vuc: string | null;
  tong_ca: number;
  da_hoan_thanh: number;
  duoi_24h: number;
  co_tinh_24h: number;
  dung_han: number;
  co_tinh_sla: number;
  // SLA moi (khong loai tru) - backend tra them, cong tac SLA cu/moi doi vao 4 cot tren (rowsTheoSla).
  dung_han_moi?: number;
  co_tinh_sla_moi?: number;
  duoi_24h_moi?: number;
  co_tinh_24h_moi?: number;
  da_dat_loi: number;
  khong_thay_loi: number;
  chua_dat_loi: number;
  khong_ap_dung: number;
  chua_danh_gia: number;
  ca_svip: number;
  // v1.723: phan bo gio xu ly (sheet Excel "10.Tỷ lệ SVIP") - bo SLA cu; "_moi" = SLA moi, cong tac doi vao bo khong hau to.
  gio_lt4: number;
  gio_4_6: number;
  gio_6_8: number;
  gio_8_12: number;
  gio_12_24: number;
  gio_tren24: number;
  gio_co: number;
  gio_tu96: number;
  gio_lt4_moi?: number;
  gio_4_6_moi?: number;
  gio_6_8_moi?: number;
  gio_8_12_moi?: number;
  gio_12_24_moi?: number;
  gio_tren24_moi?: number;
  gio_co_moi?: number;
  gio_tu96_moi?: number;
}
const MOC_GIO_KEYS = ["gio_lt4", "gio_4_6", "gio_6_8", "gio_8_12", "gio_12_24", "gio_tren24", "gio_co", "gio_tu96"] as const;
const GIO_ZERO = { gio_lt4: 0, gio_4_6: 0, gio_6_8: 0, gio_8_12: 0, gio_12_24: 0, gio_tren24: 0, gio_co: 0, gio_tu96: 0 };
/** Trong 6h = dưới 4h + 4–6h. */
const trong6h = (r: BaoCaoRow) => (r.gio_lt4 ?? 0) + (r.gio_4_6 ?? 0);

const DE_XUAT: Record<string, string> = { co: tr("Có đề xuất lõi"), khong: tr("Không có") };

function pct(a: number, b: number): string {
  return b ? `${((a / b) * 100).toFixed(1)}%` : "—";
}
function thangHienTai(): string {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return d.toISOString().slice(0, 7);
}
function nhanThang(t: string): string {
  const [y, m] = t.split("-");
  return tr("Tháng {0}/{1}", m, y);
}

const VIEWS = [
  { key: "danh-sach", label: tr("Danh sách") },
  { key: "danh-gia", label: tr("Đánh giá lõi lọc") },
  { key: "bao-cao", label: tr("Báo cáo") },
];

export function QlNskxModule({ openCase, headerExtra }: { openCase: (id: string, tab?: string) => void; headerExtra?: HTMLElement | null }) {
  const auth = useAuth();
  const user = auth.status === "authenticated" ? auth.user : null;
  const myAreas = user?.khu_vuc_phu_trach ?? [];
  const duocXacNhan = user?.vai_tro === "Admin" || user?.vai_tro === "TBP DVBH" || user?.vai_tro === "Giam sat";
  const [view, setView] = useLocalStorageState("filters:ql-nskx-view", "danh-sach");
  const [thang, setThang] = useLocalStorageState("filters:ql-nskx-thang", thangHienTai());
  const [khuVuc, setKhuVuc] = useLocalStorageState("filters:ql-nskx-khu-vuc", "");
  // Loc cot rieng cho tung tab danh sach; bam so o Bao cao se dat loc vao tab Danh sach.
  const [locDs, setLocDs] = useState<Record<string, LocCot>>({});
  const [locDg, setLocDg] = useState<Record<string, LocCot>>({ trang_thai: { in: ["Đã hoàn thành"] }, tt_loi_loc: { in: ["chua_danh_gia"] } });
  const qc = useQueryClient();
  const toast = useToast();
  const [dangDongBo, setDangDongBo] = useState(false);

  const { data: thangData } = useQuery({ queryKey: ["ql-nskx-thang"], queryFn: () => api.get<ThangPayload>("/ql-nskx/thang") });
  const { data: filtersData } = useQuery({ queryKey: ["dashboard-filters"], queryFn: () => api.get<{ khuVuc: string[] }>("/dashboard/filters") });

  const thangOptions = useMemo(() => {
    const ds = thangData?.rows ?? [];
    const opts = ds.map((r) => ({ value: r.thang, label: `${nhanThang(r.thang)} (${r.n})` }));
    if (!ds.some((r) => r.thang === thang)) opts.unshift({ value: thang, label: `${nhanThang(thang)} (0)` });
    return opts;
  }, [thangData, thang]);

  async function dongBo() {
    setDangDongBo(true);
    try {
      const r = await api.post<{ so_ca: number; da_len_don: number; chua_len_don: number; thay_doi: number }>("/ql-nskx/dong-bo-don");
      toast(tr("Đồng bộ xong {0} ca: {1} đã lên đơn, {2} chưa lên đơn ({3} thay đổi)", r.so_ca, r.da_len_don, r.chua_len_don, r.thay_doi));
      qc.invalidateQueries({ queryKey: ["ql-nskx"] });
      qc.invalidateQueries({ queryKey: ["ql-nskx-thang"] });
    } catch (e) {
      toast(e instanceof ApiError ? (e.detail ?? e.message) : String(e));
    } finally {
      setDangDongBo(false);
    }
  }

  // svip (v1.705): loc SVIP dang chon o tab Bao cao ("co" | "khong" | "") - mang sang danh sach.
  function drill(nhom: string | null, dim: "khu_vuc" | "ktv", ttDon?: string, svip?: string) {
    const next: Record<string, LocCot> = {};
    // khu_vuc: dong da gop gui "ma goc 1,ma goc 2" (gopTheoKhuVuc) -> loc theo moi ma goc.
    if (nhom !== null) next[dim === "ktv" ? "ky_thuat_vien" : "khu_vuc"] = { in: nhom === "" ? [GIA_TRI_TRONG] : dim === "ktv" ? [nhom] : nhom.split(",") };
    if (ttDon === "da_hoan_thanh") next.trang_thai = { in: ["Đã hoàn thành"] };
    else if (ttDon === "chua_danh_gia") next.tt_loi_loc = { in: ["chua_danh_gia"] };
    else if (ttDon === "svip") next.svip = { in: ["co"] };
    else if (ttDon) next.tt_don = { in: [ttDon] };
    if (svip && ttDon !== "svip") next.svip = { in: [svip] };
    setLocDs(next);
    setView("danh-sach");
  }

  const filterControl = (
    <div className="flex items-center gap-2 flex-wrap">
      <Select value={thang} onChange={setThang} options={thangOptions} />
      <KhuVucFilterControl
        value={khuVuc}
        onChange={setKhuVuc}
        options={[{ value: "", label: tr("Tất cả khu vực") }, ...(filtersData?.khuVuc.map((k) => ({ value: k, label: k })) ?? [])]}
        myAreas={myAreas}
      />
    </div>
  );
  const db = thangData?.dong_bo;

  return (
    <div className="anim-in">
      {headerExtra ? createPortal(filterControl, headerExtra) : <div className="mb-2">{filterControl}</div>}
      <div className="flex items-center gap-2 flex-wrap mb-2 text-xs text-[var(--ink-500)]">
        {/* GĐ3 (v1.713): khung mới -> nút đồng bộ ở thanh việc đáy (dòng trạng thái giữ tại chỗ) */}
        {!KHUNG_MOI && duocXacNhan && (
          <Btn variant="subtle" size="sm" onClick={dongBo} loading={dangDongBo}>
            {tr("⟳ Đồng bộ đơn lõi lọc từ linh-kien-app (ca từ 11/2026)")}
          </Btn>
        )}
        {KHUNG_MOI && duocXacNhan && (
          <ThanhViec
            buoc={tr("QL NSKX")}
            moTa={db?.luc ? tr("Lần đồng bộ gần nhất: {0} — {1} ca, {2} đã lên đơn, {3} chưa lên đơn", fmtDateTime(db.luc), db.so_ca, db.da_len_don, db.chua_len_don) : tr("Chưa đồng bộ đơn lõi lọc lần nào.")}
            chinh={{ label: dangDongBo ? tr("Đang đồng bộ…") : tr("⟳ Đồng bộ đơn lõi lọc"), onClick: () => void dongBo(), tat: dangDongBo, title: tr("⟳ Đồng bộ đơn lõi lọc từ linh-kien-app (ca từ 11/2026)") }}
          />
        )}
        {db?.luc ? (
          <span>
            {tr("Lần đồng bộ gần nhất: {0} — {1} ca, {2} đã lên đơn, {3} chưa lên đơn", fmtDateTime(db.luc), db.so_ca, db.da_len_don, db.chua_len_don)}
            {db.nguoi ? ` (${db.nguoi})` : ""}
          </span>
        ) : (
          <span>{tr("Chưa đồng bộ đơn lõi lọc lần nào.")}</span>
        )}
      </div>
      <Tabs active={view} onChange={setView} tabs={VIEWS} lenTren />
      {view === "bao-cao" ? (
        <BaoCaoTab thang={thang} khuVuc={khuVuc} onDrill={drill} />
      ) : view === "danh-gia" ? (
        <DanhSachNskx key="danh-gia" cheDo="danh-gia" thang={thang} khuVuc={khuVuc} locCot={locDg} setLocCot={setLocDg} openCase={openCase} duocXacNhan={duocXacNhan} />
      ) : (
        <DanhSachNskx key="danh-sach" cheDo="danh-sach" thang={thang} khuVuc={khuVuc} locCot={locDs} setLocCot={setLocDs} openCase={openCase} duocXacNhan={duocXacNhan} />
      )}
    </div>
  );
}

function DanhSachNskx({
  cheDo,
  thang,
  khuVuc,
  locCot,
  setLocCot: setLocCotRaw,
  openCase,
  duocXacNhan,
}: {
  cheDo: "danh-sach" | "danh-gia";
  thang: string;
  khuVuc: string;
  locCot: Record<string, LocCot>;
  setLocCot: (v: Record<string, LocCot>) => void;
  openCase: (id: string, tab?: string) => void;
  duocXacNhan: boolean;
}) {
  const [page, setPage] = useState(1);
  const [idSearch, setIdSearch] = useState("");
  const [sortBy, setSortBy] = useState("tiep_nhan");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const { mode: dgMode, idx: dgIdx } = useDiaGioiIndex();
  const diaGioiLoc = useDiaGioiLoc();
  const setLocCot = (v: Record<string, LocCot>) => {
    setLocCotRaw(v);
    setPage(1);
  };

  const locCotGui: string | undefined | null = (() => {
    const out: Record<string, unknown> = {};
    for (const [k, f] of Object.entries(locCot)) {
      if (!locCotDangBat(f)) continue;
      if (k === "tinh") {
        const dg = diaGioiLoc.buildDgLoc((f.in ?? []).filter((v) => v !== GIA_TRI_TRONG));
        if (dg === null) return null;
        if (dg) out.tinh = { dg };
        continue;
      }
      out[k] = f;
    }
    return Object.keys(out).length ? JSON.stringify(out) : undefined;
  })();
  const params = {
    thang,
    khu_vuc: khuVuc || undefined,
    id: idSearch || undefined,
    page,
    pageSize: 20,
    sortBy,
    sortDir,
    loc_cot: locCotGui ?? undefined,
  };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["ql-nskx", "danh-sach", params],
    queryFn: () => api.get<{ rows: NskxRow[]; total: number; total_chua_loc?: number }>(`/ql-nskx/danh-sach${buildQuery(params)}`),
    enabled: locCotGui !== null,
  });
  async function layGiaTriCot(cot: string): Promise<GiaTriLoc[]> {
    const { rows } = await api.get<{ rows: (GiaTriLoc & { tinh?: string | null; tinh_moi?: string | null })[] }>(
      `/ql-nskx/danh-sach${buildQuery({ ...params, page: undefined, pageSize: undefined, gia_tri_cot: cot })}`,
    );
    if (cot !== "tinh") return rows;
    const gom = new Map<string, number>();
    for (const r of rows) {
      const ten = dgIdx.tinh(dgMode, { tinh: r.tinh ?? null, tinh_moi: r.tinh_moi ?? null }) || GIA_TRI_TRONG;
      gom.set(ten, (gom.get(ten) ?? 0) + r.n);
    }
    return [...gom.entries()].map(([v, n]) => ({ v, n }));
  }

  const nhanTt = (map: Record<string, { label: string }>) => (v: string) => map[v]?.label ?? v;
  const LOC_NHANH: { key: string; label: string; kieu: KieuLocCot; nhanGiaTri?: (v: string) => string }[] = [
    { key: "trang_thai", label: tr("Trạng thái ca"), kieu: "list" },
    { key: "tt_loi_loc", label: tr("Đánh giá lõi"), kieu: "list", nhanGiaTri: nhanTt(TT_LOI_LOC) },
    { key: "tt_don", label: tr("Đơn lõi lọc"), kieu: "list", nhanGiaTri: nhanTt(TT_DON) },
    { key: "de_xuat_loi", label: tr("Đề xuất lõi"), kieu: "list", nhanGiaTri: (v) => DE_XUAT[v] ?? v },
    { key: "svip", label: "SVIP", kieu: "list", nhanGiaTri: nhanSvip },
    { key: "tinh", label: NHAN_CAP_1[dgMode], kieu: "list" },
    { key: "ky_thuat_vien", label: "KTV", kieu: "list" },
    { key: "nhom_san_pham", label: "Model", kieu: "list" },
    { key: "loai_yeu_cau", label: tr("Loại yêu cầu"), kieu: "list" },
    { key: "dung_han", label: "SLA", kieu: "list" },
    { key: "xu_ly_24h_bucket", label: tr("Xử lý 24h"), kieu: "list" },
    { key: "tiep_nhan", label: tr("Ngày tiếp nhận"), kieu: "date" },
    { key: "hoan_thanh", label: tr("Ngày hoàn thành"), kieu: "date" },
  ];

  // v1.705: SVIP = mua trong 2 thang lich toi ngay tiep nhan (hoac nhom KH CRM co "SVIP").
  const cotSvip: Column<NskxRow> = {
    key: "svip",
    header: "SVIP",
    sortKey: "svip",
    filter: "list",
    filterValueLabel: nhanSvip,
    render: (r) =>
      r.svip === "co" ? (
        <span title={tr("Mua trong 2 tháng tính đến ngày tiếp nhận, hoặc nhóm KH có SVIP")}>
          <Badge tone="violet">SVIP</Badge>
        </span>
      ) : (
        "—"
      ),
  };
  const cotTtLoi: Column<NskxRow> = {
    key: "tt_loi_loc",
    header: tr("Đánh giá lõi"),
    sortKey: "tt_loi_loc",
    filter: "list",
    filterValueLabel: nhanTt(TT_LOI_LOC),
    render: (r) => {
      const t = TT_LOI_LOC[r.tt_loi_loc];
      const ds = parseJson<LoiDaThay>(r.ds_loi);
      return (
        <div className="flex flex-col gap-0.5" title={r.nguoi_xac_nhan ? tr("{0} — {1}", r.nguoi_xac_nhan, fmtDateTime(r.ngay_xac_nhan)) : undefined}>
          <span>
            <Badge tone={t.tone}>{t.label}</Badge>
          </span>
          {ds.map((x) => (
            <span key={x.ma_linh_kien} className="text-xs">
              <span className="font-mono">{x.ma_linh_kien}</span> {x.ten_linh_kien} ×{x.so_luong}
            </span>
          ))}
        </div>
      );
    },
  };
  const cotTtDon: Column<NskxRow> = {
    key: "tt_don",
    header: tr("Đơn lõi lọc"),
    sortKey: "tt_don",
    filter: "list",
    filterValueLabel: nhanTt(TT_DON),
    render: (r) => {
      const t = TT_DON[r.tt_don];
      const don = parseJson<DonLoi>(r.don_loi);
      return (
        <div className="flex flex-col gap-0.5" title={r.ngay_dong_bo ? tr("Đồng bộ lúc {0}", fmtDateTime(r.ngay_dong_bo)) : undefined}>
          <span>
            <Badge tone={t.tone}>{t.label}</Badge>
          </span>
          {don.map((d) => (
            <span key={d.don_id} className="text-xs">
              <span className="font-mono">{d.ma_lk}</span> {d.ten_lk} ×{d.so_luong_de_xuat}
            </span>
          ))}
        </div>
      );
    },
  };
  const cotLinhKien: Column<NskxRow> = {
    key: "de_xuat_loi",
    header: tr("Linh kiện sửa chữa"),
    sortKey: "de_xuat_loi",
    filter: "list",
    filterValueLabel: (v) => DE_XUAT[v] ?? v,
    render: (r) => {
      const ds = parseLinhKienLoi(r.linh_kien_loi);
      if (!ds.length) return <span className="text-[var(--ink-400)]">—</span>;
      return (
        <div className="flex flex-col gap-0.5 text-xs">
          {ds.map((p) => (
            <span key={p.stt} className={laLoi(p.ten_linh_kien) || laLoi(p.nhom_linh_kien) ? "font-semibold text-[var(--ocean-700)]" : ""}>
              <span className="font-mono">{p.ma_linh_kien}</span> {p.ten_linh_kien}
            </span>
          ))}
        </div>
      );
    },
  };

  // 2026-12-08 (chu he thong): cot gui bao hanh theo ca dung chung Quan ly ton (components/cotGuiBh.tsx); 2 cot chinh hien san o "Danh sach",
  // 4 cot con lai tuy chon. Loc / sap xep server (COT_NSKX backend).
  const cotBh = cotGuiBh<NskxRow>();
  const COT_BH_CHINH = new Set(["gui_bh_so_lk", "gui_bh_trang_thai"]);
  const columns: Column<NskxRow>[] = [
    { key: "id", header: "ID", sortKey: "id", filter: "text", render: (r) => <span className="font-mono text-[var(--ocean-600)] font-semibold">{r.id}</span> },
    { key: "khach_hang", header: tr("Khách hàng"), sortKey: "khach_hang", filter: "text", render: (r) => r.khach_hang ?? "—" },
    { key: "khu_vuc", header: tr("Khu vực"), sortKey: "khu_vuc", filter: "list", filterValueLabel: shortKhuVuc, render: (r) => shortKhuVuc(r.khu_vuc) },
    { key: "ky_thuat_vien", header: "KTV", sortKey: "ky_thuat_vien", filter: "list", render: (r) => r.ky_thuat_vien ?? "—" }, // server tra san ten ghep "<KTV cap 2> [ma tram]" (v1.736)
    { key: "tiep_nhan", header: tr("Tiếp nhận"), sortKey: "tiep_nhan", filter: "date", render: (r) => fmtDateTime(r.thoi_gian_cskh_tiep_nhan) },
    cotSvip,
    { key: "ngay_mua", header: tr("Ngày mua"), sortKey: "ngay_mua", filter: "date", render: (r) => (r.ngay_mua ? fmtDate(r.ngay_mua) : "—") },
    ...(cheDo === "danh-gia"
      ? [cotLinhKien, cotTtLoi, cotTtDon]
      : [
          { key: "trang_thai", header: tr("Trạng thái"), sortKey: "trang_thai", filter: "list" as const, render: (r: NskxRow) => <Badge tone={r.thoi_gian_hoan_thanh ? "teal" : "amber"}>{r.trang_thai}</Badge> },
          { key: "hoan_thanh", header: tr("Hoàn thành"), sortKey: "hoan_thanh", filter: "date" as const, render: (r: NskxRow) => fmtDateTime(r.thoi_gian_hoan_thanh) },
          { key: "tuoi_ton", header: tr("Tuổi tồn"), sortKey: "tuoi_ton", filter: "number" as const, render: (r: NskxRow) => r.tuoi_ton ?? "—" },
          { key: "dung_han", header: "SLA", sortKey: "dung_han", filter: "list" as const, render: (r: NskxRow) => r.dung_han ?? "—" },
          { key: "xu_ly_24h_bucket", header: tr("Xử lý 24h"), sortKey: "xu_ly_24h_bucket", filter: "list" as const, render: (r: NskxRow) => r.xu_ly_24h_bucket ?? "—" },
          cotTtLoi,
          cotTtDon,
          ...cotBh.filter((c) => COT_BH_CHINH.has(c.key)),
        ]),
    ...(cheDo === "danh-gia" && duocXacNhan
      ? [
          {
            key: "thao_tac",
            header: "",
            render: (r: NskxRow) => (
              <Btn
                size="sm"
                variant={r.tt_loi_loc === "chua_danh_gia" ? "primary" : "ghost"}
                onClick={(e) => {
                  e.stopPropagation();
                  openCase(r.id, "nskx");
                }}
              >
                {r.tt_loi_loc === "chua_danh_gia" ? tr("Xác nhận") : tr("Sửa")}
              </Btn>
            ),
          },
        ]
      : []),
  ];
  const optionalColumns: Column<NskxRow>[] = [
    { key: "seri_san_pham", header: "Serial", sortKey: "seri_san_pham", filter: "text", render: (r) => r.seri_san_pham ?? "—" },
    { key: "nhom_san_pham", header: "Model", sortKey: "nhom_san_pham", filter: "list", render: (r) => r.nhom_san_pham ?? "—" },
    { key: "loai_yeu_cau", header: tr("Loại yêu cầu"), sortKey: "loai_yeu_cau", filter: "list", render: (r) => dl(r.loai_yeu_cau) ?? "—" },
    { key: "tien_do_hoan_thanh", header: tr("Tiến độ"), sortKey: "tien_do_hoan_thanh", filter: "list", render: (r) => r.tien_do_hoan_thanh ?? "—" },
    { key: "mo_ta_loi", header: tr("Mô tả lỗi"), sortKey: "mo_ta_loi", filter: "text", render: (r) => <span className="line-clamp-2">{r.mo_ta_loi ?? "—"}</span> },
    ...(cheDo === "danh-sach" ? [cotLinhKien] : []),
    { key: "nguoi_xac_nhan", header: tr("Người xác nhận lõi"), sortKey: "nguoi_xac_nhan", filter: "list", render: (r) => r.nguoi_xac_nhan ?? "—" },
    ...cotBh.filter((c) => cheDo === "danh-gia" || !COT_BH_CHINH.has(c.key)),
  ];

  const exportRunner = useExportRunner();
  async function handleExport() {
    const all = await api.get<{ rows: NskxRow[] }>(`/ql-nskx/danh-sach${buildQuery({ ...params, page: undefined, pageSize: undefined, export: true })}`);
    const rows = all.rows.map((r) => ({
      id: r.id,
      khach_hang: r.khach_hang,
      khu_vuc: shortKhuVuc(r.khu_vuc),
      ky_thuat_vien: r.ky_thuat_vien,
      ktv_trien_khai: r.ktv_trien_khai,
      tinh: r.tinh,
      seri_san_pham: r.seri_san_pham,
      nhom_san_pham: r.nhom_san_pham,
      loai_yeu_cau: r.loai_yeu_cau,
      thoi_gian_cskh_tiep_nhan: r.thoi_gian_cskh_tiep_nhan,
      thoi_gian_hoan_thanh: r.thoi_gian_hoan_thanh,
      trang_thai: r.trang_thai,
      dung_han: r.dung_han,
      xu_ly_24h_bucket: r.xu_ly_24h_bucket,
      linh_kien_sua_chua: parseLinhKienLoi(r.linh_kien_loi).map((p) => `${p.ma_linh_kien} ${p.ten_linh_kien}`).join("; "),
      de_xuat_loi: deXuatLoiTu(r.linh_kien_loi).map((p) => p.ma_linh_kien).join("; "),
      tt_loi_loc: TT_LOI_LOC[r.tt_loi_loc]?.label,
      loi_da_thay: parseJson<LoiDaThay>(r.ds_loi).map((x) => `${x.ma_linh_kien} ${x.ten_linh_kien ?? ""} x${x.so_luong}`).join("; "),
      nguoi_xac_nhan: r.nguoi_xac_nhan,
      ngay_xac_nhan: r.ngay_xac_nhan,
      tt_don: TT_DON[r.tt_don]?.label,
      don_loi: parseJson<DonLoi>(r.don_loi).map((d) => `${d.don_id} ${d.ma_lk} x${d.so_luong_de_xuat}`).join("; "),
      ...xuatGuiBh(r),
    }));
    await exportRowsToExcel(rows, `ql_nskx_${thang}.xlsx`, "Data", {
      id: "ID",
      khach_hang: "Khách hàng",
      khu_vuc: "Khu vực",
      ky_thuat_vien: "Kỹ thuật viên",
      ktv_trien_khai: "KTV triển khai",
      tinh: "Tỉnh",
      seri_san_pham: "Serial",
      nhom_san_pham: "Model",
      loai_yeu_cau: "Loại yêu cầu",
      thoi_gian_cskh_tiep_nhan: "Thời gian tiếp nhận",
      thoi_gian_hoan_thanh: "Hoàn thành",
      trang_thai: "Trạng thái",
      dung_han: "SLA",
      xu_ly_24h_bucket: "Xử lý 24h",
      linh_kien_sua_chua: "Linh kiện sửa chữa",
      de_xuat_loi: "Đề xuất lõi",
      tt_loi_loc: "Đánh giá lõi",
      loi_da_thay: "Lõi đã thay",
      nguoi_xac_nhan: "Người xác nhận lõi",
      ngay_xac_nhan: "Ngày xác nhận lõi",
      tt_don: "Đơn lõi lọc",
      don_loi: "Đơn đặt lõi (linh-kien-app)",
      ...NHAN_XUAT_GUI_BH,
    });
  }

  // v1.752: chip loc rieng cua man (dung chung cho tam ≡ BO LOC / tai cho o khung cu).
  const chipLocMan = (
    <>
        {LOC_NHANH.map((lc) => {
          const f = locCot[lc.key];
          const nhan = lc.nhanGiaTri ?? ((v: string) => (v === GIA_TRI_TRONG ? tr("(Trống)") : (dl(v) ?? v)));
          return (
            <LocCotPopover
              key={lc.key}
              kieu={lc.kieu}
              tieuDe={lc.label}
              value={f}
              onChange={(v) => {
                const next = { ...locCot };
                if (v) next[lc.key] = v;
                else delete next[lc.key];
                setLocCot(next);
              }}
              layGiaTri={lc.kieu === "list" ? () => layGiaTriCot(lc.key) : undefined}
              nhanGiaTri={nhan}
              nut={({ dangBat, mo, ref }) => (
                <button
                  ref={ref}
                  type="button"
                  onClick={mo}
                  className={`focus-ring inline-flex items-center gap-1 rounded-full border px-2.5 py-1 transition-colors ${
                    dangBat
                      ? "border-[var(--ocean-500)] bg-[var(--ocean-100)] text-[var(--ocean-700)] font-semibold"
                      : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink-600)] hover:border-[var(--ocean-400)]"
                  }`}
                >
                  {lc.label}
                  {dangBat ? <span className="font-normal">: {tomTatLoc(f, nhan, lc.kieu)}</span> : <span className="opacity-50">▾</span>}
                </button>
              )}
            />
          );
        })}
        {Object.values(locCot).some(locCotDangBat) && (
          <button type="button" onClick={() => setLocCot({})} className="ml-1 text-[var(--coral-600)] hover:underline">
            {tr("✕ Xóa tất cả lọc")}
          </button>
        )}
    </>
  );
  return (
    <div>
      <div className="flex items-center gap-2 flex-wrap mb-2">
        <input
          type="text"
          value={idSearch}
          onChange={(e) => {
            setIdSearch(e.target.value);
            setPage(1);
          }}
          placeholder={tr("Tìm theo ID/Serial…")}
          className="focus-ring w-40 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
        />
        {cheDo === "danh-gia" && (
          <span className="text-xs text-[var(--ink-500)]">
            {tr("Mặc định: ca đã hoàn thành, chưa đánh giá. Ca hoàn thành không có linh kiện “lõi” tự tính “Không thay lõi”. Bấm Xác nhận để mở tab NSKX của ca.")}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {duocXacNhan && <DatLoiHangLoatNut params={{ ...params, page: undefined, pageSize: undefined, sortBy: undefined, sortDir: undefined }} />}
          {!KHUNG_MOI && (
          <Btn variant="ghost" size="sm" onClick={exportRunner.run(handleExport)} disabled={exportRunner.busy}>
            {exportRunner.busy ? tr("⏳ Đang xuất…") : tr("⬇ Xuất Excel")}
          </Btn>
          )}
        </div>
      </div>
      <BoLocMan
        so={Object.values(locCot).filter(locCotDangBat).length}
        taiCho={
          <div className="flex items-center gap-1.5 flex-wrap mb-2 text-xs">
            <span className="font-semibold text-[var(--ink-400)] mr-0.5">{tr("Bộ lọc:")}</span>
            {chipLocMan}
          </div>
        }
      >
        <div className="flex items-center gap-1.5 flex-wrap text-xs">{chipLocMan}</div>
      </BoLocMan>
      <PaginatedTable
        columns={columns}
        optionalColumns={optionalColumns}
        rows={data?.rows ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={refetch}
        page={page}
        pageSize={20}
        total={data?.total ?? 0}
        onPageChange={setPage}
        onRowClick={(r) => openCase(r.id, "nskx")}
        rowKey={(r) => r.id}
        emptyText={tr("Không có ca NSKX nào.")}
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={(s, d) => {
          setSortBy(s);
          setSortDir(d);
          setPage(1);
        }}
        storageKey={`ql-nskx-${cheDo}`}
        congCuTren={KHUNG_MOI ? <Btn variant="ghost" size="sm" onClick={exportRunner.run(handleExport)} disabled={exportRunner.busy}>{exportRunner.busy ? tr("⏳ Đang xuất…") : tr("⬇ Xuất Excel")}</Btn> : undefined}
        colFilters={locCot}
        onColFiltersChange={setLocCot}
        loadFilterValues={layGiaTriCot}
        totalUnfiltered={data?.total_chua_loc}
      />
    </div>
  );
}

type CotBaoCao =
  | "nhom" | "tong_ca" | "da_hoan_thanh" | "ty_24h" | "ty_sla" | "da_dat_loi" | "khong_thay_loi" | "chua_dat_loi" | "khong_ap_dung" | "chua_danh_gia" | "ca_svip"
  | (typeof MOC_GIO_KEYS)[number] | "trong_6h" | "ty_6h" | "ty_96h";

function BaoCaoTab({ thang, khuVuc, onDrill }: { thang: string; khuVuc: string; onDrill: (nhom: string | null, dim: "khu_vuc" | "ktv", tt?: string, svip?: string) => void }) {
  const [dim, setDim] = useLocalStorageState<"khu_vuc" | "ktv">("filters:ql-nskx-bao-cao-dim", "khu_vuc");
  // v1.705: loc SVIP - bo loc 2 gia tri doi lap (SVIP / Khong SVIP, rong = tat ca) nen dung o chon 1.
  const [svip, setSvip] = useLocalStorageState<string>("filters:ql-nskx-bao-cao-svip", "");
  const [sapXep, setSapXep] = useState<{ cot: CotBaoCao; chieu: "asc" | "desc" }>({ cot: "nhom", chieu: "asc" });
  const [timNhom, setTimNhom] = useState("");
  const sla = useSlaCheDo(thang);
  const params = { thang, khu_vuc: khuVuc || undefined, dim, svip: svip || undefined };
  const { data, isLoading, isError } = useQuery({
    queryKey: ["ql-nskx", "bao-cao", params],
    queryFn: () => api.get<{ rows: BaoCaoRow[] }>(`/ql-nskx/bao-cao${buildQuery(params)}`),
  });
  const giaTri = (r: BaoCaoRow, cot: CotBaoCao): number | string => {
    if (cot === "nhom") return r.nhom ?? "";
    if (cot === "ty_24h") return r.co_tinh_24h ? r.duoi_24h / r.co_tinh_24h : -1;
    if (cot === "ty_sla") return r.co_tinh_sla ? r.dung_han / r.co_tinh_sla : -1;
    if (cot === "trong_6h") return trong6h(r);
    if (cot === "ty_6h") return r.gio_co ? trong6h(r) / r.gio_co : -1;
    if (cot === "ty_96h") return r.gio_co ? r.gio_tu96 / r.gio_co : -1;
    return r[cot] ?? 0;
  };
  const rows = useMemo(() => {
    const boDau = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").toLowerCase();
    const q = boDau(timNhom.trim());
    const goc = (data?.rows ?? []).map((r) =>
      sla.apDung === "moi"
        ? {
            ...r,
            dung_han: r.dung_han_moi ?? 0,
            co_tinh_sla: r.co_tinh_sla_moi ?? 0,
            duoi_24h: r.duoi_24h_moi ?? 0,
            co_tinh_24h: r.co_tinh_24h_moi ?? 0,
            ...Object.fromEntries(MOC_GIO_KEYS.map((k) => [k, (r[`${k}_moi` as keyof BaoCaoRow] as number | undefined) ?? 0])),
          }
        : r,
    );
    // 2026-11-20: xem theo Khu vuc -> gop ma la (B2B ma cu/moi, CTV/TEST) ve khu vuc chuan.
    const gop: (BaoCaoRow & { _kv?: string })[] =
      dim === "khu_vuc" ? gopTheoKhuVuc(goc, (r) => r.nhom ?? "", (ds, k) => congDong(ds, { nhom: k, khu_vuc: k })) : goc;
    const loc = gop.filter((r) => !q || boDau(r.nhom ?? "").includes(q));
    return [...loc].sort((a, b) => {
      const x = giaTri(a, sapXep.cot);
      const y = giaTri(b, sapXep.cot);
      const s = sapXep.cot === "nhom" ? soSanhNhom(a.nhom, b.nhom) : typeof x === "string" ? x.localeCompare(String(y), "vi") : x - (y as number);
      return sapXep.chieu === "asc" ? s : -s;
    });
  }, [data, timNhom, sapXep, sla.apDung, dim]);
  const tong = useMemo(() => {
    const t: BaoCaoRow = { nhom: null, khu_vuc: null, tong_ca: 0, da_hoan_thanh: 0, duoi_24h: 0, co_tinh_24h: 0, dung_han: 0, co_tinh_sla: 0, da_dat_loi: 0, khong_thay_loi: 0, chua_dat_loi: 0, khong_ap_dung: 0, chua_danh_gia: 0, ca_svip: 0, ...GIO_ZERO };
    for (const r of rows) for (const k of Object.keys(t) as (keyof BaoCaoRow)[]) if (typeof r[k] === "number") (t[k] as number) += r[k] as number;
    return t;
  }, [rows]);

  const COTS: { cot: CotBaoCao; label: string; tt?: string }[] = [
    { cot: "tong_ca", label: tr("Tổng ca") },
    { cot: "da_hoan_thanh", label: tr("Đã hoàn thành"), tt: "da_hoan_thanh" },
    { cot: "ty_24h", label: tr("Tỷ lệ 24h") },
    { cot: "ty_sla", label: tr("Tỷ lệ SLA") },
    { cot: "da_dat_loi", label: tr("Đã đặt lõi"), tt: "da_len_don" },
    { cot: "khong_thay_loi", label: tr("Không thay lõi"), tt: "khong_can" },
    { cot: "chua_dat_loi", label: tr("Chưa đặt lõi"), tt: "chua_len_don" },
    { cot: "khong_ap_dung", label: tr("Không áp dụng"), tt: "khong_ap_dung" },
    { cot: "chua_danh_gia", label: tr("Chưa đánh giá lõi"), tt: "chua_danh_gia" },
    { cot: "ca_svip", label: tr("Ca SVIP"), tt: "svip" },
    { cot: "gio_lt4", label: tr("Dưới 4h") },
    { cot: "gio_4_6", label: tr("Từ 4–6h") },
    { cot: "gio_6_8", label: tr("Từ 6–8h") },
    { cot: "gio_8_12", label: tr("Từ 8–12h") },
    { cot: "gio_12_24", label: tr("Từ 12–24h") },
    { cot: "gio_tren24", label: tr("Trên 24h") },
    { cot: "trong_6h", label: tr("Trong 6h") },
    { cot: "ty_6h", label: tr("Tỷ lệ trong 6h") },
    // v1.755: ca dong >= 96h (cung mau so + cong tac SLA cu/moi nhu cac moc gio).
    { cot: "gio_tu96", label: tr("Đóng ≥96h") },
    { cot: "ty_96h", label: tr("Tỷ lệ đóng ≥96h") },
  ];
  // Cot gio xu ly: so thuan (khong bam xem danh sach - danh sach chua loc theo so gio).
  const COT_GIO = new Set<CotBaoCao>([...MOC_GIO_KEYS, "trong_6h"]);
  const o = (r: BaoCaoRow, c: (typeof COTS)[number], laTong: boolean) => {
    if (c.cot === "ty_24h") return pct(r.duoi_24h, r.co_tinh_24h);
    if (c.cot === "ty_sla") return pct(r.dung_han, r.co_tinh_sla);
    if (c.cot === "ty_6h") return pct(trong6h(r), r.gio_co);
    if (c.cot === "ty_96h") return pct(r.gio_tu96, r.gio_co);
    if (COT_GIO.has(c.cot)) return <span title={tr("Tính trên {0} ca đã hoàn thành, tính KPI, có số giờ xử lý", r.gio_co)}>{c.cot === "trong_6h" ? trong6h(r) : (r[c.cot as keyof BaoCaoRow] as number) ?? 0}</span>;
    const v = r[c.cot as keyof BaoCaoRow] as number;
    return (
      <button type="button" className="hover:underline text-[var(--ocean-700)]" onClick={() => onDrill(laTong ? null : ((r as { _kv?: string })._kv ?? r.nhom ?? ""), dim, c.cot === "tong_ca" ? undefined : c.tt, svip)}>
        {v}
      </button>
    );
  };

  async function xuat() {
    await exportRowsToExcel(
      [tong, ...rows].map((r, i) => ({
        nhom: i === 0 ? "Tổng cộng" : dim === "khu_vuc" ? shortKhuVuc(r.nhom) : r.nhom,
        tong_ca: r.tong_ca,
        da_hoan_thanh: r.da_hoan_thanh,
        ty_24h: pct(r.duoi_24h, r.co_tinh_24h),
        ty_sla: pct(r.dung_han, r.co_tinh_sla),
        da_dat_loi: r.da_dat_loi,
        khong_thay_loi: r.khong_thay_loi,
        chua_dat_loi: r.chua_dat_loi,
        khong_ap_dung: r.khong_ap_dung,
        chua_danh_gia: r.chua_danh_gia,
        ca_svip: r.ca_svip,
        gio_lt4: r.gio_lt4,
        gio_4_6: r.gio_4_6,
        gio_6_8: r.gio_6_8,
        gio_8_12: r.gio_8_12,
        gio_12_24: r.gio_12_24,
        gio_tren24: r.gio_tren24,
        trong_6h: trong6h(r),
        ty_6h: pct(trong6h(r), r.gio_co),
        gio_tu96: r.gio_tu96,
        ty_96h: pct(r.gio_tu96, r.gio_co),
      })),
      `bao_cao_nskx_${thang}${svip ? `_svip_${svip}` : ""}${sla.apDung === "moi" ? "_sla_moi" : ""}.xlsx`,
      "Data",
      { nhom: dim === "khu_vuc" ? "Khu vực" : "KTV", tong_ca: "Tổng ca", da_hoan_thanh: "Đã hoàn thành", ty_24h: sla.apDung === "moi" ? "Tỷ lệ 24h (SLA mới)" : "Tỷ lệ 24h", ty_sla: sla.apDung === "moi" ? "Tỷ lệ SLA mới (không loại trừ)" : "Tỷ lệ SLA", da_dat_loi: "Đã đặt lõi", khong_thay_loi: "Không thay lõi", chua_dat_loi: "Chưa đặt lõi", khong_ap_dung: "Không áp dụng", chua_danh_gia: "Chưa đánh giá lõi", ca_svip: "Ca SVIP",
        gio_lt4: "1. Dưới 4h", gio_4_6: "2. Từ 4–6h", gio_6_8: "3. Từ 6–8h", gio_8_12: "4. Từ 8–12h", gio_12_24: "5. Từ 12–24h", gio_tren24: "6. Trên 24h",
        trong_6h: "Trong 6h", ty_6h: sla.apDung === "moi" ? "Tỷ lệ trong 6h (SLA mới)" : "Tỷ lệ trong 6h",
        gio_tu96: "Đóng ≥96h", ty_96h: sla.apDung === "moi" ? "Tỷ lệ đóng ≥96h (SLA mới)" : "Tỷ lệ đóng ≥96h" },
      { skipColumnPicker: true },
    );
  }

  return (
    <Card className="p-3">
      <LocTren className="flex items-center gap-2 flex-wrap mb-3">
        <Select seg
          value={dim}
          onChange={(v) => setDim(v as "khu_vuc" | "ktv")}
          options={[
            { value: "khu_vuc", label: tr("Theo khu vực") },
            { value: "ktv", label: tr("Theo KTV") },
          ]}
        />
        <input
          type="text"
          value={timNhom}
          onChange={(e) => setTimNhom(e.target.value)}
          placeholder={dim === "ktv" ? tr("Lọc KTV…") : tr("Lọc khu vực…")}
          className="focus-ring w-44 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
        />
        <Select seg
          value={svip}
          onChange={setSvip}
          options={[
            { value: "", label: tr("Tất cả KH") },
            { value: "co", label: "SVIP" },
            { value: "khong", label: tr("Không SVIP") },
          ]}
        />
        <SlaCheDoToggle value={sla.cheDo} onChange={sla.setCheDo} khoa={sla.khoa} />
        <span className="text-xs text-[var(--ink-500)]">
          {tr("{0} / {1} dòng · tỷ lệ 24h / SLA tính trên ca tính KPI · bấm số để xem danh sách", rows.length, data?.rows.length ?? 0)}
        </span>
        <div className="ml-auto">
          <Btn variant="ghost" size="sm" onClick={xuat}>
            {tr("⬇ Xuất Excel")}
          </Btn>
        </div>
      </LocTren>
      {isLoading ? (
        <div className="text-sm text-[var(--ink-400)]">{tr("Đang tải…")}</div>
      ) : isError ? (
        <div className="text-sm text-[var(--coral-600)]">{tr("Không tải được dữ liệu")}</div>
      ) : (
        // Đợt C (v1.720): bảng dùng chung - lọc / sắp xếp kiểu Excel trên tiêu đề cột, dòng tổng cộng theo dòng sau lọc; bấm số = xem danh sách như cũ
        <BangMay<BaoCaoRow & { _kv?: string; _tong?: boolean }>
          key={dim}
          rows={rows}
          rowKey={(r) => r._kv ?? r.nhom ?? ""}
          chinh
          storageKey={`ql-nskx-bao-cao-${dim}`}
          tieuDe={dim === "khu_vuc" ? tr("Khu vực") : "KTV"}
          soDongTrang={50}
          dongTong={(ds) => {
            const t: BaoCaoRow & { _tong?: boolean } = { nhom: tr("Tổng cộng"), khu_vuc: null, tong_ca: 0, da_hoan_thanh: 0, duoi_24h: 0, co_tinh_24h: 0, dung_han: 0, co_tinh_sla: 0, da_dat_loi: 0, khong_thay_loi: 0, chua_dat_loi: 0, khong_ap_dung: 0, chua_danh_gia: 0, ca_svip: 0, ...GIO_ZERO, _tong: true };
            for (const r of ds) for (const k of Object.keys(t) as (keyof BaoCaoRow)[]) if (typeof r[k] === "number") (t[k] as number) += r[k] as number;
            return t;
          }}
          cot={[
            {
              key: "nhom",
              header: dim === "khu_vuc" ? tr("Khu vực") : "KTV",
              kieu: "text",
              lay: (r) => (dim === "khu_vuc" ? shortKhuVuc(r.nhom) : r.nhom),
              render: (r) =>
                r._tong ? (
                  <span className="font-semibold">{r.nhom}</span>
                ) : (
                  <>
                    {dim === "khu_vuc" ? shortKhuVuc(r.nhom) || "—" : r.nhom || "—"}
                    {dim === "ktv" && r.khu_vuc ? <span className="text-xs text-[var(--ink-400)]"> · {shortKhuVuc(r.khu_vuc)}</span> : null}
                  </>
                ),
            },
            ...COTS.map((c) => ({
              key: c.cot,
              header: c.label,
              kieu: "number" as const,
              className: "text-right tabular-nums",
              lay: (r: BaoCaoRow) => { const v = giaTri(r, c.cot); return typeof v === "number" && v >= 0 ? v : null; },
              render: (r: BaoCaoRow & { _tong?: boolean }) => o(r, c, !!r._tong),
            })),
          ]}
        />
      )}
    </Card>
  );
}

/** Dat loi hang loat THEO BO LOC dang xem (v1.572): lay ung vien (da xac nhan "Co thay loi", chua co don, tu 11/2026) -> 1 lan xac nhan.
 * Giam sat ma danh sach co ca thuoc khu vuc NGOAI phu trach (khu vuc duoc xem them) -> hoi co dat ca khu vuc khac khong; "Khong" = chi
 * khu vuc minh phu trach. Sau do mo DatLoiNskxModal (bang loi du kien dat nhom theo KTV). */
function DatLoiHangLoatNut({ params }: { params: Record<string, unknown> }) {
  const auth = useAuth();
  const user = auth.status === "authenticated" ? auth.user : null;
  const toast = useToast();
  const [dangTai, setDangTai] = useState(false);
  const [hoi, setHoi] = useState<{ ca: { id: string; khu_vuc: string | null }[]; vuot: boolean; toi_da: number } | null>(null);
  const [ids, setIds] = useState<string[] | null>(null);
  const laGs = user?.vai_tro === "Giam sat";
  const phuTrach = new Set(user?.khu_vuc_phu_trach ?? []);

  async function bam() {
    setDangTai(true);
    try {
      const r = await api.get<{ ca: { id: string; khu_vuc: string | null }[]; vuot: boolean; toi_da: number }>(
        `/ql-nskx/dat-loi/ung-vien${buildQuery(params as Record<string, string | number | boolean | undefined>)}`,
      );
      if (!r.ca.length) toast(tr("Không có ca nào cần đặt lõi trong danh sách đang lọc (đã xác nhận “Có thay lõi”, chưa có đơn, từ 11/2026)."));
      else setHoi(r);
    } catch (e) {
      toast(e instanceof ApiError ? (e.detail ?? e.message) : String(e));
    } finally {
      setDangTai(false);
    }
  }

  const ngoai = hoi && laGs ? hoi.ca.filter((x) => !phuTrach.has(x.khu_vuc ?? "")) : [];
  const cuaMinh = hoi ? hoi.ca.filter((x) => !laGs || phuTrach.has(x.khu_vuc ?? "")) : [];
  const kvNgoai = [...new Set(ngoai.map((x) => shortKhuVuc(x.khu_vuc) || "—"))];
  const chot = (ds: { id: string }[]) => {
    setHoi(null);
    if (ds.length) setIds(ds.map((x) => x.id));
    else toast(tr("Không có ca nào thuộc khu vực bạn phụ trách."));
  };

  // Đợt E (v1.727, khung mới): nút xuống thanh việc đáy của màn (useViecThem); bản cũ giữ nút tại chỗ
  useViecThem("ql-nskx-dat-loi-hang-loat", KHUNG_MOI ? { label: dangTai ? tr("Đang tải…") : tr("🛒 Đặt lõi hàng loạt theo bộ lọc"), title: tr("Đặt lõi cho các ca trong danh sách đang lọc: đã xác nhận “Có thay lõi”, chưa có đơn TG12, tiếp nhận từ 11/2026"), onClick: () => void bam() } : null);
  return (
    <>
      {!KHUNG_MOI && (
      <Btn size="sm" onClick={bam} loading={dangTai} title={tr("Đặt lõi cho các ca trong danh sách đang lọc: đã xác nhận “Có thay lõi”, chưa có đơn TG12, tiếp nhận từ 11/2026")}>
        {tr("🛒 Đặt lõi hàng loạt theo bộ lọc")}
      </Btn>
      )}
      {hoi && (
        <Modal
          open
          onClose={() => setHoi(null)}
          title={tr("Xác nhận đặt lõi hàng loạt")}
          width="max-w-lg"
          footer={
            <div className="flex justify-end gap-2 flex-wrap">
              <Btn variant="ghost" size="sm" onClick={() => setHoi(null)}>
                {tr("Huỷ")}
              </Btn>
              {ngoai.length > 0 ? (
                <>
                  <Btn variant="ghost" size="sm" onClick={() => chot(cuaMinh)} disabled={!cuaMinh.length}>
                    {tr("Không — chỉ khu vực tôi phụ trách ({0} ca)", cuaMinh.length)}
                  </Btn>
                  <Btn size="sm" onClick={() => chot(hoi.ca)}>
                    {tr("Có — đặt cả khu vực khác ({0} ca)", hoi.ca.length)}
                  </Btn>
                </>
              ) : (
                <Btn size="sm" onClick={() => chot(hoi.ca)}>
                  {tr("Tiếp tục ({0} ca)", hoi.ca.length)}
                </Btn>
              )}
            </div>
          }
        >
          <div className="flex flex-col gap-2 text-sm">
            <div>{tr("Danh sách đang lọc có {0} ca đã xác nhận “Có thay lõi” nhưng chưa có đơn TG12.", hoi.ca.length)}</div>
            {hoi.vuot && <div className="text-[var(--amber-600)] text-xs">{tr("Chỉ lấy {0} ca đầu tiên mỗi lần — đặt xong bấm lại để đặt tiếp.", hoi.toi_da)}</div>}
            {ngoai.length > 0 && (
              <div className="rounded-lg bg-[var(--amber-100,#fff4dc)] px-2.5 py-2">
                <b>{tr("{0} ca thuộc khu vực ngoài phụ trách của bạn: {1}.", ngoai.length, kvNgoai.join(", "))}</b>
                <div className="text-xs mt-0.5">{tr("Có đặt lõi cho cả các khu vực này không?")}</div>
              </div>
            )}
            <div className="text-xs text-[var(--ink-500)]">{tr("Bước tiếp theo hiện bảng lõi dự kiến đặt theo từng KTV để bạn kiểm tra trước khi đặt.")}</div>
          </div>
        </Modal>
      )}
      {ids && <DatLoiNskxModal caseIds={ids} onClose={() => setIds(null)} />}
    </>
  );
}

