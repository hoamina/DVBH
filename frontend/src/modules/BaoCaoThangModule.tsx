// "Báo cáo tháng" (2026-12-02, chu he thong): menu rieng chi de TAI bao cao thang dang Excel.
//  1) Báo cáo tỷ lệ KTV hẹn lịch 120' (3 sheet: theo KTV · chi tiet ca bi tinh loi · huong dan) - GET /bao-cao-thang/hen-lich-120.
//  2) Chỉ số KPI tháng theo khu vực, doi chieu mau "Bộ KPI của TBP, TNGS và doanh thu" (KPI · tu/mau · giai thich) - GET /bao-cao-thang/kpi.
// So lieu server tinh bang dung ham cua man goc; dung file o lib/baoCaoThangExcel.ts. Quyen: module "bao-cao-thang".
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, buildQuery, ApiError } from "../api/client";
import { Card } from "../components/ui/Card";
import { Btn } from "../components/ui/Btn";
import { Select } from "../components/ui/Select";
import { taiFileHenLich120, taiFileKpi, type HenLichPayload, type KpiPayload } from "../lib/baoCaoThangExcel";
import { tr } from "../i18n/tr";

function thangTruoc(): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

interface MucBaoCao {
  key: "hen-lich-120" | "kpi";
  icon: string;
  ten: string;
  moTa: string;
  sheets: string[];
}

const MUC: MucBaoCao[] = [
  {
    key: "hen-lich-120",
    icon: "⏱",
    ten: tr("Báo cáo tỷ lệ KTV hẹn lịch với khách hàng trong 120'"),
    moTa: tr("Theo từng KTV: số ca tiếp nhận, % KTV chủ động 120', tỷ lệ % đã gọi hẹn 120', số ca bị tính lỗi — cùng số với Quản lý khảo sát."),
    sheets: [tr("Theo khu vực"), tr("Theo KTV"), tr("Số liệu"), tr("Chi tiết ca bị tính lỗi"), tr("Hướng dẫn")],
  },
  {
    key: "kpi",
    icon: "📊",
    ten: tr("Chỉ số KPI tháng theo khu vực"),
    moTa: tr("Các chỉ số trong bộ KPI TBP / TNGS lấy được từ app: SLA, 24h (KRF / B2B), RTAT, giải trình tồn, lỗi lặp, doanh thu LK + DV, hẹn lịch 120'."),
    sheets: [tr("KPI theo khu vực"), tr("Tử số - mẫu số"), tr("Giải thích cách tính")],
  },
];

export function BaoCaoThangModule() {
  const [thang, setThang] = useState(thangTruoc);
  const [dangTai, setDangTai] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  // "Số tính lúc" tung file theo thang (server tra tinh_luc - so co dinh trong ngay, v1.694).
  const [tinhLuc, setTinhLuc] = useState<Record<string, string>>({});
  const { data: monthData } = useQuery({ queryKey: ["dashboard-months"], queryFn: () => api.get<{ months: string[] }>("/dashboard/months") });
  const thangOptions = useMemo(() => {
    const ds = new Set<string>([thangTruoc(), ...(monthData?.months ?? []).filter((m) => /^\d{4}-\d{2}$/.test(m))]);
    return [...ds].sort().reverse().map((m) => ({ value: m, label: `${tr("Tháng")} ${m.slice(5, 7)}/${m.slice(0, 4)}` }));
  }, [monthData]);

  // tinhLai = nut "Tính lại": server bo so da luu trong ngay, tinh moi roi tai file.
  async function tai(key: MucBaoCao["key"], tinhLai = false) {
    setDangTai(tinhLai ? `${key}:tinh-lai` : key);
    setLoi(null);
    try {
      const q = buildQuery({ thang, tinh_lai: tinhLai ? "1" : undefined });
      let luc: string | undefined;
      if (key === "hen-lich-120") {
        const d = await api.get<HenLichPayload>(`/bao-cao-thang/hen-lich-120${q}`);
        luc = d.tinh_luc;
        await taiFileHenLich120(d);
      } else {
        const d = await api.get<KpiPayload>(`/bao-cao-thang/kpi${q}`);
        luc = d.tinh_luc;
        await taiFileKpi(d);
      }
      if (luc) setTinhLuc((x) => ({ ...x, [`${key}|${thang}`]: luc! }));
    } catch (e) {
      setLoi(e instanceof ApiError ? `${tr("Không tải được báo cáo")}: ${e.detail ?? e.code ?? e.status}` : tr("Không tải được báo cáo"));
    } finally {
      setDangTai(null);
    }
  }

  return (
    <div className="max-w-[1100px] mx-auto space-y-4">
      <Card className="p-5 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[240px]">
          <div className="text-[14px] text-[var(--ink-600)]">{tr("Chọn tháng rồi bấm tải. Số liệu tính 1 lần mỗi ngày (lần tải đầu tiên) và giữ cố định cả ngày; bấm Tính lại để lấy số mới nhất. Đúng phạm vi khu vực bạn được xem.")}</div>
        </div>
        <div className="w-56">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-400)] mb-1">{tr("Tháng báo cáo")}</div>
          <Select value={thang} onChange={setThang} options={thangOptions} />
        </div>
      </Card>

      {loi && <div className="rounded-xl bg-[var(--coral-100)] text-[var(--coral-600)] text-sm font-medium px-4 py-3">{loi}</div>}

      <div className="grid gap-4 md:grid-cols-2">
        {MUC.map((m) => (
          <Card key={m.key} className="p-5 flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 shrink-0 rounded-[11px] bg-[var(--ocean-100)] flex items-center justify-center text-lg">{m.icon}</div>
              <div>
                <div className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink-900)] leading-snug">{m.ten}</div>
                <div className="text-[13px] text-[var(--ink-500)] mt-1">{m.moTa}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {m.sheets.map((s, i) => (
                <span key={s} className="rounded-full bg-[var(--surface-100,#f5f5f7)] px-2.5 py-1 text-[12px] text-[var(--ink-600)]">
                  {i + 1}. {s}
                </span>
              ))}
            </div>
            <div className="mt-auto pt-1 flex flex-wrap items-center gap-2">
              <Btn className="rounded-full" onClick={() => tai(m.key)} loading={dangTai === m.key} disabled={!!dangTai && dangTai !== m.key}>
                ↓ {tr("Tải Excel")}
              </Btn>
              <Btn
                variant="ghost"
                className="rounded-full"
                onClick={() => tai(m.key, true)}
                loading={dangTai === `${m.key}:tinh-lai`}
                disabled={!!dangTai && dangTai !== `${m.key}:tinh-lai`}
                title={tr("Bỏ số đã tính trong ngày, tính lại từ dữ liệu mới nhất rồi tải file")}
              >
                ↻ {tr("Tính lại")}
              </Btn>
              {tinhLuc[`${m.key}|${thang}`] && (
                <span className="text-[12px] text-[var(--ink-500)] tabular-nums">
                  {tr("Số tính lúc")} {tinhLuc[`${m.key}|${thang}`].slice(11, 16)} {tinhLuc[`${m.key}|${thang}`].slice(8, 10)}/{tinhLuc[`${m.key}|${thang}`].slice(5, 7)}
                </span>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
