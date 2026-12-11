// Tab "Báo cáo hài lòng" trong menu Tổng quan (v1.787, chu he thong 2026-12-11: "thêm bc hài lòng" - theo vung, KTV / tram, ly do khong
// hai long, xu huong; moi nuoc theo nuoc dang xem). Nguon GET /dashboard/hai-long (backend lib/haiLongReport.ts): khao sat Odoo
// (case_khao_sat_hai_long_odoo) cua ca DONG trong ky, theo ngay dong ca. Loc khu vuc / nhan / tram chay phia trinh duyet tren so da gom.
// Ty le hai long = (Hài lòng + Rất hài lòng) / so ca co 1 trong 5 muc danh gia (khong tinh "KH không đánh giá" / "không làm việc trực tiếp").
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, buildQuery } from "../api/client";
import { Select } from "../components/ui/Select";
import { ONhom } from "../components/ui/ONhom";
import { Card } from "../components/ui/Card";
import { Btn } from "../components/ui/Btn";
import { StatCard } from "../components/ui/StatCard";
import { BangMay, type CotMay } from "../components/ui/BangMay";
import { MultiSelectFilter } from "../components/MultiSelectFilter";
import { LocTren } from "../components/LocTren";
import { ChartCanvas } from "../components/chart/ChartCanvas";
import { NutCopyTen } from "../components/KtvNameWithPhone";
import { useLocalStorageState } from "../hooks/useLocalStorageState";
import { isoWeekOf, isoWeekRange, isoWeeksInYear } from "../lib/isoWeek";
import { hienHaiLong, nhanLyDoDanhGia } from "../lib/odooBoSung";
import { shortKhuVuc, soSanhNhom } from "../lib/khuVucShortLabel";
import { exportRowsToExcel } from "../lib/exportExcel";
import { tr } from "../i18n/tr";

interface Dong { ngay: string; khu_vuc: string; nhan: string; tram: string; ktv: string; muc: string; ly_do: string; so_ca: number }
interface CaXau { id: string; ngay: string; khu_vuc: string; nhan: string; tram: string; ktv: string; muc: string; ly_do: string; ghi_chu: string }
interface Thang { thang: string; khu_vuc: string; nhan: string; muc: string; so_ca: number }
interface Payload { dong: Dong[]; caKhongHaiLong: CaXau[]; theoThang: Thang[] }

const MUC_HL = ["hai_long", "rat_hai_long"];
const MUC_KHL = ["khong_hai_long", "rat_khong_hai_long"];
const MUC_DANH_GIA = ["rat_khong_hai_long", "khong_hai_long", "binh_thuong", "hai_long", "rat_hai_long"];
const DELIM = "|";
const TRONG = "(Trống)";

interface Gom { nhom: string; phu?: string; daKs: number; hl: number; bt: number; khl: number; khongKs: number }
const gomRong = (nhom: string, phu?: string): Gom => ({ nhom, phu, daKs: 0, hl: 0, bt: 0, khl: 0, khongKs: 0 });
function cong(g: Gom, muc: string, n: number) {
  if (MUC_DANH_GIA.includes(muc)) g.daKs += n;
  else g.khongKs += n;
  if (MUC_HL.includes(muc)) g.hl += n;
  else if (MUC_KHL.includes(muc)) g.khl += n;
  else if (muc === "binh_thuong") g.bt += n;
}
/** Nhan ly do bo tien to "Không hài lòng: " (moi ngon ngu: cat phan truoc dau ":" dau tien) - bang / bieu do ly do chi co ca khong hai long. */
const nhanLyDoNgan = (ma: string) => {
  const n = nhanLyDoDanhGia(ma);
  if (!n) return TRONG;
  const i = n.indexOf(": ");
  return i > 0 ? n.slice(i + 2) : n;
};
const tyLe = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const pt = (v: number | null) => (v === null ? "—" : `${v}%`);

const homNayVn = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const ngayVn = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const truNgay = (iso: string, n: number) => new Date(Date.parse(iso) - n * 86400000).toISOString().slice(0, 10);
const thangSau = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return `${mo === 12 ? y + 1 : y}-${String(mo === 12 ? 1 : mo + 1).padStart(2, "0")}`;
};

