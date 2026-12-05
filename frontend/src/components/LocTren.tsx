import { Children, isValidElement, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { TamTruot, useMayTinh } from "../gd/ThanhTren";
import { tr } from "../i18n/tr";

/**
 * Đợt E chuẩn hoá giao diện (v1.727) — luật "tìm / lọc ở TRÊN" (chủ hệ thống chốt 03–04/12/2026): khối bộ lọc của màn KHÔNG nằm giữa trang.
 * - Khung mới, máy tính: `children` (tối đa ~3 bộ lọc chính) đưa lên DẢI 2 ngay dưới thanh trên (ô `.dai2 .tb-module`, cùng chỗ headerExtra);
 *   `them` (bộ lọc phụ) gom vào nút "≡ Lọc thêm (n)" mở tấm trượt (kit TamTruot). `soThem` = số bộ lọc phụ đang bật (hiện trên nút).
 * - Khung mới, điện thoại: vẽ tại chỗ 1 hàng gọn (dải 2 hẹp), bộ lọc phụ vẫn vào tấm trượt (thành bottom-sheet).
 * - Bản cũ: vẽ tại chỗ như trước trong 1 div `className` (truyền đúng class khung cũ để giữ nguyên bố cục).
 */
/** Đánh dấu bộ lọc PHỤ đặt ngay trong <LocTren>: khung mới tự dời vào "≡ Lọc thêm"; `dangLoc` = đang bật (đếm trên nút). Bản cũ vẽ tại chỗ. */
export function LocPhu({ children }: { children: ReactNode; dangLoc?: boolean }) {
  return <>{children}</>;
}

export function LocTren({ children, them, soThem = 0, className = "flex flex-wrap items-center gap-2 mb-3", tieuDeThem }: {
  children?: ReactNode;
  them?: ReactNode;
  soThem?: number;
  className?: string;
  tieuDeThem?: ReactNode;
}) {
  const ds = Children.toArray(children);
  const laPhu = (c: ReactNode): c is ReactElement<{ dangLoc?: boolean; children: ReactNode }> => isValidElement(c) && c.type === LocPhu;
  const phu = ds.filter(laPhu);
  if (KHUNG_MOI && phu.length) {
    children = ds.filter((c) => !laPhu(c));
    them = (
      <>
        {phu}
        {them}
      </>
    );
    soThem += phu.filter((p) => p.props.dangLoc).length;
  }
  const mayTinh = useMayTinh();
  const [o, setO] = useState<HTMLElement | null>(null);
  const [mo, setMo] = useState(false);
  useEffect(() => {
    if (KHUNG_MOI && mayTinh) setO(document.querySelector<HTMLElement>("#gd-goc .dai2 .tb-module"));
    else setO(null);
  }, [mayTinh]);
  if (!KHUNG_MOI)
    return (
      <div className={className}>
        {children}
        {them}
      </div>
    );
  const noiDung = (
    <div className="loc-tren">
      {children}
      {them && (
        <button type="button" className={`nut-loc-them${soThem > 0 ? " on" : ""}`} onClick={() => setMo(true)}>
          ≡ {tr("Lọc thêm")}
          {soThem > 0 && <span className="c">{soThem}</span>}
        </button>
      )}
      {mo && them && (
        <TamTruot tieuDe={tieuDeThem ?? tr("Lọc thêm")} onClose={() => setMo(false)}>
          <div className="loc-them-ds">{them}</div>
        </TamTruot>
      )}
    </div>
  );
  if (mayTinh && o) return createPortal(noiDung, o);
  if (mayTinh) return null; // chờ tìm ô dải 2 (lần vẽ đầu)
  return <div className="mb-3">{noiDung}</div>;
}
