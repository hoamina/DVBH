// 6 cot "Gui bao hanh theo ca" DUNG CHUNG (tach tu BacklogModule 2026-12-08 de QL NSKX dung lai): Han BH, So LK Odoo bao gui BH,
// So LK thuc te da gui BH (app Gui bao hanh / suachua), Trang thai doi tra BH, Dien giai, Toc do ton doi tra. Server tra so THO
// (backend lib/guiBhCa.ts layGuiBhTheoCa) + loc / sap xep server theo cung khoa (COT_LOC / COT_NSKX); nhan + so ngay tinh tai may.
import type { Column } from "./ui/PaginatedTable";
import { tr } from "../i18n/tr";
import { fmtDateTime } from "../types";
import { GIA_TRI_TRONG } from "./ui/LocCotPopover";
import { dienGiaiGuiBh, hanBhCa, nhanGiaiDoanBh, nhanHanBh, tonDoiTraNgay, type DongGuiBh, type DongHanBh } from "../lib/guiBhCa";

export interface DongCotGuiBh extends DongGuiBh, DongHanBh {
  so_lk_odoo_bh?: number | null;
  gui_bh_so_lk?: number | null;
  gui_bh_trang_thai?: string | null;
  gui_bh_cap_nhat?: string | null;
}

const ngayVn = (s: string | null | undefined) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "");

export function cotGuiBh<T extends DongCotGuiBh>(): Column<T>[] {
  return [
    {
      key: "han_bh",
      header: tr("Hạn bảo hành"),
      sortKey: "han_bh",
      filter: "list",
      filterValueLabel: (v) => (v === GIA_TRI_TRONG ? tr("(Trống)") : nhanHanBh(v)),
      render: (c) => {
        const { ma, han } = hanBhCa(c);
        const mau = ma === "het" ? "text-[var(--coral-500)] font-semibold" : ma === "con" ? "text-[var(--ocean-600)]" : "text-[var(--ink-400)]";
        return (
          <span className={`text-xs whitespace-nowrap ${mau}`} title={[han ? tr("Hạn: {0}", ngayVn(han)) : "", c.han_bh_tay != null ? tr("Đã sửa tay") : ""].filter(Boolean).join(" · ")}>
            {nhanHanBh(ma)}
          </span>
        );
      },
    },
    {
      key: "so_lk_odoo_bh",
      header: tr("Số LK Odoo báo gửi BH"),
      sortKey: "so_lk_odoo_bh",
      filter: "number",
      render: (c) => <span className="text-xs tabular-nums">{c.so_lk_odoo_bh ?? "—"}</span>,
    },
    {
      key: "gui_bh_so_lk",
      header: tr("Số LK thực tế đã gửi BH"),
      sortKey: "gui_bh_so_lk",
      filter: "number",
      render: (c) => <span className="text-xs tabular-nums" title={c.gui_bh_cap_nhat ? tr("Cập nhật: {0}", fmtDateTime(c.gui_bh_cap_nhat)) : undefined}>{c.gui_bh_so_lk ?? "—"}</span>,
    },
    {
      key: "gui_bh_trang_thai",
      header: tr("Trạng thái đổi trả BH"),
      sortKey: "gui_bh_trang_thai",
      filter: "list",
      filterValueLabel: (v) => (v === GIA_TRI_TRONG ? tr("(Trống)") : nhanGiaiDoanBh(v)),
      render: (c) =>
        c.gui_bh_trang_thai ? (
          <span className={`text-xs ${c.gui_bh_hoan_tat === 1 ? "text-[var(--ocean-600)]" : "font-semibold"}`}>{nhanGiaiDoanBh(c.gui_bh_trang_thai)}</span>
        ) : (
          <span className="text-[var(--ink-400)] text-xs">—</span>
        ),
    },
    {
      key: "gui_bh_dien_giai",
      header: tr("Diễn giải đổi trả BH"),
      render: (c) => <span className="text-xs">{dienGiaiGuiBh(c) || "—"}</span>,
    },
    {
      key: "gui_bh_ton_ngay",
      header: tr("Tốc độ tồn đổi trả (ngày)"),
      sortKey: "gui_bh_ton_ngay",
      filter: "number",
      render: (c) => {
        const n = tonDoiTraNgay(c);
        if (n == null) return <span className="text-[var(--ink-400)] text-xs">—</span>;
        const xong = c.gui_bh_hoan_tat === 1;
        return (
          <span
            className={`text-xs tabular-nums ${xong ? "text-[var(--ink-500)]" : n >= 7 ? "text-[var(--coral-500)] font-semibold" : ""}`}
            title={xong ? tr("Đã xong hết: thời gian xử lý lâu nhất trong các đơn") : c.gui_bh_ngay_gui_cuoi ? tr("Gửi xe lần cuối: {0}", fmtDateTime(c.gui_bh_ngay_gui_cuoi)) : undefined}
          >
            {n}
            {xong ? " ✓" : ""}
          </span>
        );
      },
    },
  ];
}

/** Gia tri + tieu de cho file Excel (cung bo cot Quan ly ton). */
export function xuatGuiBh(r: DongCotGuiBh) {
  return {
    han_bh: nhanHanBh(hanBhCa(r).ma),
    so_lk_odoo_bh: r.so_lk_odoo_bh ?? null,
    gui_bh_so_lk: r.gui_bh_so_lk ?? null,
    gui_bh_trang_thai: nhanGiaiDoanBh(r.gui_bh_trang_thai) || null,
    gui_bh_dien_giai: dienGiaiGuiBh(r) || null,
    gui_bh_ton_ngay: tonDoiTraNgay(r),
    gui_bh_ngay_gui_cuoi: r.gui_bh_ngay_gui_cuoi ?? null,
  };
}
export const NHAN_XUAT_GUI_BH = {
  han_bh: "Hạn bảo hành",
  so_lk_odoo_bh: "Số LK Odoo báo gửi BH",
  gui_bh_so_lk: "Số LK thực tế đã gửi BH",
  gui_bh_trang_thai: "Trạng thái đổi trả BH",
  gui_bh_dien_giai: "Diễn giải đổi trả BH",
  gui_bh_ton_ngay: "Tốc độ tồn đổi trả (ngày)",
  gui_bh_ngay_gui_cuoi: "Ngày gửi xe BH cuối",
};
