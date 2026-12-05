import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { tr } from "../../i18n/tr";
import { KHUNG_MOI } from "../../lib/giaoDienKhung";
import { ONhom } from "./ONhom";

export type SelectOption = string | { value: string; label: string };

// Nguong tu dong chuyen tu <select> thuan sang o nhap tim theo tu khoa - danh sach dai (vd KTV
// ~300 dong, Tinh 63, Linh kien ~400) rat kho cuon tim bang <select> thuan; danh sach ngan (trang
// thai, loai...) giu nguyen <select> nhu cu, khong doi hanh vi/giao dien. Ap dung CHUNG cho toan
// bo component Select (khong can sua tung noi goi) - dung options.length hien tai nen tu thich
// ung neu du lieu dai/ngan thay doi theo thoi gian (vd them CSKH/KTV moi).
const SEARCHABLE_THRESHOLD = 10;

function optValue(o: SelectOption): string {
  return typeof o === "string" ? o : o.value;
}
// Lua chon dang chuoi tron (gia tri = nhan): dich nhan khi hien thi (vd "Tất cả khu vực") - gia tri giu nguyen; du lieu
// nghiep vu (ten khu vuc, KTV...) khong co trong tu dien nen tr() tra ve nguyen van.
function optLabel(o: SelectOption): string {
  return typeof o === "string" ? tr(o) : o.label;
}

export function Select({
  value,
  onChange,
  options,
  className = "",
  disabled = false,
  seg = false,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  className?: string;
  disabled?: boolean;
  /** Đợt D (v1.726): ô chọn CHẾ ĐỘ (cách xem, nguồn, có / không…) - khung mới vẽ thành ô chọn iOS khi ≤ 4 lựa chọn. */
  seg?: boolean;
}) {
  if (seg && KHUNG_MOI && options.length <= 4 && !disabled)
    return <ONhom nho value={value} onChange={onChange} options={options.map((o) => ({ value: optValue(o), label: optLabel(o) }))} className={className} />;
  if (options.length > SEARCHABLE_THRESHOLD) {
    return <SearchableSelect value={value} onChange={onChange} options={options} className={className} disabled={disabled} />;
  }

  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className={`focus-ring bg-[var(--surface-100)] border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm text-[var(--ink-900)] disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
    >
      {options.map((o) =>
        typeof o === "string" ? (
          <option key={o} value={o}>
            {tr(o)}
          </option>
        ) : (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ),
      )}
    </select>
  );
}

function SearchableSelect({
  value,
  onChange,
  options,
  className,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  className: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => optValue(o) === value);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    if (open) document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  const q = query.trim().toLowerCase();
  const filtered = q ? options.filter((o) => optLabel(o).toLowerCase().includes(q)) : options;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <input
        type="text"
        value={open ? query : (selected ? optLabel(selected) : "")}
        onChange={(e) => {
          setQuery(e.target.value);
          if (!open) setOpen(true);
        }}
        onFocus={() => {
          if (disabled) return;
          setOpen(true);
          setQuery("");
        }}
        disabled={disabled}
        placeholder={t("common.typeToSearch")}
        className="focus-ring w-full bg-[var(--surface-100)] border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm text-[var(--ink-900)] disabled:opacity-40 disabled:cursor-not-allowed"
      />
      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto bg-[var(--surface)] border border-[var(--line)] rounded-lg shadow-lg py-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-[var(--ink-400)] italic">{t("common.notFound")}</div>
          ) : (
            filtered.map((o) => {
              const v = optValue(o);
              return (
                // onMouseDown (khong phai onClick) de chay TRUOC su kien blur cua input.
                <button
                  key={v}
                  type="button"
                  title={optLabel(o)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange(v);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={`w-full text-left px-3 py-1.5 text-sm truncate hover:bg-slate-50 ${v === value ? "bg-[var(--ocean-100)]/40 font-semibold" : ""}`}
                >
                  {optLabel(o)}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
