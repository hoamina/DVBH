import { useEffect, useRef } from "react";
import { Chart, type ChartData, type ChartOptions, type ChartType, type Plugin, registerables } from "chart.js";
import { KHUNG_MOI } from "../../lib/giaoDienKhung";
import { tr } from "../../i18n/tr";

// Đợt D chuẩn hoá giao diện (v1.726): khung Apple mới -> đổi bảng màu cũ (xanh ngọc, cam đất, đỏ gạch…) sang màu hệ thống iOS theo
// đúng nghĩa (xanh dương = chuỗi chính, xanh lá = xong, cam = đang xử lý, đỏ = lỗi, tím / chàm = loại đặc biệt, xám = khác) - đổi TẠI
// ĐÂY cho mọi biểu đồ, không sửa từng màn. Nhận "#rrggbb" và "rgba(r,g,b,a)" (giữ độ trong). Bản cũ giữ nguyên màu.
const MAU_IOS: Record<string, string> = {
  "21,156,147": "0,113,227", "14,124,107": "0,113,227", "20,184,166": "0,113,227", "13,148,136": "0,113,227", "21,128,61": "52,199,89",
  "47,143,91": "52,199,89", "22,163,74": "52,199,89", "34,197,94": "52,199,89",
  "201,122,43": "255,149,0", "217,138,31": "255,149,0", "184,134,11": "255,149,0", "245,158,11": "255,149,0", "217,119,6": "255,149,0",
  "216,76,76": "255,59,48", "232,96,76": "255,59,48", "220,38,38": "255,59,48", "239,68,68": "255,59,48",
  "15,61,92": "88,86,214", "30,58,95": "88,86,214", "99,102,241": "88,86,214", "79,70,229": "88,86,214",
  "107,114,128": "142,142,147", "148,163,184": "142,142,147", "156,163,175": "142,142,147", "203,213,225": "199,199,204",
  "14,165,233": "50,173,230", "59,130,246": "0,113,227", "37,99,235": "0,113,227", "139,92,246": "175,82,222", "168,85,247": "175,82,222",
};
function doiMau(c: unknown): unknown {
  if (typeof c !== "string") return c;
  const hex = c.trim().match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    const moi = MAU_IOS[`${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`];
    if (!moi) return c;
    const [r, g, b] = moi.split(",").map(Number);
    return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  const rgba = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(,\s*[\d.]+\s*)?\)$/i);
  if (rgba) {
    const moi = MAU_IOS[`${rgba[1]},${rgba[2]},${rgba[3]}`];
    return moi ? `rgba(${moi}${rgba[4] ?? ",1"})` : c;
  }
  return c;
}
function chuanMauData(data: ChartData): ChartData {
  if (!KHUNG_MOI) return data;
  return {
    ...data,
    datasets: (data.datasets ?? []).map((d) => {
      const x = d as unknown as Record<string, unknown>;
      const m = (v: unknown) => (Array.isArray(v) ? v.map(doiMau) : doiMau(v));
      return { ...d, backgroundColor: m(x.backgroundColor), borderColor: m(x.borderColor), pointBackgroundColor: m(x.pointBackgroundColor) } as typeof d;
    }),
  } as ChartData;
}
const FONT_HE = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif';
if (KHUNG_MOI) {
  Chart.defaults.font.family = FONT_HE;
  Chart.defaults.color = "#86868b";
}
/** Biểu đồ không có số nào (mọi giá trị trống / 0) -> khung mới hiện chữ "Chưa có dữ liệu" gọn thay trục trống. */
function rongData(data: ChartData): boolean {
  const ds = data.datasets ?? [];
  if (!ds.length) return true;
  return ds.every((d) => (d.data as unknown[]).every((v) => v === null || v === undefined || v === 0 || (typeof v === "object" && v !== null && !("y" in v))));
}

// So nguyen (SL/dem) dung dau "." ngan cach nghin (vd 10000 -> "10.000", khop quy uoc toLocaleString
// "vi-VN" dung o StatCard/bang chi tiet toan he thong) - so thap phan (thuong la %) GIU NGUYEN dang
// toFixed(1) khong doi (vd "83.1"), tranh doi dau thap phan sang "," gay khac voi cach hien % o cac
// noi khac trong app (pct() dung "." lam dau thap phan).
function formatLabelValue(value: number): string {
  if (!Number.isFinite(value)) return "";
  return Number.isInteger(value) ? value.toLocaleString("vi-VN") : value.toFixed(1);
}

