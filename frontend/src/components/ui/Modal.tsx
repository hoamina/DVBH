import type { ReactNode } from "react";
import { useLockBodyScroll } from "../../hooks/useLockBodyScroll";
import { KHUNG_MOI } from "../../lib/giaoDienKhung";
import { tr } from "../../i18n/tr";

export function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-lg",
  height = "max-h-[88vh]",
  footer,
  headerExtra,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: string;
  height?: string;
  // Khoi co dinh o day Modal (vd tong tien + nut hanh dong) - nam NGOAI vung overflow-y-auto nen
  // luon hien du cuon noi dung ben tren bao nhieu, giong thanh tong tien/thanh toan co dinh cua
  // cac trang gio hang (Shopee/Tiki). Mac dinh undefined = khong render gi them, khong doi hanh vi
  // cac noi goi Modal khac.
  footer?: ReactNode;
  // Hanh dong cap-modal (vd nut "Sua") dat CANH nut dong ✕ - tach khoi vung noi dung, danh cho
  // hanh dong dieu khien chinh modal thay vi lan vao hang thong tin/badge ben trong (ra soat module
  // "Dat Mua Linh Kien 2.0" #18). Mac dinh undefined = khong doi giao dien cac noi goi Modal khac.
  headerExtra?: ReactNode;
}) {
  useLockBodyScroll(open);
  if (!open) return null;
  return (
    // Dien thoai (<640px): bottom-sheet (bo tron 22px phia tren, thanh keo, chua vung an toan duoi) - skill giao-dien-apple 2026-11-28.
    // Đợt A (v1.718, khung mới): lớp phủ đen mờ 28% + mờ 8px, tiêu đề kính mờ, nút đóng tròn 30px (skill giao-dien-apple); lớp .gd-modal cho ô nhập kiểu mới.
    <div className={KHUNG_MOI ? "gd-modal fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[rgba(0,0,0,0.28)] backdrop-blur-[8px] p-0 sm:p-4" : "fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[rgba(6,32,51,0.45)] backdrop-blur-[2px] p-0 sm:p-4"}>
      <div
        className={`bg-[var(--surface)] rounded-t-[22px] rounded-b-none sm:rounded-2xl w-full ${width} ${height} max-sm:max-h-[92dvh] overflow-hidden flex flex-col anim-in shadow-2xl pb-[env(safe-area-inset-bottom)] sm:pb-0`}
      >
        <div className="sm:hidden mx-auto mt-2 h-[5px] w-9 rounded-full bg-black/15 shrink-0" aria-hidden="true" />
        <div className={`flex items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-4 border-b border-[var(--line)]${KHUNG_MOI ? " gd-modal-dau" : ""}`}>
          <h3 className="font-display font-bold text-[var(--ink-900)]">{title}</h3>
          <div className="flex items-center gap-2 shrink-0">
            {headerExtra}
            <button onClick={onClose} aria-label={tr("Đóng")} className={KHUNG_MOI ? "focus-ring gd-modal-dong" : "focus-ring w-8 h-8 rounded-lg hover:bg-slate-100 text-[var(--ink-400)]"}>
              ✕
            </button>
          </div>
        </div>
        <div className="overflow-y-auto min-h-0 flex-1 p-3 sm:p-5">{children}</div>
        {footer && <div className="border-t border-[var(--line)] bg-[var(--surface)] px-3 sm:px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}
