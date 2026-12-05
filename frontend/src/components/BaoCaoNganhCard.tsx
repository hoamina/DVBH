// "Báo cáo đúng hạn theo ngành" (2026-11-20, chu he thong - bao cao dung han hang tuan) o Tong quat: theo Ngành, ky = Tuần / Tháng
// dang chon o dau man, bo loc Ngành + Hãng (chon nhieu). Chi so: tỷ lệ 24h đối tác KRF / Hãng khác, tỷ lệ SLA, RTAT, tồn bình quân.
// 1 request / ky (GET /dashboard/bao-cao-nganh, server gop san theo Ngành x Hãng x nhom KRF); loc + cong + chuyen SLA cu / moi tren may.
// Ky truoc 12/2026: nhom KRF = Đối tác KAROFI / KORIHOME / LIVOTEC / NSKX / PURASTAR / SIMPLE HOME (backend DOI_TAC_KRF_EXPR); con lai = Hãng khác.
// Tu ky 12/2026 (CHOT 2026-12-05): tach theo luat nhom ca chung KRF / B2B / ĐMX (/ Nước khác) - cot nhom_ca, xem lib/nhomCa.ts.
// Ton binh quan = tong so ca ton luc 08:00 cac ngay trong ky / so ngay co so chot (tuan = 7 ngay; thang hien tai = so ngay da chot).
import { useMemo } from "react";
import { LocTren } from "./LocTren";
import { BangMay } from "./ui/BangMay";
import { useQuery } from "@tanstack/react-query";
import { Card } from "./ui/Card";
import { Btn } from "./ui/Btn";
import { MultiSelectFilter } from "./MultiSelectFilter";
import { api, buildQuery } from "../api/client";
import { exportRowsToExcel } from "../lib/exportExcel";
import { useLocalStorageState } from "../hooks/useLocalStorageState";
import { soSanhNhom, khuVucGop, shortKhuVuc } from "../lib/khuVucShortLabel";
import type { SlaCheDo } from "./SlaCheDoToggle";
import { tr } from "../i18n/tr";
import { apLuatNhomCa, NHOM_CA_THU_TU } from "../lib/nhomCa";

interface Nhom {
  nganh: string;
  khu_vuc: string;
  hang: string;
  krf: number;
  nhom_ca?: string;
  ca_dong: number;
  d24_cu: number;
  m24_cu: number;
  d24_moi: number;
  m24_moi: number;
  sla_ok: number;
  sla_tinh: number;
  sla_ok_moi: number;
  sla_tinh_moi: number;
  tong_gio: number;
  co_gio: number;
  tong_gio_moi: number;
  co_gio_moi: number;
}
interface Payload {
  nhom: Nhom[];
  ton: { gia_tri: string; so_ca: number }[] | null;
  so_ngay_ton: number;
}
interface Dong {
  nganh: string;
  caDong: number;
  /** Tu so / mau so 24h theo nhom (ky cu: "KRF" / "Hãng khác"; tu 12/2026: KRF / B2B / ĐMX / Nước khác). */
  d24: Record<string, number>;
  m24: Record<string, number>;
  slaOk: number;
  slaTinh: number;
  tongGio: number;
  coGio: number;
  tonTong: number;
}

const DELIM = "|";
const TRONG = "(Trống)";
const tyLe = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const pt = (v: number | null) => (v === null ? "—" : `${v}%`);
const so1 = (v: number | null) => (v === null ? "—" : String(Math.round(v * 10) / 10));
const dongRong = (nganh: string): Dong => ({ nganh, caDong: 0, d24: {}, m24: {}, slaOk: 0, slaTinh: 0, tongGio: 0, coGio: 0, tonTong: 0 });
const HANG_KHAC = "Hãng khác";

