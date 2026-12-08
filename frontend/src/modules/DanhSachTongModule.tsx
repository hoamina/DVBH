import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { LocPhu, LocTren } from "../components/LocTren";
import { MultiSelectFilter } from "../components/MultiSelectFilter";
import { ThanhViec } from "../components/ThanhViec";
import { coNhomDvbh, useKhuVucHieuLuc } from "../lib/phamVi";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Tabs } from "../components/ui/Tabs";
import { Select } from "../components/ui/Select";
import { KhuVucFilterControl } from "../components/KhuVucFilterControl";
import { KtvNameWithPhone, KTV_PHONE_EDIT_ROLES } from "../components/KtvNameWithPhone";
import { Btn } from "../components/ui/Btn";
import { Badge } from "../components/ui/Badge";
import { PaginatedTable, type Column } from "../components/ui/PaginatedTable";
import { api, buildQuery } from "../api/client";
import { fmtDateTime, fmtVND, type CaseRow, type Paged } from "../types";
import { exportRowsToExcel } from "../lib/exportExcel";
import { useExportRunner } from "../hooks/useExportRunner";
import { CASE_FIELD_LABELS } from "../lib/caseFieldLabels";
import { useAuth } from "../auth/AuthContext";
import { useDaDongChunked } from "../hooks/useDaDongChunked";
import { shortKhuVuc } from "../lib/khuVucShortLabel";
import { QLDVBH_FILTER_VALUE } from "../constants";
import { useLocalStorageState } from "../hooks/useLocalStorageState";
import { IdSerialSearchInput } from "../components/IdSerialSearchInput";
import { tr } from "../i18n/tr";
import { ktvHienThi } from "../lib/ktvHienThi";
import { ONhom } from "../components/ui/ONhom";
import { isoWeekOf, isoWeekRange, isoWeeksInYear } from "../lib/isoWeek";

const PAGE_SIZE = 20;

