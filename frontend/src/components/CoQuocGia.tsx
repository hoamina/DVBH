import { quyenQuocGiaHienTai, useQuocGiaDangXem } from "../lib/phamVi";
import { useQuocGia } from "../lib/quocGia";
import { tr } from "../i18n/tr";

// v1.785 (chu he thong 2026-12-11): "Khi đang filter quốc gia nào, cần hiện rõ trên web là đang xem theo quốc gia nào. hiện tại rất khó
// phân biệt." -> co (SVG tu ve: Windows khong co font emoji co quoc gia) + ten nuoc + mau rieng moi nuoc, dung o nut chon quoc gia
// (QuocGiaToggle) va chip luon hien canh tieu de thanh tren (ChipQuocGiaDangXem).

/** Mau nhan dien moi nuoc (lay tu co). Nuoc chua khai bao -> xanh he thong. */
export function mauQuocGia(ma: string | null | undefined): string {
  switch (ma) {
    case "VN":
      return "#da251d";
    case "PH":
      return "#0038a8";
    case "ID":
      return "#b3121f";
    default:
      return "#0071e3";
  }
}

/** Co quoc gia nho (ti le 3:2). */
export function CoQuocGia({ ma, cao = 12 }: { ma: string; cao?: number }) {
  const w = Math.round((cao * 3) / 2);
  const chung = { width: w, height: cao, viewBox: "0 0 30 20", className: "shrink-0 rounded-[2px] shadow-[0_0_0_0.5px_rgba(0,0,0,0.25)]", "aria-hidden": true } as const;
  if (ma === "VN")
    return (
      <svg {...chung}>
        <rect width="30" height="20" fill="#da251d" />
        <polygon fill="#ffcd00" points="15.00,4.00 16.41,8.06 20.71,8.15 17.28,10.74 18.53,14.85 15.00,12.40 11.47,14.85 12.72,10.74 9.29,8.15 13.59,8.06" />
      </svg>
    );
  if (ma === "PH")
    return (
      <svg {...chung}>
        <rect width="30" height="10" fill="#0038a8" />
        <rect y="10" width="30" height="10" fill="#ce1126" />
        <polygon fill="#fff" points="0,0 17.3,10 0,20" />
        <circle cx="6" cy="10" r="2.6" fill="#fcd116" />
      </svg>
    );
  if (ma === "ID")
    return (
      <svg {...chung}>
        <rect width="30" height="10" fill="#ce1126" />
        <rect y="10" width="30" height="10" fill="#fff" />
      </svg>
    );
  return (
    <span
      className="shrink-0 inline-flex items-center justify-center rounded-[2px] text-[8px] font-bold text-white"
      style={{ width: w, height: cao, background: mauQuocGia(ma) }}
      aria-hidden
    >
      {ma}
    </span>
  );
}

/** Chip "đang xem quốc gia nào" - luon hien (ke ca nguoi chi duoc 1 nuoc, dien thoai) canh tieu de thanh tren. Bam -> onClick (mo bo loc chung). */
export function ChipQuocGiaDangXem({ onClick, className = "" }: { onClick?: () => void; className?: string }) {
  const qg = useQuocGiaDangXem();
  const { data } = useQuocGia();
  const quyen = quyenQuocGiaHienTai();
  if (!qg || quyen === undefined) return null;
  const ten = data?.quoc_gia.find((q) => q.ma === qg)?.ten ?? qg;
  const mau = mauQuocGia(qg);
  const nhieuNuoc = quyen === null ? (data?.quoc_gia.filter((q) => q.kich_hoat).length ?? 0) > 1 : quyen.length > 1;
  return (
    <button
      type="button"
      onClick={onClick}
      title={nhieuNuoc ? tr("Đang xem dữ liệu {0} — bấm để đổi quốc gia", ten) : tr("Đang xem dữ liệu {0}", ten)}
      className={`focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${className}`}
      style={{ color: mau, background: `${mau}14`, boxShadow: `inset 0 0 0 1px ${mau}40` }}
    >
      <CoQuocGia ma={qg} />
      <span className="qg-ten">{ten}</span>
      <span className="qg-ma hidden">{qg}</span>
      {nhieuNuoc && <span className="opacity-60">▾</span>}
    </button>
  );
}
