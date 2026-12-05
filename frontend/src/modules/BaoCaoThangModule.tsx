// "Báo cáo tháng" (2026-12-02, chu he thong): menu rieng chi de TAI bao cao thang dang Excel.
//  1) Báo cáo tỷ lệ KTV hẹn lịch 120' (3 sheet: theo KTV · chi tiet ca bi tinh loi · huong dan) - GET /bao-cao-thang/hen-lich-120.
//  2) Chỉ số KPI tháng theo khu vực, doi chieu mau "Bộ KPI của TBP, TNGS và doanh thu" (KPI · tu/mau · giai thich) - GET /bao-cao-thang/kpi.
// So lieu server tinh bang dung ham cua man goc; dung file o lib/baoCaoThangExcel.ts. Quyen: module "bao-cao-thang".
import { useMemo, useState } from "react";
import { LocTren } from "../components/LocTren";
import { useQuery } from "@tanstack/react-query";
import { api, buildQuery, ApiError } from "../api/client";
import { Card } from "../components/ui/Card";
import { Btn } from "../components/ui/Btn";
import { Select } from "../components/ui/Select";
import { taiFileHenLich120, taiFileKpi, taiFileChatLuongTg, type HenLichPayload, type KpiPayload, type ChatLuongTgPayload } from "../lib/baoCaoThangExcel";
import { tr } from "../i18n/tr";
import { Tabs } from "../components/ui/Tabs";
import { KhieuNaiBaoCao } from "../components/KhieuNaiBaoCao";
import { useLocalStorageState } from "../hooks/useLocalStorageState";

function thangTruoc(): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

interface MucBaoCao {
  key: "hen-lich-120" | "kpi" | "chat-luong-tg";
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
  {
    key: "chat-luong-tg",
    icon: "🧾",
    ten: tr("BC chất lượng kênh trả góp"),
    moTa: tr("Ca NSKX + Minh Thành hoàn thành trong tháng: thông tin ca, lõi đã thay, tình trạng đặt lõi, phân loại 1 năm, tuần, lỗi sản xuất / lắp đặt / khách quan, nguồn chịu phí."),
    sheets: ["DATA", tr("Tổng hợp"), tr("Hướng dẫn")],
  },
];

interface TrangThaiFile {
  tinh_luc: string;
  tinh_boi: string | null;
  la_hom_nay: boolean;
  /** v1.697: thang da qua - so giu co dinh. */
  thang_cu?: boolean;
  /** Bam Tai Excel se dung lai ban nay (hom nay, hoac thang da qua). */
  dung_lai?: boolean;
}
const gioNgay = (luc: string) => `${luc.slice(11, 16)} ${luc.slice(8, 10)}/${luc.slice(5, 7)}/${luc.slice(0, 4)}`;

