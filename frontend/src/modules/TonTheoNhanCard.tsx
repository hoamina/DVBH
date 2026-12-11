import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "../components/ui/Card";
import { Btn } from "../components/ui/Btn";
import { BangMay } from "../components/ui/BangMay";
import { api, buildQuery } from "../api/client";
import { exportRowsToExcel } from "../lib/exportExcel";
import { shortKhuVuc, khuVucGop } from "../lib/khuVucShortLabel";
import { tr } from "../i18n/tr";

// "Tồn theo nhãn KRF / B2B (chốt 08:00)" (v1.783, chủ hệ thống 2026-12-11: "đồng nhất hiển thị trên app và api kéo ra phải giống nhau").
// Đọc GET /cases/ton-theo-nhan = bảng mt_ton_ngay ghi lúc chốt 08:00 (backend lib/chotTon.ts ghiTonTheoNhan) - CÙNG bảng mà khối "ton"
// của cổng App Mục tiêu đọc, nên số trên web = số API trả cho Giám đốc.

interface Dong {
  khu_vuc: string;
  nhan: string;
  dang_mo: number;
  ton_7_ngay: number;
  ton_cap_ceo: number;
}
interface TraVe {
  ngay: string | null;
  chot_luc: string | null;
  ngayCoDuLieu: string[];
  chiCoVn: boolean;
  rows: Dong[];
}

