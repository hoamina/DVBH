import { useContext, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { KhungCtx } from "../gd/ThanhTren";

/**
 * "Bộ lọc của màn này" (v1.752, chủ hệ thống: "bộ lọc này cho chung lên chức năng bộ lọc chung theo từng màn hình").
 * Khung mới: nội dung (các chip lọc riêng của màn) được đưa vào tấm "≡ BỘ LỌC" trên thanh trên (layout/KhungMoi.tsx), nút BỘ LỌC hiện
 * số bộ lọc đang bật (`so`). Khung cũ (không có ô chứa trong KhungCtx): vẽ tại chỗ như trước.
 * Nút host là 1 div cố định do KhungMoi tạo sẵn -> portal không bị huỷ khi tấm đóng / mở, giá trị lọc và popup vẫn của màn.
 */
export function BoLocMan({ so, children, taiCho }: { so: number; children: ReactNode; taiCho: ReactNode }) {
  const { hostBoLoc, datBoLocMan } = useContext(KhungCtx);
  useEffect(() => {
    if (!datBoLocMan) return;
    datBoLocMan({ co: true, so });
  }, [datBoLocMan, so]);
  useEffect(() => () => datBoLocMan?.({ co: false, so: 0 }), [datBoLocMan]);
  if (!hostBoLoc) return <>{taiCho}</>;
  return createPortal(children, hostBoLoc);
}
