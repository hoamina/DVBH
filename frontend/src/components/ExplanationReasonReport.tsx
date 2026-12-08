import { tr } from "../i18n/tr";
import { gt } from "../lib/banDichDuLieu";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, buildQuery } from "../api/client";
import { useQuocGiaDangXem } from "../lib/phamVi";
import { usePhReportGroups, phGroupForStation } from "../lib/phReportGroups";
import { exportRowsToExcel } from "../lib/exportExcel";
import { Card } from "./ui/Card";
import { Select } from "./ui/Select";
import { Btn } from "./ui/Btn";
import { LyDoGiaiTrinhCharts, type LyDoDong } from "./LyDoGiaiTrinhCharts";
import { shortKhuVuc, khuVucGop, soSanhNhom } from "../lib/khuVucShortLabel";
import { fetchWithHashCache } from "../lib/staticListCache";
import { MultiSelectFilter } from "./MultiSelectFilter";
import { ChartCanvas } from "./chart/ChartCanvas";
import type { LyDoRow } from "../types";
// Phan loai ly do (Cai dat > Ly do cham, migration 0183, v1.690): lay tu danh muc settings_ly_do (cache trinh duyet theo hash,
// khong doc them D1). Ly do khong co trong danh muc / chua phan loai (vd ly do he thong tu ghi ETX) -> "Chưa phân loại".
const PL_CQ = "Chủ quan";
const PL_KQ = "Khách quan";
const PL_CHUA = "Chưa phân loại";
const PHAN_LOAI_DS = [PL_CQ, PL_KQ, PL_CHUA];
const MAU_PL: Record<string, string> = { [PL_CQ]: "#ff9500", [PL_KQ]: "#0071e3", [PL_CHUA]: "#aeaeb2" };
interface ReasonRow { khu_vuc: string | null; tram: string | null; ly_do: string; so_ca: number }
export function ExplanationReasonReport({ khuVuc }: { khuVuc: string }) {
  const [month, setMonth] = useState(() => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7));
  const [dim, setDim] = useState("khu_vuc");
  const [groupFilter, setGroupFilter] = useState("");
  const [locPhanLoai, setLocPhanLoai] = useState(""); // chon nhieu, noi "|" ("" = tat ca)
  const lyDoQ = useQuery({
    queryKey: ["settings-ly-do"],
    queryFn: () => fetchWithHashCache<{ rows: LyDoRow[] }>("settings-ly-do", "/settings/ly-do/version", "/settings/ly-do"),
  });
  const phanLoaiCua = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of lyDoQ.data?.rows ?? []) if (r.phan_loai) m.set(r.ten_ly_do, r.phan_loai);
    return (lyDo: string) => m.get(lyDo) ?? PL_CHUA;
  }, [lyDoQ.data]);
  const plChon = locPhanLoai ? locPhanLoai.split("|") : [];
  const quaLocPL = (lyDo: string) => !plChon.length || plChon.includes(phanLoaiCua(lyDo));
  const isPH = useQuocGiaDangXem() === "PH";
  const [groups, phConLai] = usePhReportGroups();
  const q = useQuery({ queryKey: ["backlog-stats", "giai-trinh-ly-do-thang", month, khuVuc], queryFn: () => api.get<{ rows: ReasonRow[] }>(`/cases/giai-trinh-ly-do-thang${buildQuery({ thang: month, khu_vuc: khuVuc })}`) });
  const rows = useMemo(() => {
    const result = new Map<string, { nhom: string; ly_do: string; phan_loai: string; so_ca: number }>();
    for (const r of q.data?.rows ?? []) {
      const group = phGroupForStation(r.tram, groups, phConLai);
      if (isPH && groupFilter && !groupFilter.split("|").includes(group)) continue;
      if (!quaLocPL(r.ly_do)) continue;
      const nhom = isPH && dim === "nhom" ? group : dim === "tram" ? r.tram ?? tr("Chưa phân công") : r.khu_vuc ? khuVucGop(r.khu_vuc) : tr("Chưa có khu vực"); // 2026-11-20: gop ma la ve khu vuc chuan
      const key = JSON.stringify([nhom, r.ly_do]);
      const row = result.get(key) ?? { nhom, ly_do: r.ly_do, phan_loai: phanLoaiCua(r.ly_do), so_ca: 0 };
      row.so_ca += r.so_ca; result.set(key, row);
    }
    return [...result.values()].sort((a, b) => (dim === "khu_vuc" ? soSanhNhom(a.nhom, b.nhom) : a.nhom.localeCompare(b.nhom, "vi")) || b.so_ca - a.so_ca);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data, dim, isPH, groups, groupFilter, phanLoaiCua, locPhanLoai]);
  const total = rows.reduce((sum, r) => sum + r.so_ca, 0);
  // 2 bieu do (2026-11-18): chia theo khu vuc (PH dang xem "Theo nhom PH" -> theo nhom), cung bo loc nhom PH voi bang.
  const theoNhomPh = isPH && dim === "nhom";
  const dongChart = useMemo<LyDoDong[]>(() => {
    const out: LyDoDong[] = [];
    for (const r of q.data?.rows ?? []) {
      const group = phGroupForStation(r.tram, groups, phConLai);
      if (isPH && groupFilter && !groupFilter.split("|").includes(group)) continue;
      if (!quaLocPL(r.ly_do)) continue;
      out.push({ nhom: theoNhomPh ? group : (r.khu_vuc ? khuVucGop(r.khu_vuc) : tr("Chưa có khu vực")), ly_do: r.ly_do, so_ca: r.so_ca });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data, isPH, groups, groupFilter, theoNhomPh, phanLoaiCua, locPhanLoai]);
  // Tong hop Chu quan / Khach quan: tren TOAN BO dong sau loc nhom PH (khong ap loc phan loai - de luon thay ca 2 phia).
  const tongPL = useMemo(() => {
    const tong = new Map<string, number>();
    const theoNhom = new Map<string, Map<string, number>>();
    for (const r of q.data?.rows ?? []) {
      const group = phGroupForStation(r.tram, groups, phConLai);
      if (isPH && groupFilter && !groupFilter.split("|").includes(group)) continue;
      const pl = phanLoaiCua(r.ly_do);
      const nhom = theoNhomPh ? group : r.khu_vuc ? khuVucGop(r.khu_vuc) : tr("Chưa có khu vực");
      tong.set(pl, (tong.get(pl) ?? 0) + r.so_ca);
      const m = theoNhom.get(nhom) ?? new Map<string, number>();
      m.set(pl, (m.get(pl) ?? 0) + r.so_ca);
      theoNhom.set(nhom, m);
    }
    const nhoms = [...theoNhom.keys()].sort((a, b) => (theoNhomPh ? a.localeCompare(b, "vi") : soSanhNhom(a, b)));
    return { tong, theoNhom, nhoms, all: [...tong.values()].reduce((s, v) => s + v, 0) };
  }, [q.data, isPH, groups, groupFilter, theoNhomPh, phanLoaiCua]);
  const coChuaPL = (tongPL.tong.get(PL_CHUA) ?? 0) > 0;
  const plHien = PHAN_LOAI_DS.filter((p) => p !== PL_CHUA || coChuaPL);
  const pctPL = (v: number, t: number) => (t ? Math.round((v / t) * 1000) / 10 : 0);
  return <Card className="p-4 mt-3">
    <div className="flex flex-wrap gap-2 items-center mb-3">
      <b>{tr("Lý do giải trình cuối cùng theo tháng")}</b>
      <input aria-label={tr("Tháng báo cáo lý do")} type="month" value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} className="border rounded-lg p-1.5" />
      <Select seg value={dim} onChange={setDim} options={[{ value: "khu_vuc", label: tr("Theo khu vực") }, { value: "tram", label: tr("Theo trạm") }, ...(isPH ? [{ value: "nhom", label: tr("Theo nhóm PH") }] : [])]} />
      {/* Đợt B (v1.719): nhóm PH chọn nhiều (nối "|") */}
      {isPH && <MultiSelectFilter label={tr("Nhóm PH")} nhanTatCa={tr("Tất cả nhóm PH")} value={groupFilter} onChange={setGroupFilter} options={[...groups.map((g) => g.name), phConLai].map((v) => ({ value: v, label: v }))} />}
      <MultiSelectFilter label={tr("Phân loại")} value={locPhanLoai} onChange={setLocPhanLoai} options={PHAN_LOAI_DS.map((p) => ({ value: p, label: tr(p) }))} />
      <Btn variant="ghost" size="sm" disabled={!q.data || q.isFetching} onClick={() => exportRowsToExcel(dim === "khu_vuc" ? rows.map((r) => ({ ...r, nhom: shortKhuVuc(r.nhom) })) : rows, `ly_do_giai_trinh_${month}.xlsx`, "Data", { nhom: tr("Khu vực / Nhóm / Trạm"), ly_do: tr("Lý do cuối cùng"), phan_loai: tr("Phân loại"), so_ca: tr("Số ca") })}>{tr("⬇ Xuất Excel")}</Btn>
    </div>
    <p className="text-xs text-[var(--ink-400)] mb-3">{tr("Mỗi ca tính một lần theo giải trình cuối cùng trong tháng (bỏ qua dòng hệ thống tự ghi \"Case đã được kết thúc\"), gồm ca đang tồn và đã đóng; bỏ ca hủy/lưu trữ. Nhóm PH theo trạm và cài đặt cục bộ hiện tại. Không áp dụng ngày loại trừ của báo cáo tỷ lệ.")}</p>
    {q.isPending ? <p>{tr("Đang tải…")}</p> : q.isError ? <p role="alert">{tr("Không tải được báo cáo.")} <button onClick={() => void q.refetch()}>{tr("Thử lại")}</button></p> : <>
      {tongPL.all > 0 && <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] mb-4">
        <div className="rounded-2xl bg-[var(--surface-100)] p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-400)] mb-2">{tr("Chủ quan / Khách quan")}</div>
          <div className="grid grid-cols-2 gap-2">
            {plHien.map((p) => {
              const v = tongPL.tong.get(p) ?? 0;
              return <button key={p} type="button" title={tr("Bấm để lọc bảng + biểu đồ theo phân loại này")}
                onClick={() => setLocPhanLoai(locPhanLoai === p ? "" : p)}
                className={`text-left rounded-xl bg-white p-2.5 transition-shadow ${locPhanLoai === p ? "ring-2 ring-[var(--ocean-600)]" : "hover:shadow"}`}>
                <div className="flex items-center gap-1.5 text-xs text-[var(--ink-500)]"><span className="inline-block w-2 h-2 rounded-full" style={{ background: MAU_PL[p] }} />{tr(p)}</div>
                <div className="text-2xl font-bold tabular-nums tracking-tight" style={{ color: p === PL_CQ ? "var(--amber-600)" : undefined }}>{pctPL(v, tongPL.all)}%</div>
                <div className="text-xs text-[var(--ink-500)] tabular-nums">{tr("{0} ca", v.toLocaleString("vi-VN"))}</div>
              </button>;
            })}
          </div>
          <p className="text-xs text-[var(--ink-400)] mt-2">{tr("Phân loại theo Cài đặt › Lý do chậm. Bấm ô để lọc.")}</p>
        </div>
        <div className="min-w-0 rounded-lg border border-[var(--line)] p-3">
          <div className="text-sm font-semibold mb-0.5">{tr("Chủ quan / Khách quan theo khu vực")}</div>
          <div className="text-xs text-[var(--ink-400)] mb-2">{tr("Số = % số ca có giải trình của khu vực; rê chuột xem số ca")}</div>
          <ChartCanvas
            type="bar"
            height={Math.max(180, tongPL.nhoms.length * 26 + 50)}
            data={{
              labels: tongPL.nhoms.map((n) => (theoNhomPh ? n : shortKhuVuc(n))),
              datasets: plHien.map((p) => ({
                label: tr(p),
                data: tongPL.nhoms.map((n) => {
                  const m = tongPL.theoNhom.get(n);
                  const t = m ? [...m.values()].reduce((s, v) => s + v, 0) : 0;
                  return pctPL(m?.get(p) ?? 0, t);
                }),
                backgroundColor: MAU_PL[p],
                stack: "pl",
              })),
            }}
            options={{
              indexAxis: "y",
              layout: { padding: { right: 34 } }, // cho nhan so cuoi thanh 100% khong bi cat
              scales: {
                x: { stacked: true, beginAtZero: true, max: 100, grid: { color: "#EEF3F7" }, ticks: { font: { size: 10 }, callback: (v) => `${v}%` } },
                y: { stacked: true, grid: { display: false }, ticks: { font: { size: 10 } } },
              },
              plugins: {
                legend: { display: true, position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } },
                tooltip: {
                  callbacks: {
                    label: (it) => {
                      const n = tongPL.nhoms[it.dataIndex];
                      const v = tongPL.theoNhom.get(n)?.get(plHien[it.datasetIndex]) ?? 0;
                      return tr("{0}: {1}% · {2} ca", it.dataset.label ?? "", it.parsed.x, v);
                    },
                  },
                },
              },
            }}
          />
        </div>
      </div>}
      <LyDoGiaiTrinhCharts dong={dongChart} nhanNhom={theoNhomPh ? (x) => x : shortKhuVuc} /><div className="overflow-x-auto"><table className="dense w-full text-sm">
      <thead><tr className="text-left border-b"><th>{tr("Khu vực / Nhóm / Trạm")}</th><th>{tr("Lý do cuối cùng")}</th><th>{tr("Phân loại")}</th><th>{tr("Số ca")}</th><th>{tr("Tỷ lệ tổng")}</th></tr></thead>
      <tbody><tr className="font-bold border-b"><td>{tr("Tổng cộng")}</td><td></td><td></td><td>{total}</td><td>{total ? "100%" : "—"}</td></tr>
        {rows.map((r) => <tr key={JSON.stringify([r.nhom, r.ly_do])} className="border-b"><td className="py-2">{dim === "khu_vuc" ? shortKhuVuc(r.nhom) : r.nhom}</td><td>{gt(r.ly_do)}</td><td><span className="inline-flex items-center gap-1 text-xs"><span className="inline-block w-2 h-2 rounded-full" style={{ background: MAU_PL[r.phan_loai] }} />{tr(r.phan_loai)}</span></td><td>{r.so_ca}</td><td>{total ? Math.round(r.so_ca / total * 1000) / 10 : 0}%</td></tr>)}
        {!rows.length && <tr><td colSpan={5} className="py-8 text-center">{tr("Không có giải trình trong tháng đã chọn.")}</td></tr>}
      </tbody></table></div></>}
  </Card>;
}