// Ve gia tri ngay tren cot/diem/lat cua bieu do thay vi chi thay duoc qua tooltip khi hover chuot
// vao - bat mac dinh cho MOI bieu do (dung chung 1 ChartCanvas). Tat rieng cho 1 bieu do cu the
// bang options={{ plugins: { valueLabels: { display: false } } }}, hoac tat rieng TUNG dataset (vd
// tickbox "hien/an so" theo tung duong trong 1 chart nhieu series - them 2026-08-28 cho chart "Xu
// huong theo thang" cua Bao cao luy ke) bang options={{ plugins: { valueLabels: { hiddenLabels:
// ["Ten dataset can an"] } } }} - so sanh theo dataset.label, khong phai index (on dinh hon khi thu
// tu dataset thay doi).
const valueLabelsPlugin: Plugin = {
  id: "valueLabels",
  afterDatasetsDraw(chart) {
    const pluginOpts = (chart.options.plugins as Record<string, { display?: boolean; hiddenLabels?: string[] } | undefined> | undefined)?.valueLabels;
    if (pluginOpts?.display === false) return;
    const hiddenLabels = new Set(pluginOpts?.hiddenLabels ?? []);

    const { ctx } = chart;
    const isHorizontalBar = chart.options.indexAxis === "y";
    const chartType = (chart.config as unknown as { type: string }).type;
    const isPieLike = chartType === "doughnut" || chartType === "pie";

    chart.data.datasets.forEach((dataset, datasetIndex) => {
      // chart.isDatasetVisible() - KHONG dung meta.hidden truc tiep: field do chi phan anh trang
      // thai nguoi dung tu bam an qua legend (mac dinh null = "chua ai dong"), KHONG tinh den
      // dataset.hidden khai bao san trong config luc tao chart (bug thuc te: dataset dat hidden:true
      // tu dau van bi meta.hidden === null nen plugin van ve so len chart du duong/cot khong hien).
      const meta = chart.getDatasetMeta(datasetIndex);
      if (!chart.isDatasetVisible(datasetIndex)) return;
      if (dataset.label && hiddenLabels.has(dataset.label)) return;
      const values = dataset.data as (number | null)[];

      meta.data.forEach((element, index) => {
        const value = values[index];
        if (value === null || value === undefined || value === 0) return;
        const pos = (element as unknown as { tooltipPosition: () => { x: number; y: number } }).tooltipPosition();

        ctx.save();
        ctx.font = KHUNG_MOI ? `600 10.5px ${FONT_HE}` : "10px Inter, sans-serif";
        ctx.fillStyle = KHUNG_MOI ? "#6e6e73" : "#4c6478";
        if (isPieLike) {
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(formatLabelValue(value), pos.x, pos.y);
        } else if (isHorizontalBar) {
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(formatLabelValue(value), pos.x + 6, pos.y);
        } else {
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillText(formatLabelValue(value), pos.x, pos.y - 4);
        }
        ctx.restore();
      });
    });
  },
};

Chart.register(...registerables, valueLabelsPlugin);

export function ChartCanvas({
  type,
  data,
  options,
  height = 220,
}: {
  type: ChartType;
  data: ChartData;
  options?: ChartOptions;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    if (chartRef.current) chartRef.current.destroy();

    chartRef.current = new Chart(ctx, {
      type,
      data: chuanMauData(data),
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: (data.datasets ?? []).length > 1, labels: { boxWidth: 10, font: { size: 11 } } },
        },
        scales:
          type === "doughnut"
            ? {}
            : {
                y: { beginAtZero: true, grid: { color: KHUNG_MOI ? "#f0f0f3" : "#EEF3F7" }, border: KHUNG_MOI ? { display: false } : undefined, ticks: { font: { size: 10 } } },
                x: { grid: { display: false }, ticks: { font: { size: 10 } } },
              },
        ...options,
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
    // JSON.stringify (khong phai reference truc tiep) cho ca data LAN options - nhieu noi goi
    // truyen "options" dang object literal inline, tao reference moi moi lan render cha, neu dung
    // truc tiep se ve lai chart moi lan render thay vi chi khi noi dung thuc su doi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, JSON.stringify(data), JSON.stringify(options)]);

  const trong = KHUNG_MOI && rongData(data);
  return (
    <div style={{ height, position: "relative" }}>
      <canvas ref={canvasRef} style={trong ? { visibility: "hidden" } : undefined}></canvas>
      {trong && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "var(--ink-400)", fontSize: 13 }}>{tr("Chưa có dữ liệu")}</div>}
    </div>
  );
}
