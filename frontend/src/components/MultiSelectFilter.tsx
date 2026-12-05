import { useState } from "react";
import { tr } from "../i18n/tr";
import { KHUNG_MOI } from "../lib/giaoDienKhung";

// "|" thay vi "," de tach cac gia tri da chon - mot so dim (vd "Nhom KH") co GIA TRI GOC da chua san
// dau phay trong chinh no (vd "01. KH le, 03. KH DMX" la 1 gia tri DUY NHAT tren CRM, khong phai 2
// gia tri rieng) nen tach theo "," se cat nham 1 gia tri thanh nhieu, gay tich chon sai/khong tich
// duoc (loi thuc te 2026-08-20). "|" an toan hon vi khong xuat hien trong du lieu nghiep vu tieng
// Viet hien co - PHAI khop voi multiValueAdHocClause() phia backend (filterParams.ts).
const DELIM = "|";

export type MultiSelectOption = string | { value: string; label: string };
function optValue(o: MultiSelectOption): string {
  return typeof o === "string" ? o : o.value;
}
function optLabel(o: MultiSelectOption): string {
  return typeof o === "string" ? tr(o) : o.label;
}

/**
 * Bo loc chon NHIEU gia tri cung luc cho 1 dim don gian (khac KhuVucFilterControl - khong co khai
 * niem "khu vuc cua toi"/chip rieng, chi 1 dropdown checkbox + o tim kiem). "value" la chuoi cac gia
 * tri (KHONG phai nhan hien thi) cach nhau DELIM ("" = khong loc gi/tat ca), cung quy uoc voi
 * multiValueAdHocClause phia backend. "options" chap nhan ca string thuan (gia tri = nhan) lan dang
 * {value,label} (nhan hien thi rut gon khac gia tri loc that, vd shortKhuVuc) - them 2026-08-28 cho
 * bo loc "Khu vuc" cua Bao cao luy ke, khong doi hanh vi cac noi goi string[] da co san.
 * Dung cho bo loc "Tinh" trong module Tranh chap/KN (CHOT 2026-08-20) va "Nhom KH" trong Quan ly ton.
 */
// Đợt B (v1.719): tìm không dấu ("đ" -> "d"), bỏ hoa thường.
function boDau(x: string): string {
  return x.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

/**
 * Đợt B (v1.719, luật "Bộ lọc: mặc định tick CHỌN NHIỀU"): thêm tìm không dấu, "Chọn tất cả" (theo các giá trị đang hiện sau tìm),
 * nút × xoá nhanh ngay trên ô, tóm tắt "Giá trị A +2"; khung mới -> ô viên thuốc kiểu kit. "nhanTatCa" = chữ khi chưa chọn gì
 * (mặc định "Tất cả <label>").
 */
export function MultiSelectFilter({ label, value, onChange, options, nhanTatCa }: { label: string; value: string; onChange: (value: string) => void; options: MultiSelectOption[]; nhanTatCa?: string }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = value ? value.split(DELIM).filter(Boolean) : [];
  const q = boDau(search.trim());
  const filteredOptions = q ? options.filter((o) => boDau(optLabel(o)).includes(q) || boDau(optValue(o)).includes(q)) : options;

  function toggle(opt: string) {
    const next = selected.includes(opt) ? selected.filter((v) => v !== opt) : [...selected, opt];
    onChange(next.join(DELIM));
  }
  function chonTatCa() {
    const them = filteredOptions.map(optValue).filter((v) => !selected.includes(v));
    onChange([...selected, ...them].join(DELIM));
  }

  const dau = selected.length ? options.find((o) => optValue(o) === selected[0]) : undefined;
  const nhanDau = selected.length ? (dau ? optLabel(dau) : selected[0]) : "";
  const buttonLabel = selected.length === 0 ? (nhanTatCa ?? tr("Tất cả {0}", label.toLowerCase())) : selected.length === 1 ? nhanDau : `${nhanDau} +${selected.length - 1}`;
  const dangLoc = selected.length > 0;

  return (
    <div className="relative inline-block">
      <span
        className={`inline-flex items-center text-xs font-semibold transition-colors ${KHUNG_MOI ? "rounded-full" : "rounded-lg border"} ${
          dangLoc
            ? KHUNG_MOI
              ? "bg-[rgba(0,113,227,0.12)] text-[#0071e3] ring-1 ring-[rgba(0,113,227,0.35)]"
              : "border-[var(--ocean-400)] bg-[var(--ocean-100)] text-[var(--ocean-700)]"
            : KHUNG_MOI
              ? "bg-[rgba(118,118,128,0.12)] text-[var(--ink-700)]"
              : "border-[var(--line)] bg-white text-[var(--ink-600)]"
        }`}
      >
        <button type="button" onClick={() => setOpen((v) => !v)} title={dangLoc ? `${label}: ${selected.length}` : label} className={`focus-ring inline-flex items-center gap-1.5 max-w-[220px] ${KHUNG_MOI ? "pl-3 py-1.5" : "pl-2.5 py-1.5"} ${dangLoc ? "pr-1" : KHUNG_MOI ? "pr-3" : "pr-2.5"}`}>
          {!dangLoc || selected.length > 1 ? null : <span className="opacity-70 font-normal">{label}:</span>}
          <span className="truncate">{buttonLabel}</span>
          {!dangLoc && <span className="text-[10px]">▾</span>}
        </button>
        {dangLoc && (
          <button type="button" aria-label={tr("Xoá lọc {0}", label)} title={tr("Xoá lọc {0}", label)} onClick={() => onChange("")} className="px-1.5 py-1 mr-0.5 rounded-full hover:bg-black/10 leading-none">
            ×
          </button>
        )}
      </span>
      {open && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => {
              setOpen(false);
              setSearch("");
            }}
          />
          <div className={`absolute left-0 top-full mt-1 w-64 max-h-80 overflow-y-auto bg-[var(--surface)] py-1.5 z-20 anim-in ${KHUNG_MOI ? "rounded-2xl shadow-[0_12px_40px_rgba(0,0,0,0.16)]" : "border border-[var(--line)] rounded-xl shadow-lg"}`}>
            <div className="px-2 pb-1.5 sticky top-0 bg-[var(--surface)]">
              <input
                type="text"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Tìm {0}…", label.toLowerCase())}
                className="focus-ring w-full border border-[var(--line)] rounded-lg px-2 py-1 text-xs"
              />
            </div>
            <div className="flex items-center gap-3 px-3 py-1 text-xs border-b border-[var(--line)] mb-1">
              <button type="button" onClick={chonTatCa} disabled={filteredOptions.length === 0} className="text-[var(--ocean-600)] hover:underline disabled:opacity-40">
                {tr("Chọn tất cả")}
              </button>
              <button type="button" onClick={() => onChange("")} disabled={!dangLoc} className="text-[var(--ocean-600)] hover:underline disabled:opacity-40">
                {tr("Bỏ chọn tất cả")}
              </button>
              <span className="ml-auto text-[var(--ink-400)]">{tr("{0} đã chọn", selected.length)}</span>
            </div>
            {filteredOptions.length === 0 && <div className="px-3 py-1.5 text-xs text-[var(--ink-400)] italic">{tr("Không có kết quả")}</div>}
            {filteredOptions.map((opt) => (
              <label key={optValue(opt)} className="flex items-center gap-2 px-3 py-1.5 text-xs text-[var(--ink-700)] hover:bg-slate-50 cursor-pointer">
                <input type="checkbox" checked={selected.includes(optValue(opt))} onChange={() => toggle(optValue(opt))} className="w-3.5 h-3.5" />
                {optLabel(opt)}
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