export function BaoCaoHaiLongModule({ openCase }: { openCase?: (id: string, tab?: string) => void }) {
  const tuanNay = isoWeekOf();
  const thangNay = homNayVn().slice(0, 7);
  const [cheDoKy, setCheDoKy] = useLocalStorageState<"tuan" | "thang">("filters:hai-long-ky", "thang");
  const [tuanChon, setTuanChon] = useLocalStorageState("filters:hai-long-tuan", "");
  const [thangChon, setThangChon] = useLocalStorageState("filters:hai-long-thang", "");
  const [theo, setTheo] = useLocalStorageState<"ktv" | "tram">("filters:hai-long-theo", "ktv");
  const [locKv, setLocKv] = useLocalStorageState("filters:hai-long-kv", "");
  const [locNhan, setLocNhan] = useLocalStorageState("filters:hai-long-nhan", "");
  const [locTram, setLocTram] = useLocalStorageState("filters:hai-long-tram", "");
  const [y, w] = (tuanChon || `${tuanNay.year}-${tuanNay.week}`).split("-").map(Number);
  const thang = /^\d{4}-\d{2}$/.test(thangChon) ? thangChon : thangNay;
  const laTuanNay = y === tuanNay.year && w === tuanNay.week;
  const ky = (() => {
    if (cheDoKy === "tuan") {
      const r = isoWeekRange(y, w);
      return { tu: r.tu_ngay, den: r.den_ngay };
    }
    return { tu: `${thang}-01`, den: `${thangSau(thang)}-01` };
  })();
  const chonTuan = (t: { year: number; week: number }) => setTuanChon(t.year === tuanNay.year && t.week === tuanNay.week ? "" : `${t.year}-${t.week}`);
  const doiTuan = (buoc: number) => {
    const t = isoWeekOf(new Date(Date.parse(ky.tu) + buoc * 7 * 86400000).toISOString().slice(0, 10));
    if (t.year > tuanNay.year || (t.year === tuanNay.year && t.week > tuanNay.week)) return;
    chonTuan(t);
  };
  const tuanOptions = [tuanNay.year, tuanNay.year - 1].flatMap((nam) =>
    Array.from({ length: isoWeeksInYear(nam) }, (_, i) => i + 1)
      .filter((t) => nam < tuanNay.year || t <= tuanNay.week)
      .reverse()
      .map((t) => {
        const r = isoWeekRange(nam, t);
        return { value: `${nam}-${t}`, label: `${tr("Tuần {0}/{1}", t, nam)} · ${ngayVn(r.tu_ngay)}–${ngayVn(truNgay(r.den_ngay, 1))}` };
      }),
  );
  const thangOptions = Array.from({ length: 13 }, (_, i) => {
    const [ny, nm] = thangNay.split("-").map(Number);
    const v = new Date(Date.UTC(ny, nm - 1 - i, 1)).toISOString().slice(0, 7);
    return { value: v, label: `${tr("Tháng {0}", `${v.slice(5, 7)}/${v.slice(0, 4)}`)}${i === 0 ? ` (${tr("tháng hiện tại")})` : ""}` };
  });

  const q = useQuery({
    queryKey: ["dashboard-hai-long", ky.tu, ky.den],
    queryFn: () => api.get<Payload>(`/dashboard/hai-long${buildQuery({ tu: ky.tu, den: ky.den })}`),
  });

  const chon = (s: string) => (s ? s.split(DELIM) : []);
  const kvChon = chon(locKv);
  const nhanChon = chon(locNhan);
  const tramChon = chon(locTram);
  const hop = (r: { khu_vuc: string; nhan?: string; tram?: string }) =>
    (!kvChon.length || kvChon.includes(r.khu_vuc)) &&
    (!nhanChon.length || r.nhan === undefined || nhanChon.includes(r.nhan)) &&
    (!tramChon.length || r.tram === undefined || tramChon.includes(r.tram));

  const all = q.data?.dong ?? [];
  const dong = useMemo(() => all.filter(hop), [all, locKv, locNhan, locTram]); // eslint-disable-line react-hooks/exhaustive-deps
  const dsKv = useMemo(() => [...new Set(all.map((r) => r.khu_vuc))].sort(soSanhNhom), [all]);
  const dsNhan = useMemo(() => [...new Set(all.map((r) => r.nhan))].sort(), [all]);
  const dsTram = useMemo(() => [...new Set(all.map((r) => r.tram))].sort((a, b) => a.localeCompare(b, "vi")), [all]);

  const tong = useMemo(() => {
    const g = gomRong(tr("Tổng cộng"));
    for (const r of dong) cong(g, r.muc, r.so_ca);
    return g;
  }, [dong]);

  const gomTheo = (khoa: (r: Dong) => [string, string?]) => {
    const m = new Map<string, Gom>();
    for (const r of dong) {
      const [nhom, phu] = khoa(r);
      const k = `${nhom}\u001f${phu ?? ""}`;
      const g = m.get(k) ?? gomRong(nhom, phu);
      cong(g, r.muc, r.so_ca);
      m.set(k, g);
    }
    return [...m.values()];
  };
  const theoVung = useMemo(() => gomTheo((r) => [r.khu_vuc, r.nhan]).sort((a, b) => soSanhNhom(a.nhom, b.nhom) || (a.phu ?? "").localeCompare(b.phu ?? "")), [dong]); // eslint-disable-line react-hooks/exhaustive-deps
  const theoNguoi = useMemo(
    () => gomTheo((r) => (theo === "tram" ? [r.tram || TRONG, r.khu_vuc] : [r.ktv || TRONG])).sort((a, b) => b.daKs - a.daKs),
    [dong, theo], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const theoLyDo = useMemo(() => {
    const m = new Map<string, { ly_do: string; muc: string; so_ca: number }>();
    for (const r of dong) {
      if (!MUC_KHL.includes(r.muc)) continue;
      const k = r.ly_do || "";
      const v = m.get(k) ?? { ly_do: k, muc: r.muc, so_ca: 0 };
      v.so_ca += r.so_ca;
      m.set(k, v);
    }
    return [...m.values()].sort((a, b) => b.so_ca - a.so_ca);
  }, [dong]);
  const theoNgay = useMemo(() => {
    const m = new Map<string, Gom>();
    for (const r of dong) {
      const g = m.get(r.ngay) ?? gomRong(r.ngay);
      cong(g, r.muc, r.so_ca);
      m.set(r.ngay, g);
    }
    return [...m.values()].sort((a, b) => a.nhom.localeCompare(b.nhom));
  }, [dong]);
  const theoThang = useMemo(() => {
    const m = new Map<string, Gom>();
    for (const r of q.data?.theoThang ?? []) {
      if (!hop({ khu_vuc: r.khu_vuc, nhan: r.nhan })) continue;
      const g = m.get(r.thang) ?? gomRong(r.thang);
      cong(g, r.muc, r.so_ca);
      m.set(r.thang, g);
    }
    return [...m.values()].sort((a, b) => a.nhom.localeCompare(b.nhom));
  }, [q.data, locKv, locNhan]); // eslint-disable-line react-hooks/exhaustive-deps
  const caXau = useMemo(() => (q.data?.caKhongHaiLong ?? []).filter(hop), [q.data, locKv, locNhan, locTram]); // eslint-disable-line react-hooks/exhaustive-deps

  const cotTyLe = <T extends Gom>(): CotMay<T>[] => [
    { key: "daKs", header: tr("Đã khảo sát"), kieu: "number", render: (r) => <span className="font-mono">{r.daKs}</span> },
    { key: "hl", header: tr("Hài lòng"), kieu: "number", render: (r) => <span className="font-mono">{r.hl}</span> },
    { key: "bt", header: tr("Bình thường"), kieu: "number", render: (r) => <span className="font-mono">{r.bt}</span> },
    { key: "khl", header: tr("Không hài lòng"), kieu: "number", render: (r) => <span className={`font-mono ${r.khl ? "text-[var(--coral-600)] font-semibold" : ""}`}>{r.khl}</span> },
    {
      key: "ty_le",
      header: tr("Tỷ lệ hài lòng"),
      kieu: "number",
      lay: (r) => tyLe(r.hl, r.daKs) ?? -1,
      render: (r) => <span className="font-mono font-semibold">{pt(tyLe(r.hl, r.daKs))}</span>,
    },
    { key: "khongKs", header: tr("Không khảo sát được"), kieu: "number", render: (r) => <span className="font-mono text-[var(--ink-400)]">{r.khongKs}</span> },
  ];
  const cotVung: CotMay<Gom>[] = [
    { key: "nhom", header: tr("Khu vực"), kieu: "list", lay: (r) => shortKhuVuc(r.nhom), render: (r) => <span className="font-semibold">{shortKhuVuc(r.nhom)}</span> },
    { key: "phu", header: tr("Nhãn"), kieu: "list", lay: (r) => r.phu || TRONG, render: (r) => (r.phu === undefined ? "" : r.phu || TRONG) },
    ...cotTyLe<Gom>(),
  ];
  const cotNguoi: CotMay<Gom>[] = [
    {
      key: "nhom",
      header: theo === "tram" ? tr("Trạm") : tr("KTV"),
      kieu: "text",
      render: (r) => (
        <span className="font-semibold inline-flex items-center gap-1">
          {r.nhom}
          {r.nhom !== TRONG && <NutCopyTen ten={r.nhom} />}
        </span>
      ),
    },
    // Theo KTV: ten KTV hien thi da kem [ma tram] (lib/ktvHienThi.ts) nen khong lap cot tram; theo tram: kem khu vuc.
    ...(theo === "tram"
      ? [{ key: "phu", header: tr("Khu vực"), kieu: "list" as const, lay: (r: Gom) => shortKhuVuc(r.phu ?? ""), render: (r: Gom) => shortKhuVuc(r.phu ?? "") }]
      : []),
    ...cotTyLe<Gom>(),
  ];
  const cotCa: CotMay<CaXau>[] = [
    {
      key: "id",
      header: tr("Mã ca"),
      kieu: "text",
      render: (r) => (
        <span className="font-mono font-semibold inline-flex items-center gap-1">
          {r.id}
          <NutCopyTen ten={r.id} />
        </span>
      ),
    },
    { key: "ngay", header: tr("Ngày đóng ca"), kieu: "date", render: (r) => ngayVn(r.ngay) },
    { key: "khu_vuc", header: tr("Khu vực"), kieu: "list", lay: (r) => shortKhuVuc(r.khu_vuc), render: (r) => shortKhuVuc(r.khu_vuc) },
    { key: "tram", header: tr("Trạm"), kieu: "text", render: (r) => r.tram },
    { key: "ktv", header: tr("KTV"), kieu: "text", render: (r) => r.ktv },
    { key: "muc", header: tr("Mức"), kieu: "list", lay: (r) => hienHaiLong(r.muc)?.nhan ?? r.muc, render: (r) => <span className="text-[var(--coral-600)] font-semibold">{hienHaiLong(r.muc)?.nhan ?? r.muc}</span> },
    { key: "ly_do", header: tr("Lý do"), kieu: "list", lay: (r) => nhanLyDoDanhGia(r.ly_do) ?? TRONG, render: (r) => nhanLyDoDanhGia(r.ly_do) ?? TRONG },
    { key: "ghi_chu", header: tr("Ghi chú"), kieu: "text", render: (r) => <span className="text-xs text-[var(--ink-600)]">{r.ghi_chu}</span> },
  ];

  const kyLabel =
    cheDoKy === "tuan"
      ? `${tr("Tuần {0}/{1}", w, y)} · ${ngayVn(ky.tu)} → ${ngayVn(truNgay(ky.den, 1))}`
      : tr("Tháng {0}", `${thang.slice(5, 7)}/${thang.slice(0, 4)}`);

  function xuat() {
    const dongGom = (g: Gom) => ({ daKs: g.daKs, hl: g.hl, bt: g.bt, khl: g.khl, ty_le: pt(tyLe(g.hl, g.daKs)), khongKs: g.khongKs });
    const nhanCot = { daKs: "Đã khảo sát", hl: "Hài lòng", bt: "Bình thường", khl: "Không hài lòng", ty_le: "Tỷ lệ hài lòng", khongKs: "Không khảo sát được" };
    void exportRowsToExcel(
      [
        { khu_vuc: "Tổng cộng", nhan: "", ...dongGom(tong) },
        ...theoVung.map((g) => ({ khu_vuc: shortKhuVuc(g.nhom), nhan: g.phu || TRONG, ...dongGom(g) })),
      ],
      `bao_cao_hai_long_${ky.tu}.xlsx`,
      "Theo vung",
      { khu_vuc: "Khu vực", nhan: "Nhãn", ...nhanCot },
      { skipColumnPicker: true },
    );
  }

  const tlTong = tyLe(tong.hl, tong.daKs);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <ONhom ariaLabel={tr("Xem theo")} value={cheDoKy} onChange={setCheDoKy} options={[{ value: "tuan" as const, label: tr("Theo tuần") }, { value: "thang" as const, label: tr("Theo tháng") }]} />
        {cheDoKy === "tuan" ? (
          <>
            <button type="button" className="nut-tron" title={tr("Tuần trước")} onClick={() => doiTuan(-1)}>◀</button>
            <Select value={`${y}-${w}`} onChange={(v) => { const [a, b] = v.split("-"); chonTuan({ year: Number(a), week: Number(b) }); }} options={tuanOptions} />
            <button type="button" className="nut-tron" title={tr("Tuần sau")} disabled={laTuanNay} onClick={() => doiTuan(1)}>▶</button>
          </>
        ) : (
          <Select value={thang} onChange={(v) => setThangChon(v === thangNay ? "" : v)} options={thangOptions} />
        )}
      </div>
      <LocTren className="flex items-center gap-2 flex-wrap">
        <MultiSelectFilter label={tr("Khu vực")} value={locKv} onChange={setLocKv} options={dsKv.map((v) => ({ value: v, label: shortKhuVuc(v) }))} />
        <MultiSelectFilter label={tr("Nhãn")} value={locNhan} onChange={setLocNhan} options={dsNhan.map((v) => ({ value: v, label: v || TRONG }))} />
        <MultiSelectFilter label={tr("Trạm")} value={locTram} onChange={setLocTram} options={dsTram.map((v) => ({ value: v, label: v || TRONG }))} />
        <Btn variant="ghost" size="sm" disabled={!q.data} onClick={xuat}>
          {tr("⬇ Xuất Excel")}
        </Btn>
      </LocTren>
      <p className="text-xs text-[var(--ink-400)] mb-3">
        {kyLabel} · {tr("Khảo sát hài lòng Odoo của ca đóng trong kỳ (theo ngày đóng ca).")}{" "}
        {tr("Tỷ lệ hài lòng = (Hài lòng + Rất hài lòng) / số ca có 1 trong 5 mức đánh giá; \"KH không đánh giá\" / \"không làm việc trực tiếp\" tính là không khảo sát được.")}
      </p>
      {q.isError ? (
        <Card className="p-4">
          <div className="text-sm text-[var(--coral-600)] flex items-center gap-3">
            {tr("Không tải được dữ liệu")}
            <Btn variant="ghost" size="sm" onClick={() => q.refetch()}>{tr("Tải lại")}</Btn>
          </div>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 mb-4">
            <StatCard size="sm" label={tr("Tỷ lệ hài lòng")} value={q.isLoading ? "…" : pt(tlTong)} tone="teal" />
            <StatCard size="sm" label={tr("Đã khảo sát")} value={q.isLoading ? "…" : tong.daKs} tone="ocean" />
            <StatCard size="sm" label={tr("Hài lòng")} value={q.isLoading ? "…" : tong.hl} tone="teal" />
            <StatCard size="sm" label={tr("Không hài lòng")} value={q.isLoading ? "…" : tong.khl} tone="coral" />
            <StatCard size="sm" label={tr("Không khảo sát được")} value={q.isLoading ? "…" : tong.khongKs} tone="gray" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2 mb-4">
            <Card className="p-4">
              <div className="font-display font-bold text-sm mb-3">{tr("Xu hướng tỷ lệ hài lòng theo ngày")}</div>
              <ChartCanvas
                type="line"
                height={220}
                data={{
                  labels: theoNgay.map((g) => ngayVn(g.nhom)),
                  datasets: [{ label: tr("Tỷ lệ hài lòng (%)"), data: theoNgay.map((g) => tyLe(g.hl, g.daKs)), borderColor: "#2fb350", backgroundColor: "#2fb350", tension: 0.3 }],
                }}
                options={{ scales: { y: { beginAtZero: true, max: 100 } } }}
              />
            </Card>
            <Card className="p-4">
              <div className="font-display font-bold text-sm mb-3">{tr("Xu hướng 6 tháng gần nhất")}</div>
              <ChartCanvas
                type="bar"
                height={220}
                data={{
                  labels: theoThang.map((g) => `${g.nhom.slice(5, 7)}/${g.nhom.slice(0, 4)}`),
                  datasets: [{ label: tr("Tỷ lệ hài lòng (%)"), data: theoThang.map((g) => tyLe(g.hl, g.daKs)), backgroundColor: "#2fb350", borderRadius: 6 }],
                }}
                options={{ scales: { y: { beginAtZero: true, max: 100 } } }}
              />
            </Card>
          </div>

          <Card className="p-4 mb-4">
            <BangMay
              tieuDe={<span className="font-display font-bold text-sm">{tr("Tỷ lệ hài lòng theo vùng")}</span>}
              rows={theoVung}
              cot={cotVung}
              rowKey={(r) => `${r.nhom}|${r.phu}`}
              storageKey="hai-long-vung"
              dongTong={(ds) => {
                const g = gomRong(tr("Tổng cộng"));
                for (const r of ds) { g.daKs += r.daKs; g.hl += r.hl; g.bt += r.bt; g.khl += r.khl; g.khongKs += r.khongKs; }
                return g;
              }}
              isLoading={q.isLoading}
              emptyText={tr("Chưa có khảo sát trong kỳ")}
            />
          </Card>

          <Card className="p-4 mb-4">
            <BangMay
              tieuDe={
                <span className="flex items-center gap-3 flex-wrap">
                  <span className="font-display font-bold text-sm">{tr("Tỷ lệ hài lòng theo KTV / trạm")}</span>
                  <ONhom ariaLabel={tr("Gom theo")} value={theo} onChange={setTheo} options={[{ value: "ktv" as const, label: tr("Theo KTV") }, { value: "tram" as const, label: tr("Theo trạm") }]} />
                </span>
              }
              rows={theoNguoi}
              cot={cotNguoi}
              rowKey={(r) => `${r.nhom}|${r.phu}`}
              storageKey={`hai-long-${theo}`}
              sapMacDinh={{ by: "daKs", dir: "desc" }}
              isLoading={q.isLoading}
              emptyText={tr("Chưa có khảo sát trong kỳ")}
            />
          </Card>

          <div className="grid gap-4 lg:grid-cols-2 mb-4">
            <Card className="p-4">
              <div className="font-display font-bold text-sm mb-3">{tr("Lý do không hài lòng")}</div>
              <ChartCanvas
                type="bar"
                height={Math.max(180, theoLyDo.length * 30)}
                data={{
                  labels: theoLyDo.map((r) => nhanLyDoNgan(r.ly_do)),
                  datasets: [{ label: tr("Số ca"), data: theoLyDo.map((r) => r.so_ca), backgroundColor: "#ff3b30", borderRadius: 6 }],
                }}
                options={{ indexAxis: "y" }}
              />
            </Card>
            <Card className="p-4">
              <BangMay
                tieuDe={<span className="font-display font-bold text-sm">{tr("Lý do không hài lòng")}</span>}
                rows={theoLyDo}
                cot={[
                  { key: "ly_do", header: tr("Lý do"), kieu: "list", lay: (r) => nhanLyDoNgan(r.ly_do), render: (r) => nhanLyDoNgan(r.ly_do) },
                  { key: "so_ca", header: tr("Số ca"), kieu: "number", render: (r) => <span className="font-mono">{r.so_ca}</span> },
                  { key: "ty_le", header: tr("Tỷ lệ / không hài lòng"), kieu: "number", lay: (r) => tyLe(r.so_ca, tong.khl) ?? 0, render: (r) => <span className="font-mono">{pt(tyLe(r.so_ca, tong.khl))}</span> },
                ]}
                rowKey={(r) => r.ly_do}
                storageKey="hai-long-ly-do"
                sapMacDinh={{ by: "so_ca", dir: "desc" }}
                isLoading={q.isLoading}
                emptyText={tr("Không có ca không hài lòng")}
              />
            </Card>
          </div>

          <Card className="p-4">
            <BangMay
              tieuDe={<span className="font-display font-bold text-sm">{tr("Danh sách ca không hài lòng")}</span>}
              rows={caXau}
              cot={cotCa}
              rowKey={(r) => r.id}
              onRowClick={openCase ? (r) => openCase(r.id) : undefined}
              storageKey="hai-long-ca"
              sapMacDinh={{ by: "ngay", dir: "desc" }}
              isLoading={q.isLoading}
              emptyText={tr("Không có ca không hài lòng")}
            />
          </Card>
        </>
      )}
    </div>
  );
}
