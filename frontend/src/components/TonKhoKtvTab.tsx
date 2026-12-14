import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { ThanhViec } from "./ThanhViec";
import { LocTren } from "./LocTren";
import { BangMay } from "./ui/BangMay";
import { Card } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { TonKhoSyncBar, fmtSl } from "./TonKhoLk";
import { useMoHoSoLinhKien, MaLinhKienLink } from "./HoSoLinhKienProvider";
import { tr } from "../i18n/tr";

// Tab "Tồn trên tay KTV" module Ca thiếu linh kiện (2026-12-14): KTV x mã hàng đang giữ (tồn cuối kỳ > 0), lấy từ ton_kho_lk
// (nguon 'ktv', kéo từ linh-kien-app - cùng file Excel Kế toán). Cột "Ca đang thiếu mã" = số ca thiếu linh kiện đang mở cần đúng mã
// đó (theo bộ lọc khu vực / Model / Đối tác trên thanh trên) -> thấy ngay KTV nào đang cầm hàng mà ca khác đang chờ để điều chuyển.

interface KtvRow {
  ma_kho: string;
  ten_kho: string | null;
  ma_ktv: string | null;
  ten_ktv: string | null;
  khu_vuc_ma: string | null;
  ma_hang: string;
  ten_hang: string | null;
  dvt: string | null;
  cuoi_ky: number;
}

type Dong = KtvRow & { so_ca_thieu: number; ktv: string };

export function TonKhoKtvTab({ soCaThieu, dangTaiCaThieu }: { soCaThieu: Map<string, number>; dangTaiCaThieu: boolean }) {
  const moHoSo = useMoHoSoLinhKien();
  const [chiMaThieu, setChiMaThieu] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["ton-kho-lk-ktv"],
    queryFn: () => api.get<{ rows: KtvRow[] }>("/ton-kho-lk/ktv"),
    staleTime: 5 * 60_000,
  });

  const rows = useMemo<Dong[]>(
    () =>
      (data?.rows ?? []).map((r) => ({
        ...r,
        so_ca_thieu: soCaThieu.get(r.ma_hang) ?? 0,
        ktv: r.ten_ktv ? `${r.ten_ktv}${r.ma_ktv ? ` (${r.ma_ktv})` : ""}` : (r.ma_ktv ?? r.ten_kho ?? r.ma_kho),
      })),
    [data, soCaThieu],
  );
  const hien = useMemo(() => (chiMaThieu ? rows.filter((r) => r.so_ca_thieu > 0) : rows), [rows, chiMaThieu]);
  const soKtv = useMemo(() => new Set(hien.map((r) => r.ma_ktv ?? r.ma_kho)).size, [hien]);
  const soMa = useMemo(() => new Set(hien.map((r) => r.ma_hang)).size, [hien]);
  const soMaThieuCoKtv = useMemo(() => new Set(rows.filter((r) => r.so_ca_thieu > 0).map((r) => r.ma_hang)).size, [rows]);

  return (
    <Card className="p-3 mt-3">
      {KHUNG_MOI && <ThanhViec buoc={tr("Tồn trên tay KTV")} moTa={tr("Tìm KTV đang giữ linh kiện mà ca khác đang thiếu để điều chuyển")} />}
      <div className="mb-3 flex items-start justify-between gap-2 flex-wrap">
        <div>
          <div className="font-display font-bold text-sm">{tr("Tồn trên tay KTV")}</div>
          <div className="text-xs text-[var(--ink-400)] mt-0.5">
            {tr("Mỗi dòng = 1 KTV đang giữ 1 mã linh kiện (tồn cuối kỳ > 0, file tồn kho Kế toán). \"Ca đang thiếu mã\" đếm theo bộ lọc khu vực / Model / Đối tác ở thanh trên. Bấm 1 dòng để mở Hồ sơ linh kiện.")}
          </div>
          <div className="mt-1.5"><TonKhoSyncBar /></div>
        </div>
        <LocTren className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
            <input type="checkbox" checked={chiMaThieu} onChange={(e) => setChiMaThieu(e.target.checked)} />
            {tr("Chỉ mã có ca đang thiếu")}
          </label>
        </LocTren>
      </div>
      <div className="flex gap-2 flex-wrap mb-3 text-xs">
        <Badge tone="ocean">{tr("{0} KTV", fmtSl(soKtv))}</Badge>
        <Badge tone="gray">{tr("{0} mã hàng", fmtSl(soMa))}</Badge>
        <Badge tone={soMaThieuCoKtv > 0 ? "teal" : "gray"}>
          {dangTaiCaThieu ? tr("Đang đếm ca thiếu…") : tr("{0} mã đang thiếu có KTV giữ", fmtSl(soMaThieuCoKtv))}
        </Badge>
      </div>
      <BangMay<Dong>
        rows={hien}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        rowKey={(r) => `${r.ma_kho}|${r.ma_hang}`}
        onRowClick={(r) => moHoSo?.(r.ma_hang, r.ten_hang)}
        chinh
        storageKey="missing-parts-ton-ktv"
        tieuDe={tr("Tồn trên tay KTV")}
        sapMacDinh={{ by: "so_ca_thieu", dir: "desc" }}
        emptyText={rows.length === 0 ? tr("Chưa có dữ liệu tồn KTV — bấm \"Đồng bộ tồn kho\".") : tr("Không có dòng phù hợp.")}
        cot={[
          {
            key: "ktv",
            header: "KTV",
            kieu: "list",
            render: (r) => (
              <span className="text-xs">
                <span className="font-semibold">{r.ten_ktv ?? r.ma_ktv ?? r.ten_kho ?? r.ma_kho}</span>
                {r.ma_ktv && r.ten_ktv && <span className="text-[var(--ink-400)]"> · {r.ma_ktv}</span>}
                {!r.ma_ktv && <span className="text-[var(--amber-600)]"> {tr("(chưa khớp KTV)")}</span>}
              </span>
            ),
          },
          { key: "khu_vuc_ma", header: tr("Khu vực"), kieu: "list", render: (r) => <span className="text-xs">{r.khu_vuc_ma || "—"}</span> },
          { key: "ma_kho", header: tr("Mã kho"), kieu: "text", render: (r) => <span className="font-mono text-xs">{r.ma_kho}</span> },
          {
            key: "ma_hang",
            header: tr("Mã LK"),
            kieu: "text",
            render: (r) => <MaLinhKienLink ma={r.ma_hang} ten={r.ten_hang} className="font-mono font-semibold text-[var(--ocean-600)]" />,
          },
          { key: "ten_hang", header: tr("Tên linh kiện"), kieu: "text", render: (r) => <span className="text-xs">{r.ten_hang ?? "—"}</span> },
          { key: "dvt", header: tr("ĐVT"), kieu: "list", render: (r) => <span className="text-xs">{r.dvt ?? "—"}</span> },
          { key: "cuoi_ky", header: tr("SL đang giữ"), kieu: "number", className: "text-right", render: (r) => <span className="font-semibold">{fmtSl(r.cuoi_ky)}</span> },
          {
            key: "so_ca_thieu",
            header: tr("Ca đang thiếu mã"),
            kieu: "number",
            className: "text-right",
            render: (r) =>
              dangTaiCaThieu ? (
                <span className="text-[var(--ink-400)]">…</span>
              ) : r.so_ca_thieu > 0 ? (
                <span className="font-bold text-[var(--coral-500)]">{fmtSl(r.so_ca_thieu)}</span>
              ) : (
                <span className="text-[var(--ink-300)]">0</span>
              ),
          },
        ]}
      />
    </Card>
  );
}
