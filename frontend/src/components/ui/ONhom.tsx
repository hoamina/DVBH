import type { ReactNode } from "react";

/**
 * Đợt D chuẩn hoá giao diện (v1.726): Ô CHỌN KIỂU iOS (segmented control) dùng chung cho chọn CHẾ ĐỘ 2–4 lựa chọn
 * (cách xem, kỳ, cách tính, có / không…) — skill giao-dien-apple: rãnh xám rgba(118,118,128,.12) bo 9px, mục chọn nền trắng + bóng nhỏ
 * bo 7px. Thay các nhóm nút tự viết (nền xanh / xanh lá đặc) ở khung mới. Không dùng cho bộ lọc theo danh sách giá trị (dùng
 * MultiSelectFilter chọn nhiều). CSS: gd/xanh-dvbh.css (.o-nhom).
 */
export interface LuaChonNhom<V extends string> {
  value: V;
  label: ReactNode;
  title?: string;
  disabled?: boolean;
}

export function ONhom<V extends string>({
  value,
  onChange,
  options,
  nho = false,
  ariaLabel,
  title,
  className = "",
}: {
  value: V;
  onChange: (v: V) => void;
  options: LuaChonNhom<V>[];
  /** cỡ nhỏ (chữ 12px) cho chỗ chật */
  nho?: boolean;
  ariaLabel?: string;
  title?: string;
  className?: string;
}) {
  return (
    <div className={`o-nhom${nho ? " nho" : ""} ${className}`} role="group" aria-label={ariaLabel} title={title}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={value === o.value ? "on" : ""}
          aria-pressed={value === o.value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
