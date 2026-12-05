// Tab "Khiếu nại" o BC KPIs tháng (2026-12-05) - ty le khieu nai xong trong 48h (kem tu so / mau so) theo khu vuc x nhom ca,
// so lieu tu App Khieu nai (bang khieu_nai_ca, backend lib/khieuNaiCa.ts). Cach tinh GIONG HET man SLA cua App Khieu nai:
// tap thang = khac Huy va (ket thuc trong thang, hoac thang hien tai con mo); mau = ca "Da ket thuc"; tu = da ket thuc trong <= 2 ngay (gio lich).
// Nut "Kiem tra voi App Khieu nai" (thanh viec day) keo lai ca thang tu App Khieu nai.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, buildQuery, ApiError } from "../api/client";
import { Card } from "./ui/Card";
import { Btn } from "./ui/Btn";
import { BangMay } from "./ui/BangMay";
import { ThanhViec } from "./ThanhViec";
import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { khuVucGop, shortKhuVuc, soSanhNhom } from "../lib/khuVucShortLabel";
import { exportRowsToExcel } from "../lib/exportExcel";
import { NHAN_TRANG_THAI_KN, nhanDanhGiaKn, soNgayKhieuNai, type KhieuNaiBaoCaoRow } from "../lib/khieuNai";
import { tr } from "../i18n/tr";

interface Payload {
  rows: KhieuNaiBaoCaoRow[];
  dong_bo_gan_nhat: string | null;
}
interface DongNhom {
  khoa: string;
  khu_vuc: string;
  nhom_ca: string;
  tong: number;
  da_ket_thuc: number;
  xong_48h: number;
  dang_mo: number;
}