function currentMonthValue(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 7);
}
function formatThangLabel(thang: string): string {
  const [y, m] = thang.split("-");
  return `${m}/${y}`;
}
function homNayVn(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
function congNgay(ngay: string, n: number): string {
  return new Date(Date.parse(`${ngay}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}
const ngayNgan = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const ngayDu = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** v1.747: khoang "Từ ngày – Đến ngày" toi da 31 ngay; v1.756 (chu he thong 2026-12-08 "cho chọn tối đa khoảng cách 2 tháng từ ngày - đến ngày"):
 * toi da 2 THANG LICH tinh ca 2 dau - Den <= Tu + 2 thang - 1 ngay (01/10 -> 30/11, 15/10 -> 14/12, 31/12 -> 27/02 hoac 28/02).
 * Co the cham 3 thang manifest - useDaDongChunked da goi manifest tung thang phu khoang, tai chunk theo dot 3 ngay. */
const KHOANG_TOI_DA_THANG = 2;
/** Ngay cuoi cung duoc chon khi bat dau tu `tu`: cung ngay sau n thang (ngay vuot cuoi thang lui ve cuoi thang) roi tru 1 ngay. */
function denToiDa(tu: string, n = KHOANG_TOI_DA_THANG): string {
  const y = Number(tu.slice(0, 4));
  const m = Number(tu.slice(5, 7)) - 1 + n;
  const d = Number(tu.slice(8, 10));
  const cuoiThang = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const moc = new Date(Date.UTC(y, m, Math.min(d, cuoiThang))).toISOString().slice(0, 10);
  return congNgay(moc, -1);
}
type KyXem = "thang" | "tuan" | "khoang";

// CHOT 2026-07-30: bo the "Ca luu tru" rieng - gop hoan toan vao day. Snapshot R2 tung ngay (xem
// hooks/useDaDongChunked.ts) van giu nguyen du lieu cho MOI ngay ca da dong tu truoc den nay, KHONG
// phu thuoc case do sau nay co bi cron danh dau archived_at hay khong (xem computeDayRows() trong
// backend/src/lib/daDongDayChunks.ts - loc theo thoi_gian_hoan_thanh, khong loc archived_at) - nen
// chi can cho phep chon BAT KY thang nao (khong con gioi han co dinh "thang hien tai + 2 thang
// truoc") la du thay the "Ca luu tru" hoan toan, khong mat kha nang xem/xuat du lieu cu.
const TABS = [
  { key: "thang", label: tr("Theo tháng") },
  { key: "dang-ton", label: tr("Ca đang tồn") },
];

export function DanhSachTongModule({ openCase }: { openCase: (id: string) => void }) {
  const auth = useAuth();
  const myAreas = auth.status === "authenticated" ? auth.user.khu_vuc_phu_trach : [];
  const role = auth.status === "authenticated" ? auth.user.vai_tro : null;
  const [tab, setTab] = useLocalStorageState("filters:danh-sach-tong-tab", TABS[0].key);
  const [thang, setThang] = useLocalStorageState("filters:danh-sach-tong-thang", currentMonthValue());
  const [page, setPage] = useState(1);
  const [khuVucFilterLuu, setKhuVucFilter] = useLocalStorageState("filters:danh-sach-tong-khu-vuc", "");
  // Nuoc khac VN: "Tất cả DVBH" = "Tất cả khu vực" (lib/phamVi.ts khuVucHieuLuc), gia tri da luu giu nguyen.
  const khuVucFilter = useKhuVucHieuLuc(khuVucFilterLuu);
  const [hangFilter, setHangFilter] = useLocalStorageState("filters:danh-sach-tong-hang", "");
  const [idSearch, setIdSearch] = useState("");
  // v1.747 (chu he thong): ky xem ca da dong "Tháng | Tuần | Từ – Đến" - cung loc theo NGAY HOAN THANH (thoi_gian_hoan_thanh, khoa
  // chunk R2 tung ngay). Khoa localStorage cu "filters:danh-sach-tong-thang" giu nguyen; chua co khoa ky -> mac dinh "thang".
  const [kyXemLuu, setKyXem] = useLocalStorageState<string>("filters:danh-sach-tong-ky", "thang");
  const kyXem: KyXem = kyXemLuu === "tuan" || kyXemLuu === "khoang" ? kyXemLuu : "thang";
  const tuanNay = isoWeekOf();
  const [tuanLuu, setTuan] = useLocalStorageState("filters:danh-sach-tong-tuan", `${tuanNay.year}-${tuanNay.week}`);
  const [tuNgayLuu, setTuNgay] = useLocalStorageState("filters:danh-sach-tong-tu-ngay", `${currentMonthValue()}-01`);
  const [denNgayLuu, setDenNgay] = useLocalStorageState("filters:danh-sach-tong-den-ngay", homNayVn());
  const [tuanYearRaw, tuanSoRaw] = tuanLuu.split("-").map(Number);
  const tuanHopLe = Number.isFinite(tuanYearRaw) && tuanSoRaw >= 1 && tuanSoRaw <= 53;
  const tuanYear = tuanHopLe ? tuanYearRaw : tuanNay.year;
  const tuanSo = tuanHopLe ? tuanSoRaw : tuanNay.week;
  const laTuanNay = tuanYear === tuanNay.year && tuanSo === tuanNay.week;
  const chonTuan = (t: { year: number; week: number }) => {
    setTuan(`${t.year}-${t.week}`);
    setPage(1);
  };
  const doiTuan = (buoc: number) => {
    const t = isoWeekOf(congNgay(isoWeekRange(tuanYear, tuanSo).tu_ngay, buoc * 7));
    if (t.year > tuanNay.year || (t.year === tuanNay.year && t.week > tuanNay.week)) return;
    chonTuan(t);
  };
  const tuanOptions = [tuanNay.year, tuanNay.year - 1].flatMap((y) =>
    Array.from({ length: isoWeeksInYear(y) }, (_, i) => i + 1)
      .filter((w) => y < tuanNay.year || w <= tuanNay.week)
      .reverse()
      .map((w) => {
        const r = isoWeekRange(y, w);
        // v1.748 nhan gon: "Tuần 50 · 07–13/12" (nam truoc ghi them nam), de dai 2 khong xuong dong.
        const den = congNgay(r.den_ngay, -1);
        const khoangNgay = r.tu_ngay.slice(5, 7) === den.slice(5, 7) ? `${r.tu_ngay.slice(8, 10)}–${ngayNgan(den)}` : `${ngayNgan(r.tu_ngay)}–${ngayNgan(den)}`;
        return { value: `${y}-${w}`, label: `${y === tuanNay.year ? tr("Tuần {0}", w) : tr("Tuần {0}/{1}", w, y)} · ${khoangNgay}` };
      }),
  );
  // Khoang ngay hieu luc (tinh ca 2 dau). Tu > Den thi doi cho; dai hon 2 thang thi cat Den = denToiDa(Tu) (bao cho nguoi dung).
  let khoangBiCat = false;
  let khoang: { tu: string; den: string } | null = null;
  if (kyXem === "tuan") {
    const r = isoWeekRange(tuanYear, tuanSo);
    khoang = { tu: r.tu_ngay, den: congNgay(r.den_ngay, -1) };
  } else if (kyXem === "khoang" && tuNgayLuu && denNgayLuu) {
    const tu = tuNgayLuu <= denNgayLuu ? tuNgayLuu : denNgayLuu;
    let den = tuNgayLuu <= denNgayLuu ? denNgayLuu : tuNgayLuu;
    if (den > denToiDa(tu)) {
      den = denToiDa(tu);
      khoangBiCat = true;
    }
    khoang = { tu, den };
  }

  // CHOT 2026-08-01: "full_khu_vuc=true" - Danh sach tong la noi DUY NHAT van con hien 2 khu_vuc bi
  // an khoi moi bao cao khac (xem KHU_VUC_AN_KHOI_BAO_CAO), nen can danh sach khu_vuc DAY DU cho bo
  // loc, khac queryKey rieng voi cac module khac (deu dung "dashboard-filters" khong tham so).
  const { data: filterOptions } = useQuery({
    queryKey: ["dashboard-filters", "full"],
    queryFn: () => api.get<{ khuVuc: string[]; hang: string[] }>("/dashboard/filters?full_khu_vuc=true"),
  });
  // Danh sach thang thuc su co ca da dong (xem computeDashboardMonths trong dashboard.ts) - dung
  // chung queryKey "dashboard-months" voi CaLapModule/NapGasModule nen tan dung cache co san, khong
  // ton them request. Luon dam bao thang hien tai co mat trong danh sach (du chua co ca nao dong)
  // de nguoi dung luon chon duoc, giong pattern da co o 2 module tren.
  const { data: monthsData } = useQuery({
    queryKey: ["dashboard-months"],
    queryFn: () => api.get<{ months: string[] }>("/dashboard/months"),
  });
  const currentMonth = currentMonthValue();
  const monthOptions = (monthsData?.months ?? []).map((m) => ({
    value: m,
    label: tr("Tháng {0}{1}", formatThangLabel(m), m === currentMonth ? " " + tr("(hiện tại)") : ""),
  }));
  if (!monthOptions.some((o) => o.value === currentMonth)) {
    monthOptions.unshift({ value: currentMonth, label: tr("Tháng {0} (hiện tại)", formatThangLabel(currentMonth)) });
  }

  // Snapshot R2 tung ngay (xem hooks/useDaDongChunked.ts + backend/src/lib/daDongDayChunks.ts) -
  // hook tu quan ly cache IndexedDB + hash-diff + rate-limit, roi phan trang + loc khu_vuc/hang
  // thuan phia client (khong con dinh kem vao request server nua).
  const {
    rows: monthRowsAll,
    isLoading: monthLoading,
    isError: monthError,
    refetch: monthRefetch,
    throttled: monthThrottled,
  } = useDaDongChunked(thang, tab === "thang", khoang);

  // Ca dang ton co the doi bat cu luc nao - giu phan trang server-side + luon fetch moi, khong
  // cache toan bo nhu tab "Theo thang" (von la du lieu da chot, khong doi nua).
  const {
    data: openData,
    isLoading: openLoading,
    isError: openError,
    refetch: openRefetch,
  } = useQuery({
    queryKey: ["cases-tong-hop-dang-ton", page, khuVucFilter, hangFilter, idSearch],
    queryFn: () =>
      api.get<Paged<CaseRow>>(`/cases/tong-hop${buildQuery({ trang_thai: "dang-ton", page, pageSize: PAGE_SIZE, khu_vuc: khuVucFilter, hang: hangFilter, id: idSearch || undefined })}`),
    enabled: tab === "dang-ton",
  });

  const monthRows = useMemo(() => {
    let rows = monthRowsAll;
    if (khuVucFilter === QLDVBH_FILTER_VALUE) {
      rows = rows.filter((r) => (r.khu_vuc ?? "").includes("qldvbh"));
    } else if (khuVucFilter) {
      const set = new Set(
        khuVucFilter
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
      );
      rows = rows.filter((r) => r.khu_vuc && set.has(r.khu_vuc));
    }
    if (hangFilter) {
      // Đợt B (v1.719): hãng chọn nhiều (nối "|") - HOẶC giữa các hãng.
      const dsHang = new Set(hangFilter.split("|").filter(Boolean));
      rows = rows.filter((r) => !!r.hang && dsHang.has(r.hang));
    }
    const q = idSearch.trim().toLowerCase();
    if (q) rows = rows.filter((r) => r.id.toLowerCase().includes(q) || (r.seri_san_pham ?? "").toLowerCase().includes(q));
    return rows;
  }, [monthRowsAll, khuVucFilter, hangFilter, idSearch]);
  const pagedMonthRows = monthRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // CHOT 2026-08-03: rieng Admin, "Danh sach tong" van xuat duoc cot Link hinh anh (can tra cuu anh
  // khi xu ly khieu nai/doi soat) - moi noi xuat Excel khac trong app van loai bo cot nay theo mac
  // dinh (xem exportExcel.ts EXCLUDED_EXPORT_FIELDS).
  const isAdmin = auth.status === "authenticated" && auth.user.vai_tro === "Admin";
  const exportOptions = isAdmin ? { includeFields: ["link_hinh_anh"] } : undefined;

  const exportRunner = useExportRunner();
  async function handleExport() {
    if (tab === "dang-ton") {
      const all = await api.get<{ rows: CaseRow[] }>(`/cases/tong-hop${buildQuery({ trang_thai: "dang-ton", export: true, khu_vuc: khuVucFilter, hang: hangFilter, id: idSearch || undefined })}`);
      await exportRowsToExcel(all.rows.map((r) => ({ ...r, khu_vuc: shortKhuVuc(r.khu_vuc) })), "danh_sach_tong_dang_ton.xlsx", "Data", CASE_FIELD_LABELS, exportOptions);
    } else {
      await exportRowsToExcel(monthRows.map((r) => ({ ...r, khu_vuc: shortKhuVuc(r.khu_vuc) })), khoang ? `danh_sach_tong_${khoang.tu}_den_${khoang.den}.xlsx` : `danh_sach_tong_thang_${thang}.xlsx`, "Data", CASE_FIELD_LABELS, exportOptions);
    }
  }

  const columns: Column<CaseRow>[] = [
    { key: "id", header: "ID", render: (r) => <span className="font-mono text-[var(--ocean-600)] font-semibold">{r.id}</span> },
    { key: "khach_hang", header: tr("Khách hàng"), render: (r) => r.khach_hang ?? "—" },
    { key: "hang", header: tr("Hãng"), render: (r) => r.hang ?? "—" },
    { key: "nhom_san_pham", header: "Model", render: (r) => r.nhom_san_pham ?? "—" },
    { key: "ky_thuat_vien", header: "KTV", render: (r) => <KtvNameWithPhone kyThuatVien={ktvHienThi(r)} canEdit={!!role && KTV_PHONE_EDIT_ROLES.includes(role)} /> },
    {
      key: "trang_thai",
      header: tr("Trạng thái"),
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone={r.thoi_gian_hoan_thanh ? "teal" : "amber"}>{r.thoi_gian_hoan_thanh ? tr("Đã hoàn thành") : tr("Đang tồn")}</Badge>
          {r.huy_bo_at && <Badge tone="gray">{tr("🚫 Đã hủy")}</Badge>}
        </div>
      ),
    },
    { key: "thoi_gian_hoan_thanh", header: tr("Thời gian hoàn thành"), render: (r) => <span className="text-xs">{fmtDateTime(r.thoi_gian_hoan_thanh)}</span> },
    {
      key: "dt_tong",
      header: tr("DT tổng"),
      render: (r) => <span className="font-mono">{fmtVND((r.dt_san_pham ?? 0) + (r.dt_linh_kien ?? 0) + (r.dt_dich_vu ?? 0))}</span>,
    },
    { key: "khu_vuc", header: tr("Khu vực"), render: (r) => shortKhuVuc(r.khu_vuc) },
  ];

  return (
    <div className="anim-in">
      <div className={KHUNG_MOI ? "text-[12.5px] text-[var(--ink-500)] mb-2" : "text-sm text-[var(--ink-600)] mb-4"}>
        {tr("Ca đã đóng lọc theo ngày hoàn thành (kể cả tháng cũ đã lưu trữ) · Ca đang tồn: ca chưa đóng.")}</div>
      <LocTren className="flex items-center gap-2 flex-wrap mb-1">
        {/* v1.748 (chu he thong "thu gon"): Khu vuc + Hang la bo loc PHU -> khung moi gom vao "≡ Lọc thêm (n)" de dai 2 du cho
            ky xem + tim ID + cum cong cu bang tren 1 hang. Ban cu van ve tai cho. */}
        <LocPhu dangLoc={!!khuVucFilterLuu}>
        <KhuVucFilterControl
          value={khuVucFilter}
          onChange={(v) => {
            setKhuVucFilter(v);
            setPage(1);
          }}
          options={[
            { value: "", label: tr("Tất cả khu vực") },
            ...(coNhomDvbh() ? [{ value: QLDVBH_FILTER_VALUE, label: tr("Tất cả DVBH (MB/MN...)") }] : []),
            ...(filterOptions?.khuVuc.map((k) => ({ value: k, label: k })) ?? []),
          ]}
          myAreas={myAreas}
        />
        </LocPhu>
        <LocPhu dangLoc={!!hangFilter}>
        <MultiSelectFilter
          label={tr("Hãng")}
          nhanTatCa={tr("Tất cả hãng")}
          value={hangFilter}
          onChange={(v) => {
            setHangFilter(v);
            setPage(1);
          }}
          options={(filterOptions?.hang ?? []).map((h) => ({ value: h, label: h }))}
        />
        </LocPhu>
        {tab === "thang" && (
          <>
            <ONhom
              ariaLabel={tr("Xem theo")}
              value={kyXem}
              onChange={(k) => {
                setKyXem(k);
                setPage(1);
              }}
              options={[
                { value: "thang" as const, label: tr("Tháng") },
                { value: "tuan" as const, label: tr("Tuần"), title: tr("tính theo ngày hoàn thành") },
                { value: "khoang" as const, label: tr("Từ – Đến"), title: tr("tính theo ngày hoàn thành, tối đa 2 tháng") },
              ]}
            />
            {kyXem === "thang" && (
              <Select
                value={thang}
                onChange={(v) => {
                  setThang(v);
                  setPage(1);
                }}
                options={monthOptions}
              />
            )}
            {kyXem === "tuan" && (
              <>
                <button type="button" className={KHUNG_MOI ? "nut-tron" : "px-2 py-1.5 rounded-lg border border-[var(--line)] text-sm hover:bg-[var(--surface-100)]"} title={tr("Tuần trước")} onClick={() => doiTuan(-1)}>◀</button>
                <Select value={`${tuanYear}-${tuanSo}`} onChange={(v) => chonTuan({ year: Number(v.split("-")[0]), week: Number(v.split("-")[1]) })} options={tuanOptions} />
                <button type="button" className={KHUNG_MOI ? "nut-tron" : "px-2 py-1.5 rounded-lg border border-[var(--line)] text-sm hover:bg-[var(--surface-100)] disabled:opacity-40"} title={tr("Tuần sau")} disabled={laTuanNay} onClick={() => doiTuan(1)}>▶</button>
                {!laTuanNay && (
                  <button type="button" className="px-2 py-1.5 rounded-lg text-sm font-semibold text-[var(--ocean-600)] hover:underline" onClick={() => chonTuan(tuanNay)}>
                    {tr("Tuần này")}
                  </button>
                )}
              </>
            )}
            {kyXem === "khoang" && (
              <span className="inline-flex items-center gap-1 text-sm">
                <input
                  type="date"
                  aria-label={tr("Từ ngày")}
                  title={tr("Từ ngày")}
                  value={tuNgayLuu}
                  max={homNayVn()}
                  onChange={(e) => {
                    setTuNgay(e.target.value);
                    setPage(1);
                  }}
                  className="focus-ring border border-[var(--line)] rounded-lg px-2 py-1 text-[13px] w-[128px]"
                />
                <span className="text-[var(--ink-400)]">–</span>
                <input
                  type="date"
                  aria-label={tr("Đến ngày")}
                  title={tr("Đến ngày")}
                  value={denNgayLuu}
                  min={tuNgayLuu || undefined}
                  max={tuNgayLuu && denToiDa(tuNgayLuu) < homNayVn() ? denToiDa(tuNgayLuu) : homNayVn()}
                  onChange={(e) => {
                    setDenNgay(e.target.value);
                    setPage(1);
                  }}
                  className="focus-ring border border-[var(--line)] rounded-lg px-2 py-1 text-[13px] w-[128px]"
                />
              </span>
            )}
          </>
        )}
        <IdSerialSearchInput
          className={KHUNG_MOI ? "w-40" : undefined}
          value={idSearch}
          onChange={(v) => {
            setIdSearch(v);
            setPage(1);
          }}
        />
      </LocTren>
      <Tabs
        active={tab}
        onChange={(k) => {
          setTab(k);
          setPage(1);
        }}
        tabs={TABS}
        lenTren
      />
      {/* GĐ3 (v1.713): khung mới -> Xuất Excel ở dải công cụ bảng */}
      {!KHUNG_MOI && (
      <div className="flex justify-end mb-2 mt-4">
        <Btn variant="ghost" size="sm" onClick={exportRunner.run(handleExport)} disabled={exportRunner.busy}>
          {exportRunner.busy ? tr("⏳ Đang xuất…") : tr("⬇ Xuất Excel")}
        </Btn>
      </div>
      )}
      {tab === "thang" && khoangBiCat && khoang && (
        <div className="text-xs text-amber-700 mb-2">
          {tr("Khoảng ngày tối đa 2 tháng — đang xem {0}.", `${ngayDu(khoang.tu)} – ${ngayDu(khoang.den)}`)}</div>
      )}
      {tab === "thang" && monthThrottled.length > 0 && (
        <div className="text-xs text-[var(--ink-400)] italic mb-2">
          {monthThrottled.length}  {tr("ngày đang chờ đồng bộ (đã đạt giới hạn tải, tự thử lại sau ít phút) — vẫn hiển thị dữ liệu đã lưu gần nhất.")}</div>
      )}
      {tab === "dang-ton" ? (
        <PaginatedTable
          columns={columns}
          rows={openData?.rows ?? []}
          isLoading={openLoading}
          isError={openError}
          onRetry={openRefetch}
          page={page}
          pageSize={PAGE_SIZE}
          total={openData?.total ?? 0}
          onPageChange={setPage}
          onRowClick={(r) => openCase(r.id)}
          rowKey={(r) => r.id}
          emptyText={tr("Không có ca đang tồn.")}
          storageKey="danh-sach-tong"
          tieuDe={tr("Ca đang tồn")}
          congCuTren={KHUNG_MOI ? <Btn variant="ghost" size="sm" onClick={exportRunner.run(handleExport)} disabled={exportRunner.busy}>{exportRunner.busy ? tr("⏳ Đang xuất…") : tr("⬇ Xuất Excel")}</Btn> : undefined}
        />
      ) : (
        <PaginatedTable
          columns={columns}
          rows={pagedMonthRows}
          isLoading={monthLoading}
          isError={monthError}
          onRetry={monthRefetch}
          page={page}
          pageSize={PAGE_SIZE}
          total={monthRows.length}
          onPageChange={setPage}
          onRowClick={(r) => openCase(r.id)}
          rowKey={(r) => r.id}
          emptyText={khoang ? tr("Không có ca nào hoàn thành trong khoảng này.") : tr("Không có ca nào trong tháng này.")}
          storageKey="danh-sach-tong-thang"
          tieuDe={tr("Ca đã đóng")}
          congCuTren={KHUNG_MOI ? <Btn variant="ghost" size="sm" onClick={exportRunner.run(handleExport)} disabled={exportRunner.busy}>{exportRunner.busy ? tr("⏳ Đang xuất…") : tr("⬇ Xuất Excel")}</Btn> : undefined}
        />
      )}
    </div>
  );
}
