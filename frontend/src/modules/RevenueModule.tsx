import { useEffect, useMemo, useState } from "react";
import { LocTren } from "../components/LocTren";
import { BangMay, type CotMay } from "../components/ui/BangMay";
import { useQuery } from "@tanstack/react-query";
import { BaoCaoDangTai } from "../components/ui/BaoCaoDangTai";
import { StatCard } from "../components/ui/StatCard";
import { Card } from "../components/ui/Card";
import { Btn } from "../components/ui/Btn";
import { ChartCanvas } from "../components/chart/ChartCanvas";
import { FilterBar, ALL_KHU_VUC, ALL_HANG, type DashboardFilters } from "../components/FilterBar";
import { CURRENT_MONTH_VALUE } from "../constants";
import { api, buildQuery } from "../api/client";
import { fmtVND } from "../types";
import { exportRowsToExcel } from "../lib/exportExcel";
import { useLocalStorageState } from "../hooks/useLocalStorageState";
import { shortKhuVuc, soSanhNhom, gopTheoKhuVuc } from "../lib/khuVucShortLabel";
import { congDong } from "../lib/diaGioi";
import { MultiSelectFilter } from "../components/MultiSelectFilter";
import { useDiaGioiIndex, nhanTinh, soSanhTen, NHAN_CAP_1, DIA_GIOI_LABEL } from "../lib/diaGioi";
import { tr } from "../i18n/tr";

interface RevenueKtvTinhRow {
  nhom: string;
  tinh: string | null;
  tinh_moi: string | null;
  so_ca: number;
  so_ca_co_dt: number;
  doanh_thu: number;
}

// "% Upsale" = ca phat sinh doanh thu / tong ca hoan thanh XLSC (so_ca da chi gom ca Hoan thanh XLSC tinh KPI);
// "Gia tri TB don" = doanh thu / ca phat sinh doanh thu (2026-10-09).
type DongDt = { so_ca: number; so_ca_co_dt: number; doanh_thu: number };
function pctUpsale(r: DongDt): string {
  return r.so_ca ? `${((r.so_ca_co_dt / r.so_ca) * 100).toFixed(1)}%` : "0%";
}
function tbDon(r: DongDt): number {
  return r.so_ca_co_dt ? Math.round(r.doanh_thu / r.so_ca_co_dt) : 0;
}
// Đợt C (v1.720): kiểu dòng + cột số dùng chung cho 2 bảng (theo tỉnh / theo KTV) trên bảng dùng chung BangMay.
type DongTinh = { tinh: string; hang: number | null; tong?: boolean } & DongDt;
type DongKtv = { nhom: string; tong?: boolean } & DongDt;
function congDt(ds: DongDt[]): DongDt {
  return ds.reduce((a, r) => ({ so_ca: a.so_ca + r.so_ca, so_ca_co_dt: a.so_ca_co_dt + r.so_ca_co_dt, doanh_thu: a.doanh_thu + r.doanh_thu }), { so_ca: 0, so_ca_co_dt: 0, doanh_thu: 0 });
}
function cotDt<T extends DongDt>(): CotMay<T>[] {
  const so = "font-mono text-right";
  return [
    { key: "so_ca", header: tr("Số ca HT XLSC"), kieu: "number", className: "text-right", render: (r) => <span className={so}>{r.so_ca}</span> },
    { key: "so_ca_co_dt", header: tr("Ca phát sinh DT"), kieu: "number", className: "text-right", render: (r) => <span className={so}>{r.so_ca_co_dt}</span> },
    { key: "upsale", header: "% Upsale", kieu: "number", className: "text-right", lay: (r) => (r.so_ca ? r.so_ca_co_dt / r.so_ca : 0), render: (r) => <span className={`${so} font-semibold`}>{pctUpsale(r)}</span> },
    { key: "doanh_thu", header: "Doanh thu", kieu: "number", className: "text-right", render: (r) => <span className={so}>{fmtVND(r.doanh_thu)}</span> },
    { key: "dt_tb", header: tr("DT trung bình / ca"), kieu: "number", className: "text-right", lay: (r) => (r.so_ca ? r.doanh_thu / r.so_ca : 0), render: (r) => <span className={so}>{r.so_ca ? fmtVND(Math.round(r.doanh_thu / r.so_ca)) : fmtVND(0)}</span> },
    { key: "tb_don", header: tr("Giá trị TB đơn"), kieu: "number", className: "text-right", lay: (r) => tbDon(r), render: (r) => <span className={so}>{fmtVND(tbDon(r))}</span> },
  ];
}
function cotUpsale(r: DongDt) {
  return { so_ca_co_dt: r.so_ca_co_dt, upsale: pctUpsale(r), dt_tb: r.so_ca ? Math.round(r.doanh_thu / r.so_ca) : 0, tb_don: tbDon(r) };
}
const NHAN_UPSALE = { so_ca_co_dt: "Ca phát sinh DT", upsale: "% Upsale", dt_tb: "DT trung bình / ca", tb_don: "Giá trị TB đơn" };