export function BaoCaoNganhCard({ tuNgay, denNgay, kyLabel, sla }: { tuNgay: string; denNgay: string; kyLabel: string; sla: SlaCheDo }) {
  const [locNganh, setLocNganh] = useLocalStorageState("filters:bao-cao-nganh-nganh", "");
  const [locHang, setLocHang] = useLocalStorageState("filters:bao-cao-nganh-hang", "");
  const [locKv, setLocKv] = useLocalStorageState("filters:bao-cao-nganh-khu-vuc", "");
  const q = useQuery({
    queryKey: ["dashboard-bao-cao-nganh", tuNgay, denNgay],
    queryFn: () => api.get<Payload>(`/dashboard/bao-cao-nganh${buildQuery({ tu: tuNgay, den: denNgay })}`),
    placeholderData: (prev) => prev,
  });
  // Hãng: server tra nguyen goc ("Karofi" / "KAROFI") -> viet hoa o day cho khop so chot ton (backend giaTriNganhHang).
  // Khu vuc: gop ma la (B2B doi ma, CTV/TEST) ve khu vuc chuan - lib/khuVucShortLabel KHU_VUC_GOP.
  const data = useMemo(
    () => (q.data ? { ...q.data, nhom: q.data.nhom.map((n) => ({ ...n, hang: n.hang.trim().toUpperCase(), khu_vuc: khuVucGop(n.khu_vuc ?? "") })) } : undefined),
    [q.data],
  );
  const moi = sla === "moi";
  const luatMoi = apLuatNhomCa(tuNgay);
  const nhomCua = (n: Nhom) => (luatMoi ? n.nhom_ca || "KRF" : n.krf ? "KRF" : HANG_KHAC);

  const tonDong = useMemo(
    () =>
      (data?.ton ?? []).map((t) => {
        const [nganh, hang, kv] = t.gia_tri.split("\u001f");
        return { nganh: nganh ?? "", hang: hang ?? "", khu_vuc: khuVucGop(kv ?? ""), so_ca: Number(t.so_ca) || 0 };
      }),
    [data],
  );
  const nhanNganh = (v: string) => v || TRONG;
  const dsNganh = useMemo(() => [...new Set([...(data?.nhom ?? []).map((n) => n.nganh), ...tonDong.map((t) => t.nganh)])].sort(soSanhNhom), [data, tonDong]);
  const dsKv = useMemo(() => [...new Set([...(data?.nhom ?? []).map((n) => n.khu_vuc), ...tonDong.map((t) => t.khu_vuc)])].filter(Boolean).sort(soSanhNhom), [data, tonDong]);
  const dsHang = useMemo(() => [...new Set([...(data?.nhom ?? []).map((n) => n.hang), ...tonDong.map((t) => t.hang)])].sort(soSanhNhom), [data, tonDong]);

  const { dongs, tong } = useMemo(() => {
    const chonN = new Set(locNganh ? locNganh.split(DELIM) : []);
    const chonH = new Set(locHang ? locHang.split(DELIM) : []);
    const chonK = new Set(locKv ? locKv.split(DELIM) : []);
    const qua = (nganh: string, hang: string, kv: string) => (!chonN.size || chonN.has(nganh)) && (!chonH.size || chonH.has(hang)) && (!chonK.size || chonK.has(kv));
    const theo = new Map<string, Dong>();
    const lay = (nganh: string) => theo.get(nganh) ?? (theo.set(nganh, dongRong(nganh)), theo.get(nganh)!);
    for (const n of data?.nhom ?? []) {
      if (!qua(n.nganh, n.hang, n.khu_vuc)) continue;
      const d = lay(n.nganh);
      d.caDong += Number(n.ca_dong) || 0;
      const d24 = Number(moi ? n.d24_moi : n.d24_cu) || 0;
      const m24 = Number(moi ? n.m24_moi : n.m24_cu) || 0;
      const g = nhomCua(n);
      d.d24[g] = (d.d24[g] ?? 0) + d24;
      d.m24[g] = (d.m24[g] ?? 0) + m24;
      d.slaOk += Number(moi ? n.sla_ok_moi : n.sla_ok) || 0;
      d.slaTinh += Number(moi ? n.sla_tinh_moi : n.sla_tinh) || 0;
      d.tongGio += Number(moi ? n.tong_gio_moi : n.tong_gio) || 0;
      d.coGio += Number(moi ? n.co_gio_moi : n.co_gio) || 0;
    }
    for (const t of tonDong) if (qua(t.nganh, t.hang, t.khu_vuc)) lay(t.nganh).tonTong += t.so_ca;
    const ds = [...theo.values()].sort((a, b) => soSanhNhom(a.nganh, b.nganh));
    const t = dongRong(tr("Tổng cộng"));
    for (const d of ds) {
      for (const k of ["caDong", "slaOk", "slaTinh", "tongGio", "coGio", "tonTong"] as const) t[k] += d[k];
      for (const [g, v] of Object.entries(d.d24)) t.d24[g] = (t.d24[g] ?? 0) + v;
      for (const [g, v] of Object.entries(d.m24)) t.m24[g] = (t.m24[g] ?? 0) + v;
    }
    return { dongs: ds, tong: t };
  }, [data, tonDong, locNganh, locHang, locKv, moi, luatMoi]);

  // Cot 24h theo nhom: ky cu 2 cot co dinh; tu 12/2026 KRF / B2B / ĐMX luon hien, "Nước khác" chi khi co ca.
  const dsNhom: string[] = luatMoi ? NHOM_CA_THU_TU.filter((g) => g !== "Nước khác" || (tong.m24[g] ?? 0) > 0) : ["KRF", HANG_KHAC];
  const nhanNhom = (g: string) => (g === "KRF" ? (luatMoi ? tr("Tỷ lệ 24h KRF") : tr("Tỷ lệ 24h đối tác KRF")) : tr("Tỷ lệ 24h {0}", g));

  const coTon = data?.ton != null;
  const soNgay = data?.so_ngay_ton ?? 0;
  const tonBq = (d: Dong) => (coTon && soNgay ? d.tonTong / soNgay : null);
  const cot = (d: Dong) => ({
    ca: d.caDong,
    nhom: (g: string) => tyLe(d.d24[g] ?? 0, d.m24[g] ?? 0),
    sla: tyLe(d.slaOk, d.slaTinh),
    rtat: d.coGio ? d.tongGio / d.coGio : null,
    ton: tonBq(d),
  });

  async function xuat() {
    await exportRowsToExcel(
      [tong, ...dongs].map((d, i) => {
        const v = cot(d);
        return {
          nganh: i === 0 ? "Tổng cộng" : nhanNganh(d.nganh),
          ca: v.ca,
          ...Object.fromEntries(dsNhom.map((g) => [`n24_${g}`, pt(v.nhom(g))])),
          sla: pt(v.sla),
          rtat: so1(v.rtat),
          ton: so1(v.ton),
        };
      }),
      `bao_cao_dung_han_nganh_${tuNgay}${moi ? "_sla_moi" : ""}.xlsx`,
      "Data",
      {
        nganh: "Ngành",
        ca: "Số ca đóng (tính KPI)",
        ...Object.fromEntries(dsNhom.map((g) => [`n24_${g}`, nhanNhom(g)])),
        sla: moi ? "Tỷ lệ SLA mới (không loại trừ)" : "Tỷ lệ SLA",
        rtat: "RTAT (giờ)",
        ton: "Tồn bình quân / ngày",
      },
      { skipColumnPicker: true },
    );
  }

  return (
    <Card className="p-4 mt-4">
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <div className="font-display font-bold text-sm">
          {tr("Báo cáo đúng hạn theo ngành")} <span className="font-normal text-xs text-[var(--ink-400)]">— {kyLabel}</span>
        </div>
        <LocTren className="flex items-center gap-2 flex-wrap">
          <MultiSelectFilter label={tr("Khu vực")} value={locKv} onChange={setLocKv} options={dsKv.map((v) => ({ value: v, label: shortKhuVuc(v) }))} />
          <MultiSelectFilter label={tr("Ngành")} value={locNganh} onChange={setLocNganh} options={dsNganh.map((v) => ({ value: v, label: nhanNganh(v) }))} />
          <MultiSelectFilter label={tr("Hãng")} value={locHang} onChange={setLocHang} options={dsHang.map((v) => ({ value: v, label: v || TRONG }))} />
          <Btn variant="ghost" size="sm" disabled={q.isFetching} onClick={xuat}>
            {tr("⬇ Xuất Excel")}
          </Btn>
        </LocTren>
      </div>
      <p className="text-xs text-[var(--ink-400)] mb-2">
        {tr("Ca đóng trong kỳ (theo ngày hoàn thành), tính KPI.")}{" "}
        {luatMoi
          ? tr("Nhóm ca (từ 12/2026): B2B = ca VN có mã ca chứa chữ T hoặc đối tác chứa B2B; ĐMX = Nhóm KH / Nhóm yêu cầu ĐMX hoặc tên KH / mô tả lỗi / loại yêu cầu chứa ĐMX; KRF = ca VN còn lại.")
          : tr("24h KRF = đối tác Karofi, Korihome, Livotec, NSKX, Purastar, Simple Home; còn lại là Hãng khác.")}{" "}
        {tr("RTAT = giờ xử lý trung bình. Tồn bình quân = số ca tồn lúc 08:00 trung bình mỗi ngày.")}{" "}
        {moi ? tr("Đang xem SLA mới (không loại trừ).") : tr("Đang xem SLA cũ (có loại trừ).")}{" "}
        {coTon ? tr("Tồn tính trên {0} ngày có số chốt.", soNgay) : null}
      </p>
      {q.isError ? (
        <div className="text-sm text-[var(--coral-600)]">{tr("Không tải được dữ liệu")}</div>
      ) : (
        // Đợt C (v1.720): bảng dùng chung (lọc / sắp xếp trên tiêu đề cột) + dòng tổng như cũ
        <BangMay<Dong>
          rows={dongs}
          isLoading={q.isLoading}
          rowKey={(d) => d.nganh}
          chinh
          storageKey="bao-cao-nganh"
          tieuDe={tr("Ngành")}
          emptyText={tr("Không có dữ liệu.")}
          dongTong={dongs.length ? tong : null}
          cot={[
            { key: "nganh", header: tr("Ngành"), kieu: "list", lay: (d) => nhanNganh(d.nganh), render: (d) => (d === tong ? d.nganh : <span className="font-semibold">{nhanNganh(d.nganh)}</span>) },
            { key: "ca", header: tr("Số ca đóng (tính KPI)"), kieu: "number", lay: (d) => cot(d).ca, render: (d) => <span className="font-mono">{cot(d).ca}</span> },
            ...dsNhom.map((g) => ({
              key: `n24_${g}`,
              header: nhanNhom(g),
              kieu: "number" as const,
              lay: (d: Dong) => cot(d).nhom(g),
              render: (d: Dong) => <span className="font-mono" title={tr("{0} / {1} ca", d.d24[g] ?? 0, d.m24[g] ?? 0)}>{pt(cot(d).nhom(g))}</span>,
            })),
            { key: "sla", header: moi ? tr("Tỷ lệ SLA mới") : tr("Tỷ lệ SLA"), kieu: "number", lay: (d) => cot(d).sla, render: (d) => <span className="font-mono" title={tr("{0} / {1} ca", d.slaOk, d.slaTinh)}>{pt(cot(d).sla)}</span> },
            { key: "rtat", header: tr("RTAT (giờ)"), kieu: "number", lay: (d) => cot(d).rtat, render: (d) => <span className="font-mono">{so1(cot(d).rtat)}</span> },
            { key: "ton", header: tr("Tồn bình quân / ngày"), kieu: "number", lay: (d) => cot(d).ton, render: (d) => <span className="font-mono">{so1(cot(d).ton)}</span> },
          ]}
        />
      )}
    </Card>
  );
}