export function BaoCaoThangModule() {
  const [thang, setThang] = useState(thangTruoc);
  const [dangTai, setDangTai] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  // The dang hoi xac nhan "Tính lại" (khi so hom nay da co) - v1.695.
  const [hoiTinhLai, setHoiTinhLai] = useState<MucBaoCao["key"] | null>(null);
  // 2026-12-05: tab "Khiếu nại" (ty le khieu nai xong trong 48h tu App Khieu nai) canh tab tai file Excel.
  const [tab, setTab] = useLocalStorageState<"tai-file" | "khieu-nai">("bao-cao-thang:tab", "tai-file");
  const { data: monthData } = useQuery({ queryKey: ["dashboard-months"], queryFn: () => api.get<{ months: string[] }>("/dashboard/months") });
  const thangOptions = useMemo(() => {
    const ds = new Set<string>([thangTruoc(), ...(monthData?.months ?? []).filter((m) => /^\d{4}-\d{2}$/.test(m))]);
    return [...ds].sort().reverse().map((m) => ({ value: m, label: `${tr("Tháng")} ${m.slice(5, 7)}/${m.slice(0, 4)}` }));
  }, [monthData]);
  // Lan tinh gan nhat cua 2 file (thang + pham vi dang xem) - v1.695 "thêm thời gian tạo báo cáo gần nhất để người dùng hạn chế bấm lại".
  const { data: trangThai, refetch: taiLaiTrangThai } = useQuery({
    queryKey: ["bao-cao-thang-trang-thai", thang],
    queryFn: () => api.get<Record<MucBaoCao["key"], TrangThaiFile | null>>(`/bao-cao-thang/trang-thai${buildQuery({ thang })}`),
  });

  // tinhLai = nut "Tính lại": server bo so da luu trong ngay, tinh moi roi tai file.
  async function tai(key: MucBaoCao["key"], tinhLai = false) {
    setHoiTinhLai(null);
    setDangTai(tinhLai ? `${key}:tinh-lai` : key);
    setLoi(null);
    try {
      const q = buildQuery({ thang, tinh_lai: tinhLai ? "1" : undefined });
      if (key === "hen-lich-120") await taiFileHenLich120(await api.get<HenLichPayload>(`/bao-cao-thang/hen-lich-120${q}`));
      else if (key === "kpi") await taiFileKpi(await api.get<KpiPayload>(`/bao-cao-thang/kpi${q}`));
      else await taiFileChatLuongTg(await api.get<ChatLuongTgPayload>(`/bao-cao-thang/chat-luong-tg${q}`));
    } catch (e) {
      setLoi(e instanceof ApiError ? `${tr("Không tải được báo cáo")}: ${e.detail ?? e.code ?? e.status}` : tr("Không tải được báo cáo"));
    } finally {
      setDangTai(null);
      void taiLaiTrangThai();
    }
  }

  return (
    <div className="max-w-[1500px] mx-auto space-y-4">
      <Tabs
        lenTren
        tabs={[
          { key: "tai-file", label: tr("Tải báo cáo Excel") },
          { key: "khieu-nai", label: tr("Khiếu nại") },
        ]}
        active={tab}
        onChange={(k) => setTab(k === "khieu-nai" ? "khieu-nai" : "tai-file")}
      />
      <Card className="p-5 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[240px]">
          <div className="text-[14px] text-[var(--ink-600)]">{tab === "khieu-nai" ? tr("Chọn tháng để xem tỷ lệ khiếu nại xong trong 48h — số lấy từ App Khiếu nại.") : tr("Chọn tháng rồi bấm tải. Tháng hiện tại: số tính 1 lần mỗi ngày (lần tải đầu tiên), giữ cố định cả ngày. Tháng đã qua: số giữ cố định, chỉ tính lại khi có người bấm Tính lại. Đúng phạm vi khu vực bạn được xem.")}</div>
        </div>
        <LocTren className="w-56">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-400)] mb-1">{tr("Tháng báo cáo")}</div>
          <Select
            value={thang}
            onChange={(v) => {
              setThang(v);
              setHoiTinhLai(null);
            }}
            options={thangOptions}
          />
        </LocTren>
      </Card>

      {tab === "khieu-nai" && <KhieuNaiBaoCao thang={thang} />}

      {tab === "tai-file" && loi && <div className="rounded-xl bg-[var(--coral-100)] text-[var(--coral-600)] text-sm font-medium px-4 py-3">{loi}</div>}

      {tab === "tai-file" && (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {MUC.map((m) => {
          const st = trangThai?.[m.key] ?? null;
          const dungLai = !!(st?.dung_lai ?? st?.la_hom_nay);
          return (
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
              {/* Lan tao bao cao gan nhat - hom nay: xanh la (tai se dung lai so nay); ngay truoc / chua co: xam (lan tai se tinh moi). */}
              <div
                className={`rounded-xl px-3 py-2 text-[12.5px] leading-snug ${dungLai ? "bg-[var(--teal-100,#e2f6e7)] text-[var(--teal-600,#1d8a3c)]" : "bg-[var(--surface-100,#f5f5f7)] text-[var(--ink-600)]"}`}
              >
                {st ? (
                  <>
                    <div className="font-semibold tabular-nums">
                      {dungLai ? "✓ " : ""}
                      {tr("Báo cáo gần nhất")}: {gioNgay(st.tinh_luc)}
                      {st.tinh_boi ? ` · ${tr("người tạo")} ${st.tinh_boi}` : ""}
                    </div>
                    <div className="opacity-90">
                      {st.thang_cu
                        ? tr("Tháng đã qua — số giữ cố định, bấm Tải Excel dùng lại số này; chỉ tính lại khi bấm Tính lại.")
                        : st.la_hom_nay
                          ? tr("Đã có số hôm nay — bấm Tải Excel dùng lại số này, không cần Tính lại.")
                          : tr("Số của ngày trước — lần tải hôm nay sẽ tự tính mới.")}
                    </div>
                  </>
                ) : (
                  <div>{tr("Chưa có báo cáo tháng này — lần tải đầu sẽ tính mới (mất vài giây).")}</div>
                )}
              </div>
              {hoiTinhLai === m.key && st && dungLai && (
                <div className="rounded-xl bg-[var(--amber-100,#fff1dc)] text-[var(--amber-700,#9c4f00)] px-3 py-2.5 text-[12.5px] leading-snug">
                  <div className="font-semibold">
                    {tr("Số đang dùng được tính lúc")} {gioNgay(st.tinh_luc)}
                    {st.tinh_boi ? ` (${st.tinh_boi})` : ""}.
                  </div>
                  <div className="mt-0.5">
                    {tr("Chỉ tính lại khi vừa có dữ liệu mới cần đưa vào (vd QC vừa chốt lỗi, vừa import ca). Tính lại sẽ thay số cho mọi người tải sau đó.")}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <Btn size="sm" className="rounded-full" onClick={() => tai(m.key, true)}>
                      {tr("Vẫn tính lại")}
                    </Btn>
                    <Btn size="sm" variant="ghost" className="rounded-full" onClick={() => setHoiTinhLai(null)}>
                      {tr("Huỷ")}
                    </Btn>
                  </div>
                </div>
              )}
              <div className="mt-auto pt-1 flex flex-wrap items-center gap-2">
                <Btn className="rounded-full" onClick={() => tai(m.key)} loading={dangTai === m.key} disabled={!!dangTai && dangTai !== m.key}>
                  ↓ {tr("Tải Excel")}
                </Btn>
                <Btn
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => (dungLai ? setHoiTinhLai(m.key) : tai(m.key, true))}
                  loading={dangTai === `${m.key}:tinh-lai`}
                  disabled={!!dangTai && dangTai !== `${m.key}:tinh-lai`}
                  title={tr("Bỏ số đã tính trong ngày, tính lại từ dữ liệu mới nhất rồi tải file")}
                >
                  ↻ {tr("Tính lại")}
                </Btn>
              </div>
            </Card>
          );
        })}
      </div>
      )}
    </div>
  );
}