interface RevenueByDim {
  totals: { tong: number; dt_san_pham: number; dt_linh_kien: number; dt_dich_vu: number };
  byDim: { nhom: string; so_ca: number; so_ca_co_dt?: number; doanh_thu: number }[];
}

export function RevenueModule() {
  const [filters, setFilters] = useLocalStorageState<DashboardFilters>("filters:revenue", { khu_vuc: ALL_KHU_VUC, hang: ALL_HANG, thang: CURRENT_MONTH_VALUE });
  const filterParams = {
    khu_vuc: filters.khu_vuc !== ALL_KHU_VUC ? filters.khu_vuc : undefined,
    hang: filters.hang !== ALL_HANG ? filters.hang : undefined,
    thang: filters.thang,
  };

  const byKhuVucQ = useQuery({
    queryKey: ["revenue-khuvuc", filterParams],
    queryFn: () => api.get<RevenueByDim>(`/revenue${buildQuery({ ...filterParams, dim: "khu_vuc" })}`),
  });
  // 2026-11-20: gop ma khu vuc la (B2B ma cu/moi) ve khu vuc chuan, xep theo thu tu khu vuc co dinh.
  const byKhuVuc = useMemo(
    () => (byKhuVucQ.data ? { ...byKhuVucQ.data, byDim: gopTheoKhuVuc(byKhuVucQ.data.byDim, (r) => r.nhom, (ds, k) => congDong(ds, { nhom: k })) } : undefined),
    [byKhuVucQ.data],
  );
  const byHangQ = useQuery({
    queryKey: ["revenue-hang", filterParams],
    queryFn: () => api.get<RevenueByDim>(`/revenue${buildQuery({ ...filterParams, dim: "hang" })}`),
  });
  const byHang = byHangQ.data;
  const byKtvQ = useQuery({
    queryKey: ["revenue-ktv", filterParams],
    queryFn: () => api.get<RevenueByDim>(`/revenue${buildQuery({ ...filterParams, dim: "ky_thuat_vien" })}`),
  });
  const byKtv = byKtvQ.data;

  // Bo loc Tinh rieng cho bang KTV (2026-10-09). Chua chon tinh -> giu nguyen so lieu cu (dim ky_thuat_vien, dong bo
  // bao cao 08:00); chon tinh -> cong tu dim "ky_thuat_vien_tinh" (KTV x tinh) da chuan hoa ten tinh.
  // 2026-10-10: ten tinh theo che do "Địa giới cũ / mới" chung (lib/diaGioi.ts) - server tra cap tho (tinh, tinh_moi).
  const { mode: dgMode, idx: dgIdx } = useDiaGioiIndex();
  const tenTinh = (r: { tinh: string | null; tinh_moi: string | null }) => nhanTinh(dgMode, dgIdx.tinh(dgMode, r));
  const [tinhFilter, setTinhFilter] = useState("");
  useEffect(() => setTinhFilter(""), [dgMode]);
  const byKtvTinhQ = useQuery({
    queryKey: ["revenue-ktv-tinh", filterParams],
    queryFn: () => api.get<{ byDim: RevenueKtvTinhRow[] }>(`/revenue${buildQuery({ ...filterParams, dim: "ky_thuat_vien_tinh" })}`),
  });
  const byKtvTinh = byKtvTinhQ.data;
  const tinhOptions = useMemo(
    () => [...new Set((byKtvTinh?.byDim ?? []).map(tenTinh))].sort(soSanhTen),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [byKtvTinh, dgMode, dgIdx],
  );
  const tinhChon = useMemo(() => new Set(tinhFilter.split("|").filter(Boolean)), [tinhFilter]);
  const ktvRows = useMemo((): ({ nhom: string } & DongDt)[] => {
    // Chua loc tinh + du lieu (snapshot 08:00 / cache) da co so_ca_co_dt -> dung thang; snapshot tao truoc 2026-10-09
    // chua co cot nay -> gom tu KTV x tinh (song) de cot Upsale khong bi trong.
    const snap = byKtv?.byDim ?? [];
    if (tinhChon.size === 0 && (snap.length === 0 || snap[0].so_ca_co_dt !== undefined)) {
      return snap.map((r) => ({ ...r, so_ca_co_dt: r.so_ca_co_dt ?? 0 }));
    }
    const gom = new Map<string, { nhom: string } & DongDt>();
    for (const r of byKtvTinh?.byDim ?? []) {
      if (tinhChon.size > 0 && !tinhChon.has(tenTinh(r))) continue;
      const g = gom.get(r.nhom) ?? { nhom: r.nhom, so_ca: 0, so_ca_co_dt: 0, doanh_thu: 0 };
      g.so_ca += r.so_ca;
      g.so_ca_co_dt += r.so_ca_co_dt ?? 0;
      g.doanh_thu += r.doanh_thu ?? 0;
      gom.set(r.nhom, g);
    }
    return [...gom.values()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tinhChon, byKtv, byKtvTinh, dgMode, dgIdx]);

  // Bao cao "Doanh thu theo tinh" (2026-10-09): moi ca (ke ca chua gan KTV), gop theo ten tinh da chuan hoa; bam 1 dong
  // -> them/bo tinh do vao bo loc Tinh cua bang KTV ben duoi.
  const byTinhQ = useQuery({
    queryKey: ["revenue-tinh", filterParams],
    queryFn: () =>
      api.get<{ byDim: { tinh: string | null; tinh_moi: string | null; so_ca: number; so_ca_co_dt: number; doanh_thu: number }[] }>(
        `/revenue${buildQuery({ ...filterParams, dim: "tinh" })}`,
      ),
  });
  const byTinh = byTinhQ.data;
  const tinhRows = useMemo(() => {
    const gom = new Map<string, { tinh: string } & DongDt>();
    for (const r of byTinh?.byDim ?? []) {
      const t = tenTinh(r);
      const g = gom.get(t) ?? { tinh: t, so_ca: 0, so_ca_co_dt: 0, doanh_thu: 0 };
      g.so_ca += r.so_ca;
      g.so_ca_co_dt += r.so_ca_co_dt ?? 0;
      g.doanh_thu += r.doanh_thu ?? 0;
      gom.set(t, g);
    }
    return [...gom.values()].sort((a, b) => b.doanh_thu - a.doanh_thu);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byTinh, dgMode, dgIdx]);
  const tinhTong = useMemo(
    () =>
      tinhRows.reduce(
        (acc, r) => ({ so_ca: acc.so_ca + r.so_ca, so_ca_co_dt: acc.so_ca_co_dt + r.so_ca_co_dt, doanh_thu: acc.doanh_thu + r.doanh_thu }),
        { so_ca: 0, so_ca_co_dt: 0, doanh_thu: 0 },
      ),
    [tinhRows],
  );
  const tinhMax = tinhRows[0]?.doanh_thu ?? 0;
  const toggleTinh = (t: string) => {
    const next = new Set(tinhChon);
    if (next.has(t)) next.delete(t);
    else next.add(t);
    setTinhFilter([...next].join("|"));
  };

  const totals = byKhuVuc?.totals;

  // Dong "Tong cong" dau bang KTV - cong so_ca/doanh_thu tren cac dong dang hien, tinh lai "DT trung
  // binh/ca" tu tong (khong cong trung binh cua trung binh tung dong).
  const ktvTotal = useMemo(
    (): DongDt => ({
      so_ca: ktvRows.reduce((acc, r) => acc + r.so_ca, 0),
      so_ca_co_dt: ktvRows.reduce((acc, r) => acc + r.so_ca_co_dt, 0),
      doanh_thu: ktvRows.reduce((acc, r) => acc + r.doanh_thu, 0),
    }),
    [ktvRows],
  );

  // Cot dau tien (Ky thuat vien) sap A-Z.
  const sortedKtvRows = [...ktvRows].sort((a, b) => soSanhNhom(a.nhom, b.nhom));

  const dsQ = [byKhuVucQ, byHangQ, byKtvQ, byKtvTinhQ, byTinhQ];
  return (
    <div className="anim-in">
      <FilterBar filters={filters} setFilters={setFilters} />
      <BaoCaoDangTai
        dangTai={dsQ.some((q) => q.isFetching)}
        loi={dsQ.find((q) => q.error)?.error}
        onThuLai={() => dsQ.forEach((q) => q.error && void q.refetch())}
      />
      <div className="flex flex-wrap gap-3 mb-4">
        <StatCard label={tr("Tổng doanh thu")} value={fmtVND(totals?.tong)} tone="ocean" />
        <StatCard label={tr("DT sản phẩm")} value={fmtVND(totals?.dt_san_pham)} tone="teal" />
        <StatCard label={tr("DT linh kiện")} value={fmtVND(totals?.dt_linh_kien)} tone="amber" />
        <StatCard label={tr("DT dịch vụ")} value={fmtVND(totals?.dt_dich_vu)} tone="coral" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <Card className="p-4">
          <div className="font-display font-bold text-sm mb-3">{tr("Doanh thu theo khu vực")}</div>
          <ChartCanvas
            type="bar"
            data={{ labels: (byKhuVuc?.byDim ?? []).map((x) => shortKhuVuc(x.nhom)), datasets: [{ label: "Doanh thu", data: (byKhuVuc?.byDim ?? []).map((x) => x.doanh_thu), backgroundColor: "#1591C9", borderRadius: 6 }] }}
          />
        </Card>
        <Card className="p-4">
          <div className="font-display font-bold text-sm mb-3">{tr("Doanh thu theo hãng")}</div>
          <ChartCanvas
            type="bar"
            data={{ labels: (byHang?.byDim ?? []).map((x) => x.nhom), datasets: [{ label: "Doanh thu", data: (byHang?.byDim ?? []).map((x) => x.doanh_thu), backgroundColor: "#159C93", borderRadius: 6 }] }}
          />
        </Card>
      </div>
      <Card className="p-4 mb-4">
        <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
          <div>
            <div className="font-display font-bold text-sm">
              {tr("Doanh thu theo tỉnh")} <span className="text-xs font-semibold text-[var(--ocean-600)]">· {DIA_GIOI_LABEL[dgMode]}</span>
            </div>
            <div className="text-xs text-[var(--ink-400)] mt-0.5">{tr("Tất cả ca tính KPI (kể cả chưa gán KTV), sắp theo doanh thu · bấm 1 tỉnh để lọc bảng KTV bên dưới")}</div>
          </div>
          <LocTren className="contents"><Btn
            variant="ghost"
            size="sm"
            onClick={() =>
              exportRowsToExcel(
                tinhRows.map((r) => ({
                  tinh: r.tinh,
                  so_ca: r.so_ca,
                  ...cotUpsale(r),
                  doanh_thu: r.doanh_thu,
                  ty_trong: tinhTong.doanh_thu ? `${((r.doanh_thu / tinhTong.doanh_thu) * 100).toFixed(1)}%` : "0%",
                })),
                "doanh_thu_theo_tinh.xlsx",
                "Data",
                { tinh: NHAN_CAP_1[dgMode], so_ca: "Số ca HT XLSC", doanh_thu: "Doanh thu", ty_trong: "Tỷ trọng", ...NHAN_UPSALE },
              )
            }
          >
            {tr("⬇ Xuất Excel")}</Btn></LocTren>
        </div>
        {/* Đợt C (v1.720): bảng dùng chung + dòng tổng (tính lại theo dòng sau lọc cột); bấm 1 tỉnh = lọc bảng KTV như cũ */}
        <BangMay<DongTinh>
          rows={tinhRows.map((r, i) => ({ ...r, hang: i + 1 }))}
          rowKey={(r) => r.tinh}
          onRowClick={(r) => toggleTinh(r.tinh)}
          rowClassName={(r) => (tinhChon.has(r.tinh) ? "bg-[var(--ocean-100)]" : "")}
          chinh
          storageKey="revenue-theo-tinh"
          tieuDe={tr("Doanh thu theo tỉnh")}
          soDongTrang={100}
          emptyText={tr("Không có dữ liệu.")}
          dongTong={(ds) => (ds.length ? { ...congDt(ds), tinh: `${tr("Tổng cộng (")}${ds.length}  ${tr("tỉnh)")}`, hang: null, tong: true } : null)}
          cot={[
            { key: "hang", header: "#", kieu: "number", className: "w-10", render: (r) => <span className="text-xs text-[var(--ink-400)]">{r.hang ?? ""}</span> },
            { key: "tinh", header: NHAN_CAP_1[dgMode], kieu: "text", render: (r) => <span className="font-semibold">{!r.tong && tinhChon.has(r.tinh) && <span className="text-[var(--ocean-600)]">✓ </span>}{r.tinh}</span> },
            ...cotDt<DongTinh>(),
            {
              key: "ty_trong",
              header: tr("Tỷ trọng"),
              kieu: "number",
              lay: (r) => r.doanh_thu,
              className: "w-[22%]",
              render: (r) =>
                r.tong ? (
                  <span className="text-xs text-[var(--ink-400)]">100%</span>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-[var(--ocean-500)]" style={{ width: `${tinhMax ? (r.doanh_thu / tinhMax) * 100 : 0}%` }} />
                    </div>
                    <span className="text-xs font-mono w-12 text-right">{(tinhTong.doanh_thu ? (r.doanh_thu / tinhTong.doanh_thu) * 100 : 0).toFixed(1)}%</span>
                  </div>
                ),
            },
          ]}
        />
      </Card>

      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="font-display font-bold text-sm">
            {tr("Doanh thu theo kỹ thuật viên")}{tinhChon.size > 0 && <span className="ml-2 text-xs font-semibold text-[var(--ocean-600)]">· {[...tinhChon].join(", ")}</span>}
          </div>
          <div className="flex items-center gap-2">
            <MultiSelectFilter label={NHAN_CAP_1[dgMode]} value={tinhFilter} onChange={setTinhFilter} options={tinhOptions} />
            <Btn
              variant="ghost"
              size="sm"
              onClick={() =>
                exportRowsToExcel(
                  sortedKtvRows.map((r) => ({
                    nhom: r.nhom,
                    so_ca: r.so_ca,
                    ...cotUpsale(r),
                    doanh_thu: r.doanh_thu,
                    ...(tinhChon.size > 0 ? { tinh: [...tinhChon].join(", ") } : {}),
                  })),
                  tinhChon.size > 0 ? "doanh_thu_ky_thuat_vien_theo_tinh.xlsx" : "doanh_thu_ky_thuat_vien.xlsx",
                  "Data",
                  { nhom: "Kỹ thuật viên", so_ca: "Số ca HT XLSC", doanh_thu: "Doanh thu", tinh: "Tỉnh (bộ lọc)", ...NHAN_UPSALE },
                )
              }
            >
              {tr("⬇ Xuất Excel")}</Btn>
          </div>
        </div>
        {/* Đợt C (v1.720): bảng dùng chung + dòng tổng theo dòng sau lọc cột; mặc định sắp KTV A-Z như cũ */}
        <BangMay<DongKtv>
          rows={sortedKtvRows}
          rowKey={(r) => r.nhom}
          storageKey="revenue-theo-ktv"
          tieuDe={tr("Doanh thu theo kỹ thuật viên")}
          emptyText={tr("Không có dữ liệu.")}
          dongTong={(ds) => (ds.length ? { ...congDt(ds), nhom: tr("Tổng cộng"), tong: true } : null)}
          cot={[{ key: "nhom", header: tr("Kỹ thuật viên"), kieu: "text", render: (r) => <span className="font-semibold">{r.nhom}</span> }, ...cotDt<DongKtv>()]}
        />
      </Card>
    </div>
  );
}
