import type { ReactNode } from "react";
import { I } from "./icons";
import { KHUNG_MOI } from "./giaoDienKhung";

/**
 * Đợt D chuẩn hoá giao diện (v1.726): khung Apple mới -> nút có nhãn bắt đầu bằng emoji quen dùng (⬇ Xuất Excel, 🔄 Làm mới, 🗑 Xoá…)
 * đổi emoji thành icon nét mảnh của bộ icon app (lib/icons.tsx, nét 1.8). Áp ở component dùng chung (Btn, ThanhViec) nên không phải sửa
 * từng màn; nhãn chữ giữ nguyên (chuỗi tr() không đổi -> không ảnh hưởng dịch / máy kiểm kê). Bản cũ trả nguyên nhãn.
 */
type TenIcon = keyof typeof I;
const BANG: [RegExp, TenIcon][] = [
  [/^(⬇️?|⇩|📥|↓)\s*/u, "download"],
  [/^(⬆️?|⇧|📤|↑)\s*/u, "upload"],
  [/^(🔄|↻|⟳|🔃)\s*/u, "refresh"],
  [/^(🗑️?|❌)\s*/u, "trash"],
  [/^(✏️?|📝)\s*/u, "edit"],
  [/^(＋|\+)\s*/u, "plus"],
  [/^(✓|✔️?|✅|💾)\s*/u, "check"],
  [/^(✕|✖️?)\s*/u, "x"],
  [/^(🔍|🔎)\s*/u, "search"],
  [/^(⚙️?)\s*/u, "gear"],
  [/^(📋)\s*/u, "clipboard"],
  [/^(📄|📑)\s*/u, "file"],
  [/^(⏳|⌛)\s*/u, "clock"],
  [/^(📊|📈)\s*/u, "trend"],
  [/^(🛒|🏷️?)\s*/u, "tag"],
  [/^(⇄|🔁)\s*/u, "users"],
  [/^(🔔)\s*/u, "bell"],
  [/^(📅|🗓️?)\s*/u, "calendar"],
  [/^(📨|✉️?|📧)\s*/u, "send"],
  [/^(👁️?)\s*/u, "eye"],
];

/** Nhãn nút -> [icon, chữ còn lại]; không khớp / không phải chuỗi / bản cũ -> trả nguyên. */
export function iconNut(children: ReactNode, co = 15): ReactNode {
  if (!KHUNG_MOI || typeof children !== "string") return children;
  for (const [re, ten] of BANG) {
    const m = children.match(re);
    if (m) {
      const Icon = I[ten];
      const con = children.slice(m[0].length);
      return (
        <>
          <Icon width={co} height={co} aria-hidden="true" style={{ flex: "none" }} />
          {con}
        </>
      );
    }
  }
  return children;
}