const KHONG_LIEN_KET = "(Chưa liên kết ca DVBH)";
const tyLe = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const pt = (v: number | null) => (v === null ? "—" : `${v}%`);
const ngayGio = (s: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)} ${s.slice(11, 16)}` : "—");
const laDaKetThuc = (r: KhieuNaiBaoCaoRow) => r.trang_thai === "Da ket thuc";
const xong48h = (r: KhieuNaiBaoCaoRow) => laDaKetThuc(r) && r.so_ngay !== null && r.so_ngay <= 2;

export function KhieuNaiBaoCao({ thang }: { thang: string }) {
  const qc = useQueryClient();
  const [dangKiemTra, setDangKiemTra] = useState(false);
  const [thongBao, setThongBao] = useState<{ loi: boolean; text: string } | null>(null);
  const q = useQuery({
    queryKey: ["khieu-nai-bao-cao", thang],
    queryFn: () => api.get<Payload>(`/khieu-nai/bao-cao${buildQuery({ thang })}`),
  });

  async function kiemTra() {
    if (dangKiemTra) return;
    setDangKiemTra(true);
    setThongBao(null);
    try {
      const kq = await api.post<{ so_dong: number }>(`/khieu-nai/kiem-tra${buildQuery({ thang })}`, {});
      setThongBao({ loi: false, text: tr("Đã kiểm tra với App Khiếu nại: {0} khiếu nại của tháng được cập nhật.", kq.so_dong) });
      await qc.invalidateQueries({ queryKey: ["khieu-nai-bao-cao", thang] });
    } catch (e) {
      setThongBao({ loi: true, text: `${tr("Không kiểm tra được với App Khiếu nại")}: ${e instanceof ApiError ? (e.detail ?? e.code ?? e.status) : String(e)}` });
    } finally {
      setDangKiemTra(false);
    }
  }

  const rows = q.data?.rows ?? [];
  const { dongNhom, tong } = useMemo(() => {
    const m = new Map<string, DongNhom>();
    for (const r of rows) {
      const kv = r.khu_vuc ? khuVucGop(r.khu_vuc) : KHONG_LIEN_KET;
      const nhom = r.nhom_ca ?? "—";
      const khoa = `${kv}\u001f${nhom}`;
      const d = m.get(khoa) ?? { khoa, khu_vuc: kv, nhom_ca: nhom, tong: 0, da_ket_thuc: 0, xong_48h: 0, dang_mo: 0 };
      d.tong++;
      if (laDaKetThuc(r)) d.da_ket_thuc++;
      if (xong48h(r)) d.xong_48h++;
      if (!r.ngay_ket_thuc) d.dang_mo++;
      m.set(khoa, d);
    }
    const ds = [...m.values()].sort((a, b) => soSanhNhom(a.khu_vuc, b.khu_vuc) || a.nhom_ca.localeCompare(b.nhom_ca));
    const t: DongNhom = { khoa: "tong", khu_vuc: tr("Tổng cộng"), nhom_ca: "", tong: 0, da_ket_thuc: 0, xong_48h: 0, dang_mo: 0 };
    for (const d of ds) {
      t.tong += d.tong;
      t.da_ket_thuc += d.da_ket_thuc;
      t.xong_48h += d.xong_48h;
      t.dang_mo += d.dang_mo;
    }
    return { dongNhom: ds, tong: t };
  }, [rows]);

  const nhanKv = (kv: string) => (kv === KHONG_LIEN_KET ? tr("(Chưa liên kết ca DVBH)") : shortKhuVuc(kv));

  async function xuatExcel() {
    await exportRowsToExcel(
      rows.map((r) => ({
        kn_id: r.kn_id,
        case_id: r.case_id ?? "",
        trang_thai: NHAN_TRANG_THAI_KN[r.trang_thai] ?? r.trang_thai,
        ngay_tiep_nhan: r.ngay_tiep_nhan ?? "",
        ngay_ket_thuc: r.ngay_ket_thuc ?? "",
        so_ngay: Math.round((soNgayKhieuNai(r) ?? 0) * 10) / 10,
        xong_48h: xong48h(r) ? "Có" : laDaKetThuc(r) ? "Không" : "",
        khu_vuc: r.khu_vuc ? shortKhuVuc(khuVucGop(r.khu_vuc)) : "",
        nhom_ca: r.nhom_ca ?? "",
        nhom_van_de: r.nhom_van_de ?? "",
        muc_do: r.muc_do ?? "",
        ket_luan: nhanDanhGiaKn(r.ket_luan) ?? "",
      })),
      `khieu_nai_48h_${thang}.xlsx`,
      "Data",
      {
        kn_id: "Mã khiếu nại",
        case_id: "ID CRM",
        trang_thai: "Trạng thái",
        ngay_tiep_nhan: "Tiếp nhận",
        ngay_ket_thuc: "Kết thúc",
        so_ngay: "Số ngày xử lý / tồn",
        xong_48h: "Xong trong 48h",
        khu_vuc: "Khu vực",
        nhom_ca: "Nhóm ca",
        nhom_van_de: "Nhóm vấn đề",
        muc_do: "Mức độ",
        ket_luan: "Kết luận",
      },
      { skipColumnPicker: true },
    );
  }

  const tyLeTong = tyLe(tong.xong_48h, tong.da_ket_thuc);

  return (
    <div className="space-y-4 pb-28">
      <Card className="p-5 flex flex-wrap items-center gap-6">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-400)]">{tr("Tỷ lệ khiếu nại xong trong 48h")}</div>
          <div className="text-[30px] font-bold tracking-[-0.025em] tabular-nums text-[var(--ink-900)]">{pt(tyLeTong)}</div>
          <div className="text-[12.5px] text-[var(--ink-500)] tabular-nums">
            {tr("{0} / {1} khiếu nại đã kết thúc", tong.xong_48h, tong.da_ket_thuc)}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-400)]">{tr("Đang xử lý")}</div>
          <div className="text-[30px] font-bold tracking-[-0.025em] tabular-nums text-[var(--amber-600)]">{tong.dang_mo}</div>
          <div className="text-[12.5px] text-[var(--ink-500)]">{tr("chưa kết thúc")}</div>
        </div>
        <div className="flex-1 min-w-[260px] text-[12.5px] text-[var(--ink-500)] leading-snug">
          {tr("Cách tính giống màn SLA của App Khiếu nại: mẫu số = khiếu nại đã kết thúc trong tháng (không tính huỷ); tử số = kết thúc trong vòng 2 ngày (48 giờ lịch) kể từ tiếp nhận. Khu vực / nhóm ca lấy theo ca DVBH có ID CRM liên kết.")}
          <div className="mt-1">
            {tr("Đồng bộ gần nhất")}: {ngayGio(q.data?.dong_bo_gan_nhat ?? null)}
          </div>
        </div>
        {!KHUNG_MOI && (
          <Btn className="rounded-full" onClick={kiemTra} loading={dangKiemTra}>
            {tr("↻ Kiểm tra với App Khiếu nại")}
          </Btn>
        )}
      </Card>

      {thongBao && (
        <div className={`rounded-xl text-sm font-medium px-4 py-3 ${thongBao.loi ? "bg-[var(--coral-100)] text-[var(--coral-600)]" : "bg-[var(--teal-100)] text-[var(--teal-600)]"}`}>{thongBao.text}</div>
      )}

      <Card className="p-4">
        <BangMay<DongNhom>
          rows={dongNhom}
          isLoading={q.isLoading}
          isError={q.isError}
          onRetry={() => void q.refetch()}
          rowKey={(d) => d.khoa}
          chinh
          storageKey="khieu-nai-48h-nhom"
          tieuDe={tr("Khiếu nại theo khu vực × nhóm ca")}
          emptyText={tr("Chưa có khiếu nại nào trong tháng.")}
          dongTong={dongNhom.length ? tong : null}
          congCuTren={
            <Btn variant="ghost" size="sm" disabled={!rows.length} onClick={xuatExcel}>
              {tr("⬇ Xuất Excel")}
            </Btn>
          }
          cot={[
            { key: "khu_vuc", header: tr("Khu vực"), kieu: "list", lay: (d) => (d === tong ? d.khu_vuc : nhanKv(d.khu_vuc)), render: (d) => <span className="font-semibold">{d === tong ? d.khu_vuc : nhanKv(d.khu_vuc)}</span> },
            { key: "nhom_ca", header: tr("Nhóm ca"), kieu: "list", lay: (d) => d.nhom_ca, render: (d) => d.nhom_ca },
            { key: "ty_le", header: tr("Tỷ lệ xong ≤ 48h"), kieu: "number", lay: (d) => tyLe(d.xong_48h, d.da_ket_thuc), render: (d) => <span className="font-mono font-semibold">{pt(tyLe(d.xong_48h, d.da_ket_thuc))}</span> },
            { key: "xong_48h", header: tr("Tử số: xong ≤ 48h"), kieu: "number", lay: (d) => d.xong_48h, render: (d) => <span className="font-mono">{d.xong_48h}</span> },
            { key: "da_ket_thuc", header: tr("Mẫu số: đã kết thúc"), kieu: "number", lay: (d) => d.da_ket_thuc, render: (d) => <span className="font-mono">{d.da_ket_thuc}</span> },
            { key: "dang_mo", header: tr("Đang xử lý"), kieu: "number", lay: (d) => d.dang_mo, render: (d) => <span className="font-mono">{d.dang_mo}</span> },
            { key: "tong", header: tr("Tổng khiếu nại"), kieu: "number", lay: (d) => d.tong, render: (d) => <span className="font-mono">{d.tong}</span> },
          ]}
        />
      </Card>

      <Card className="p-4">
        <BangMay<KhieuNaiBaoCaoRow>
          rows={rows}
          isLoading={q.isLoading}
          rowKey={(r) => r.kn_id}
          storageKey="khieu-nai-48h-ds"
          tieuDe={tr("Danh sách khiếu nại trong tháng")}
          emptyText={tr("Chưa có khiếu nại nào trong tháng.")}
          cot={[
            { key: "kn_id", header: tr("Mã khiếu nại"), kieu: "text", lay: (r) => r.kn_id, render: (r) => <span className="font-mono text-xs">{r.kn_id}</span> },
            { key: "case_id", header: "ID CRM", kieu: "text", lay: (r) => r.case_id ?? "", render: (r) => <span className="font-mono text-xs">{r.case_id ?? "—"}</span> },
            { key: "trang_thai", header: tr("Trạng thái"), kieu: "list", lay: (r) => NHAN_TRANG_THAI_KN[r.trang_thai] ?? r.trang_thai, render: (r) => NHAN_TRANG_THAI_KN[r.trang_thai] ?? r.trang_thai },
            { key: "ngay_tiep_nhan", header: tr("Tiếp nhận"), kieu: "date", lay: (r) => r.ngay_tiep_nhan ?? "", render: (r) => <span className="tabular-nums">{ngayGio(r.ngay_tiep_nhan)}</span> },
            { key: "ngay_ket_thuc", header: tr("Kết thúc"), kieu: "date", lay: (r) => r.ngay_ket_thuc ?? "", render: (r) => <span className="tabular-nums">{ngayGio(r.ngay_ket_thuc)}</span> },
            {
              key: "so_ngay",
              header: tr("Số ngày xử lý / tồn"),
              kieu: "number",
              lay: (r) => soNgayKhieuNai(r),
              render: (r) => {
                const n = soNgayKhieuNai(r);
                return <span className={`font-mono ${n !== null && n > 2 ? "text-[var(--coral-600)] font-semibold" : ""}`}>{n === null ? "—" : Math.round(n * 10) / 10}</span>;
              },
            },
            { key: "khu_vuc", header: tr("Khu vực"), kieu: "list", lay: (r) => (r.khu_vuc ? shortKhuVuc(khuVucGop(r.khu_vuc)) : ""), render: (r) => (r.khu_vuc ? shortKhuVuc(khuVucGop(r.khu_vuc)) : "—") },
            { key: "nhom_ca", header: tr("Nhóm ca"), kieu: "list", lay: (r) => r.nhom_ca ?? "", render: (r) => r.nhom_ca ?? "—" },
            { key: "nhom_van_de", header: tr("Nhóm vấn đề"), kieu: "list", lay: (r) => r.nhom_van_de ?? "", render: (r) => r.nhom_van_de ?? "—" },
            { key: "ket_luan", header: tr("Kết luận"), kieu: "text", lay: (r) => nhanDanhGiaKn(r.ket_luan) ?? "", render: (r) => <span className="text-xs">{nhanDanhGiaKn(r.ket_luan) ?? "—"}</span> },
          ]}
        />
      </Card>

      {KHUNG_MOI && (
        <ThanhViec
          buoc={tr("Khiếu nại")}
          moTa={tr("Số tự cập nhật khi App Khiếu nại ghi nhận / đóng khiếu nại — bấm Kiểm tra để kéo lại cả tháng")}
          chinh={{ label: dangKiemTra ? tr("⏳ Đang kiểm tra...") : tr("↻ Kiểm tra với App Khiếu nại"), onClick: () => void kiemTra(), tat: dangKiemTra }}
        />
      )}
    </div>
  );
}