const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1).replace(".", ",")}%` : "—");
const fmtNgay = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;

export function TonTheoNhanCard({ khuVucFilter, choTai = false }: { khuVucFilter: string; choTai?: boolean }) {
  const [ngay, setNgay] = useState("");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["ton-theo-nhan", ngay, khuVucFilter],
    queryFn: () => api.get<TraVe>(`/cases/ton-theo-nhan${buildQuery({ ngay, khu_vuc: khuVucFilter })}`),
    enabled: !choTai,
  });
  // Gop ma khu vuc cu / moi (vd 2 ma B2B Mien Nam) nhu bang "Bao cao ton theo khu vuc" va cong App Muc tieu -> cung so dong.
  const rows = useMemo(() => {
    const m = new Map<string, Dong>();
    for (const r of data?.rows ?? []) {
      const kv = khuVucGop(r.khu_vuc);
      const k = `${kv}|${r.nhan}`;
      const o = m.get(k) ?? { khu_vuc: kv, nhan: r.nhan, dang_mo: 0, ton_7_ngay: 0, ton_cap_ceo: 0 };
      o.dang_mo += r.dang_mo;
      o.ton_7_ngay += r.ton_7_ngay;
      o.ton_cap_ceo += r.ton_cap_ceo;
      m.set(k, o);
    }
    return [...m.values()];
  }, [data]);
  const tong = (ds: Dong[], nhan: string): Dong =>
    ds.reduce((a, r) => ({ ...a, dang_mo: a.dang_mo + r.dang_mo, ton_7_ngay: a.ton_7_ngay + r.ton_7_ngay, ton_cap_ceo: a.ton_cap_ceo + r.ton_cap_ceo }), {
      khu_vuc: tr("Tổng"),
      nhan,
      dang_mo: 0,
      ton_7_ngay: 0,
      ton_cap_ceo: 0,
    });
  const tomTat = ["KRF", "B2B"].map((n) => tong(rows.filter((r) => r.nhan === n), n));
  const ngayDangXem = data?.ngay ?? null;

  return (
    <Card className="p-3 mt-3">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div className="font-display font-bold text-sm">{tr("Tồn theo nhãn KRF / B2B (chốt 08:00)")}</div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-[var(--ink-400)] flex items-center gap-1.5">
            {tr("Ngày chốt")}
            <input
              type="date"
              value={ngay || ngayDangXem || ""}
              max={data?.ngayCoDuLieu[0]}
              min={data?.ngayCoDuLieu[data.ngayCoDuLieu.length - 1]}
              onChange={(e) => setNgay(e.target.value)}
              className="focus-ring border border-[var(--line)] rounded-lg px-2 py-1 text-sm"
            />
          </label>
          <Btn
            variant="ghost"
            size="sm"
            disabled={rows.length === 0}
            onClick={() =>
              exportRowsToExcel(
                rows.map((r) => ({
                  ngay: ngayDangXem,
                  khu_vuc: r.khu_vuc,
                  nhan: r.nhan,
                  dang_mo: r.dang_mo,
                  ton_7_ngay: r.ton_7_ngay,
                  ty_le_7: pct(r.ton_7_ngay, r.dang_mo),
                  ton_cap_ceo: r.ton_cap_ceo,
                  ty_le_ceo: pct(r.ton_cap_ceo, r.dang_mo),
                })),
                `ton_theo_nhan_${ngayDangXem ?? ""}.xlsx`,
                "Data",
                {
                  ngay: "Ngày (chốt 08:00)",
                  khu_vuc: "Khu vực",
                  nhan: "Nhãn",
                  dang_mo: "Đang mở",
                  ton_7_ngay: "Tồn ≥7 ngày",
                  ty_le_7: "Tỷ lệ tồn ≥7 ngày",
                  ton_cap_ceo: "Tồn cấp CEO",
                  ty_le_ceo: "Tỷ lệ tồn cấp CEO",
                },
              )
            }
          >
            {tr("⬇ Xuất Excel")}
          </Btn>
        </div>
      </div>
      <div className="text-xs text-[var(--ink-400)] mb-2">
        {tr("Cùng số với cổng App Mục tiêu (khối \"ton\"). Tồn cấp CEO = gộp 5 chỉ tiêu Cảnh báo tồn Cấp 2, 1 ca đếm 1 lần — gồm cả ca đã đóng còn tranh chấp / luồng đổi trả nên có thể lớn hơn số đang mở.")}
        {ngayDangXem && data?.chot_luc && (
          <>
            {" "}
            {tr("Đang xem:")} <span className="font-semibold text-[var(--indigo-700)]">{fmtNgay(ngayDangXem)}</span> · {tr("chốt lúc")} {data.chot_luc.slice(11, 16)}
          </>
        )}
      </div>
      {data?.chiCoVn ? (
        <div className="text-sm text-[var(--ink-400)] py-4 text-center">{tr("Chỉ có số cho Việt Nam — chọn phạm vi VN để xem.")}</div>
      ) : (
        <>
          {rows.length > 0 && (
            <div className="flex gap-3 flex-wrap text-xs mb-2">
              {tomTat.map((t) => (
                <div key={t.nhan} className="rounded-xl bg-[var(--surface-2,#f5f5f7)] px-3 py-1.5">
                  <span className="font-semibold">{t.nhan}</span>: {tr("đang mở")} <b>{t.dang_mo}</b> · {tr("≥7 ngày")} <b>{t.ton_7_ngay}</b> ({pct(t.ton_7_ngay, t.dang_mo)}) · {tr("cấp CEO")}{" "}
                  <b>{t.ton_cap_ceo}</b> ({pct(t.ton_cap_ceo, t.dang_mo)})
                </div>
              ))}
            </div>
          )}
          <BangMay<Dong>
            rows={rows}
            rowKey={(r) => `${r.khu_vuc}|${r.nhan}`}
            storageKey="backlog-ton-theo-nhan"
            tieuDe={tr("Tồn theo nhãn KRF / B2B (chốt 08:00)")}
            soDongTrang={40}
            isLoading={isLoading}
            isError={isError}
            onRetry={() => void refetch()}
            sapMacDinh={{ by: "khu_vuc", dir: "asc" }}
            emptyText={tr("Chưa có số chốt cho ngày này (bắt đầu ghi từ chốt 08:00 ngày 12/12/2026).")}
            dongTong={(ds) => (ds.length ? tong(ds, "") : null)}
            cot={[
              { key: "khu_vuc", header: tr("Khu vực"), kieu: "list", lay: (r) => shortKhuVuc(r.khu_vuc), render: (r) => <span className="font-semibold">{shortKhuVuc(r.khu_vuc)}</span> },
              { key: "nhan", header: tr("Nhãn"), kieu: "list", render: (r) => r.nhan },
              { key: "dang_mo", header: tr("Đang mở"), kieu: "number", className: "text-right", render: (r) => <span className="font-mono">{r.dang_mo}</span> },
              { key: "ton_7_ngay", header: tr("Tồn ≥7 ngày"), kieu: "number", className: "text-right", render: (r) => <span className="font-mono">{r.ton_7_ngay}</span> },
              { key: "ty_le_7", header: tr("Tỷ lệ ≥7 ngày"), kieu: "number", className: "text-right", lay: (r) => (r.dang_mo ? r.ton_7_ngay / r.dang_mo : null), render: (r) => <span className="font-mono">{pct(r.ton_7_ngay, r.dang_mo)}</span> },
              { key: "ton_cap_ceo", header: tr("Tồn cấp CEO"), kieu: "number", className: "text-right", render: (r) => <span className="font-mono font-bold text-[var(--coral-500)]">{r.ton_cap_ceo}</span> },
              { key: "ty_le_ceo", header: tr("Tỷ lệ cấp CEO"), kieu: "number", className: "text-right", lay: (r) => (r.dang_mo ? r.ton_cap_ceo / r.dang_mo : null), render: (r) => <span className="font-mono">{pct(r.ton_cap_ceo, r.dang_mo)}</span> },
            ]}
          />
        </>
      )}
    </Card>
  );
}
