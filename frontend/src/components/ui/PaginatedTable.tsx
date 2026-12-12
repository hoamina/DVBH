import { useTranslation } from "react-i18next";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Card } from "./Card";
import { Btn } from "./Btn";
import { LoadingInline } from "./LoadingInline";
import { LocCotPopover, locCotDangBat, tomTatLoc, GIA_TRI_TRONG, type GiaTriLoc, type KieuLocCot, type LocCot } from "./LocCotPopover";
import { KHUNG_MOI } from "../../lib/giaoDienKhung";
import { TamTruot, useChiemTb, useMayTinh } from "../../gd/ThanhTren";

/** GĐ2 chuyển giao diện (v1.707): khung Apple mới -> bảng vẽ kiểu kit khung-giao-dien-3t; bản cũ giữ nguyên JSX cũ. Hằng theo lần tải trang. */

import { tr } from "../../i18n/tr";
import { ghiDongBam } from "../../lib/danhSachCaMo";

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  /** Neu co, header cot nay co the bam de sap xep (xem sortBy/sortDir/onSortChange o PaginatedTableProps). */
  sortKey?: string;
  /** Loc kieu Excel tren tieu de (2026-11-10) - can them colFilters/onColFiltersChange (+ loadFilterValues cho kieu "list"). */
  filter?: KieuLocCot;
  /** Nhan hien thi cua 1 gia tri trong popup loc (vd rut gon khu vuc, dich trang thai). */
  filterValueLabel?: (v: string) => string;
  /** Ten cot loc gui len server neu khac key (vd cot cap 2 dia gioi: "quan_huyen" / "xa_moi" theo che do). */
  filterKey?: string;
}

const MIN_COL_WIDTH = 60;

function loadColWidths(storageKey: string | undefined): Record<string, number> {
  if (!storageKey || typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`col-widths:${storageKey}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

interface ColConfig {
  /** Thu tu hien thi cua cac cot dang HIEN (khong bi ghim, khong bi an) - gom ca cot "mac dinh" (von
   * hien san) lan cot "bo sung" da duoc bat them, KHONG phan biet 2 loai nay nua (CHOT 2026-08-13:
   * truoc chi cot "bo sung" moi tat/bat duoc, cot mac dinh luon hien co dinh - gio nguoi dung an duoc
   * CA cot mac dinh, giong dung yeu cau "tat bot cot dang hien thi"). */
  order: string[];
  /** Cac cot nguoi dung DA CHU DONG an (bam tat trong "⚙ Tuy chinh cot") - PHAI luu rieng danh sach
   * nay (khong chi suy tu viec "khong co trong order") de phan biet "chua tung quyet dinh" (cot mac
   * dinh moi, tu dong hien) voi "da tung bam an" (giu an mai, khong bi "song lai" moi lan tai trang -
   * neu khong tach rieng, 1 cot mac dinh bi an se bi missingDefaultKeys coi la "chua quyet dinh" va tu
   * dong them lai vao lan doc sau). */
  hidden: string[];
}

function loadColumnConfig(storageKey: string | undefined): ColConfig {
  if (!storageKey || typeof window === "undefined") return { order: [], hidden: [] };
  try {
    const raw = window.localStorage.getItem(`col-config:${storageKey}`);
    if (!raw) return { order: [], hidden: [] };
    const parsed = JSON.parse(raw) as { order?: string[]; hidden?: string[] };
    return { order: Array.isArray(parsed.order) ? parsed.order : [], hidden: Array.isArray(parsed.hidden) ? parsed.hidden : [] };
  } catch {
    return { order: [], hidden: [] };
  }
}

function saveColumnConfig(storageKey: string, config: ColConfig) {
  try {
    window.localStorage.setItem(`col-config:${storageKey}`, JSON.stringify(config));
  } catch {
    /* localStorage day/private mode - tinh nang phu, bo qua loi */
  }
}

interface PaginatedTableProps<T> {
  /** columns[0] LUON duoc ghim vi tri dau (khong keo/an duoc) - TAT CA cot con lai (columns[1..])
   * deu bat/tat duoc qua "⚙ Tuy chinh cot" (CHOT 2026-08-13: truoc day cac cot nay co dinh, chi
   * optionalColumns moi an/hien duoc - nay mac dinh HIEN nhung nguoi dung van tat duoc, giong dung
   * cach optionalColumns hoat dong, chi khac diem xuat phat mac dinh HIEN thay vi AN). */
  columns: Column<T>[];
  /** Cot bo sung AN mac dinh - nguoi dung tu bat qua nut "⚙" canh cot dau tien (xem settingsGear ben
   * duoi). Chi khac columns[1..] o DIEM XUAT PHAT (AN thay vi HIEN), cung 1 co che bat/tat/keo vi
   * tri sau do. */
  optionalColumns?: Column<T>[];
  /** Cac key trong optionalColumns duoc BAT SAN (hien nhu cot thuong) cho nguoi dung CHUA TUNG tuy
   * chinh bang nay tren may ho (xem hasCustomized trong resolvedOrder) - van la cot "tuy chon" nen
   * nguoi dung van co the tu tat qua "⚙" neu khong can, chi khac cot optional thuong (mac dinh AN)
   * la nhung cot nay mac dinh HIEN. Nguoi dung DA tung tuy chinh (bat/tat/keo BAT KY cot nao) thi GIU
   * NGUYEN lua chon cu, khong ep lai theo danh sach nay nua. */
  defaultVisibleOptionalKeys?: string[];
  rows: T[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onRowClick?: (row: T) => void;
  emptyText?: string;
  rowKey: (row: T) => string | number;
  /** Class bo sung theo tung dong (vd to mau canh bao) - tuy chon, khong truyen thi giu nguyen hanh vi cu. */
  rowClassName?: (row: T) => string;
  /** Sap xep (tuy chon) - chi cot co Column.sortKey moi hien header bam duoc, chi khi onSortChange duoc truyen vao. */
  sortBy?: string;
  sortDir?: "asc" | "desc";
  onSortChange?: (sortBy: string, sortDir: "asc" | "desc") => void;
  /** Bat tinh nang keo doi rong tung cot (o mep phai header) + keo doi vi tri cot + chon cot bo
   * sung (khi co optionalColumns) - luu theo key nay vao localStorage cua trinh duyet, CHI luu cuc
   * bo tren may nguoi dung, khong dong bo len server, moi bang (moi "storageKey" khac nhau) nho
   * cau hinh rieng. Bo qua prop nay se giu nguyen hanh vi cu (khong keo/chon cot duoc). */
  storageKey?: string;
  /** Neu truyen 1 DOM node (vd qua callback ref len 1 <div> trong toolbar/filter rieng cua trang
   * goi), nut "⚙ Tuy chinh cot" + panel se duoc render (qua createPortal) VAO DUNG node do thay vi
   * o vi tri mac dinh trong header cot ghim dau tien - cho phep trang goi dat nut nay chung 1 hang
   * voi cac filter/nut khac cua no (vd canh nut "Xuat Excel"). Component van giu nguyen state/
   * localStorage o day, chi doi noi RENDER. Bo qua prop nay (hoac node con null luc render dau,
   * truoc khi ref gan xong) se giu nguyen vi tri cu trong header. */
  columnSettingsContainer?: HTMLElement | null;
  /** Loc kieu Excel tren tieu de cot (bang phan trang phia server -> trang goi gui colFilters len server). */
  colFilters?: Record<string, LocCot>;
  onColFiltersChange?: (next: Record<string, LocCot>) => void;
  loadFilterValues?: (colKey: string) => Promise<GiaTriLoc[]>;
  /** Tong so dong khi CHUA ap loc cot (de hien "x / tong"). */
  totalUnfiltered?: number;
  /** Ten bang (khung moi: hien tren dai cong cu bang o thanh tren). Khong truyen = "Danh sách". */
  tieuDe?: ReactNode;
  /** GĐ3 (khung mới): bộ lọc riêng của màn hiện sau "x / y dòng" trên dải công cụ bảng (thanh trên) — bản cũ bỏ qua. */
  locTren?: ReactNode;
  /** GĐ3 (khung mới): nút xem / tải (vd ⬇ Xuất Excel) hiện trước "Cột ▾" trên dải công cụ bảng — bản cũ bỏ qua. */
  congCuTren?: ReactNode;
  /** Đợt C (v1.720): bảng PHỤ (trong thẻ / tấm / popup) - khung mới không chiếm dải công cụ trên thanh trên, vẽ đầu bảng tại chỗ. */
  khongLenTren?: boolean;
  /** Đợt C (v1.720): DÒNG TỔNG ghim đầu bảng (báo cáo) - cùng kiểu dòng, vẽ bằng render của từng cột, chữ đậm; không tính vào lọc / phân trang. */
  dongTong?: T | null;
}

export function PaginatedTable<T>({
  columns,
  optionalColumns = [],
  defaultVisibleOptionalKeys = [],
  rows,
  isLoading,
  isError,
  onRetry,
  page,
  pageSize,
  total,
  onPageChange,
  onRowClick,
  emptyText,
  rowKey,
  rowClassName,
  sortBy,
  sortDir,
  onSortChange,
  storageKey,
  columnSettingsContainer,
  colFilters,
  onColFiltersChange,
  loadFilterValues,
  totalUnfiltered,
  tieuDe,
  locTren,
  congCuTren,
  khongLenTren,
  dongTong,
}: PaginatedTableProps<T>) {
  const soCotDangLoc = Object.values(colFilters ?? {}).filter(locCotDangBat).length;
  const datLocCot = (key: string, v: LocCot | undefined) => {
    if (!onColFiltersChange) return;
    const next = { ...(colFilters ?? {}) };
    if (v) next[key] = v;
    else delete next[key];
    onColFiltersChange(next);
  };
  const { t } = useTranslation();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const [colWidths, setColWidths] = useState<Record<string, number>>(() => loadColWidths(storageKey));
  const [colConfig, setColConfig] = useState<ColConfig>(() => loadColumnConfig(storageKey));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const dragState = useRef<{ key: string; startX: number; startWidth: number } | null>(null);
  const draggedColKey = useRef<string | null>(null);

  // Doi bang (storageKey doi) - doc lai cau hinh da luu rieng cho bang moi thay vi giu cau hinh cua
  // bang truoc do.
  useEffect(() => {
    setColWidths(loadColWidths(storageKey));
    setColConfig(loadColumnConfig(storageKey));
  }, [storageKey]);

  useEffect(() => {
    function onClickOutside() {
      setSettingsOpen(false);
    }
    if (settingsOpen) document.addEventListener("click", onClickOutside);
    return () => document.removeEventListener("click", onClickOutside);
  }, [settingsOpen]);

  const pinnedColumn = columns[0];
  const defaultRestColumns = columns.slice(1);
  const columnMap = new Map<string, Column<T>>();
  for (const col of defaultRestColumns) columnMap.set(col.key, col);
  for (const col of optionalColumns) columnMap.set(col.key, col);

  // Cot HIEN dang hien thi (tru cot ghim) theo dung thu tu. 2 truong hop:
  // - Nguoi dung CHUA TUNG tuy chinh bang nay (order + hidden deu rong - phan biet voi "da tung an
  //   het moi cot" vi luc do hidden se khong rong) - dung mac dinh: TAT CA cot "thuong" (columns[1..])
  //   cong them cac cot optional "bat san" (defaultVisibleOptionalKeys), cot optional con lai AN.
  // - Da tung tuy chinh (bam an/hien it nhat 1 cot, hoac keo doi vi tri) - dung DUNG savedOrder da luu
  //   (loc bo key khong con ton tai), roi tu dong noi them cac cot "thuong" MOI (dev them field sau
  //   nay) vao cuoi NEU chua bi nguoi dung an tay - dam bao field moi khong "bien mat" nhung field
  //   nguoi dung tung an van AN, khong "song lai" moi lan tai trang (khac ban cu, xem CHOT 2026-08-13).
  const knownKeys = new Set(columnMap.keys());
  const hasCustomized = colConfig.order.length > 0 || colConfig.hidden.length > 0;
  const hiddenSet = new Set(colConfig.hidden.filter((k) => knownKeys.has(k)));
  let resolvedOrder: string[];
  if (!storageKey) {
    resolvedOrder = defaultRestColumns.map((c) => c.key);
  } else if (!hasCustomized) {
    resolvedOrder = [...defaultRestColumns.map((c) => c.key), ...defaultVisibleOptionalKeys.filter((k) => knownKeys.has(k))];
  } else {
    const savedOrder = colConfig.order.filter((k) => knownKeys.has(k) && !hiddenSet.has(k));
    const missingDefaultKeys = defaultRestColumns.map((c) => c.key).filter((k) => !savedOrder.includes(k) && !hiddenSet.has(k));
    resolvedOrder = [...savedOrder, ...missingDefaultKeys];
  }
  const visibleRestColumns = resolvedOrder.map((k) => columnMap.get(k)).filter((c): c is Column<T> => !!c);
  const effectiveColumns = pinnedColumn ? [pinnedColumn, ...visibleRestColumns] : visibleRestColumns;
  // Tat ca cot CO THE bat/tat qua "⚙ Tuy chinh cot" - gom CA cot "thuong" (truoc day co dinh, khong
  // an duoc) lan cot optional, tru cot ghim dau tien. Sap theo dung effectiveColumns hien tai truoc
  // (de danh sach trong panel khop thu tu dang hien), roi noi them cac cot dang AN o cuoi.
  const toggleableColumns = [...visibleRestColumns, ...defaultRestColumns.filter((c) => !resolvedOrder.includes(c.key)), ...optionalColumns.filter((c) => !resolvedOrder.includes(c.key))];

  function persist(next: ColConfig) {
    setColConfig(next);
    if (storageKey) saveColumnConfig(storageKey, next);
  }

  function toggleColumn(key: string) {
    if (resolvedOrder.includes(key)) {
      persist({ order: resolvedOrder.filter((k) => k !== key), hidden: [...colConfig.hidden.filter((k) => k !== key), key] });
    } else {
      persist({ order: [...resolvedOrder, key], hidden: colConfig.hidden.filter((k) => k !== key) });
    }
  }

  function handleColumnDrop(targetKey: string) {
    const draggedKey = draggedColKey.current;
    draggedColKey.current = null;
    setDragOverKey(null);
    if (!draggedKey || draggedKey === targetKey) return;
    const withoutDragged = resolvedOrder.filter((k) => k !== draggedKey);
    const targetIdx = withoutDragged.indexOf(targetKey);
    if (targetIdx === -1) return;
    withoutDragged.splice(targetIdx, 0, draggedKey);
    persist({ order: withoutDragged, hidden: colConfig.hidden });
  }

  function handleSortClick(col: Column<T>) {
    if (!col.sortKey || !onSortChange) return;
    if (sortBy === col.sortKey) {
      onSortChange(col.sortKey, sortDir === "asc" ? "desc" : "asc");
    } else {
      onSortChange(col.sortKey, "asc");
    }
  }

  function handleResizeStart(e: React.MouseEvent, colKey: string, startWidth: number) {
    e.preventDefault();
    e.stopPropagation();
    dragState.current = { key: colKey, startX: e.clientX, startWidth };

    function onMove(ev: MouseEvent) {
      if (!dragState.current) return;
      // Bat key/startX/startWidth ra bien local NGAY o day (khong doc lai dragState.current ben
      // trong callback updater ben duoi) - React co the hoan lai viec goi callback updater cua
      // setState sang sau (vd nhieu su kien mousemove/mouseup don don trong 1 tick), luc do
      // dragState.current co the da bi onUp() gan ve null mat roi, gay TypeError "Cannot read
      // properties of null (reading 'key')" va crash toan bo app (khong co error boundary).
      const { key, startX, startWidth } = dragState.current;
      const next = Math.max(MIN_COL_WIDTH, startWidth + (ev.clientX - startX));
      setColWidths((prev) => ({ ...prev, [key]: next }));
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      dragState.current = null;
      if (!storageKey) return;
      setColWidths((prev) => {
        try {
          window.localStorage.setItem(`col-widths:${storageKey}`, JSON.stringify(prev));
        } catch {
          /* localStorage day/private mode - tinh nang phu, bo qua loi */
        }
        return prev;
      });
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  // Nut "⚙ Tuy chinh cot" + panel - tach rieng thanh 1 bien vi co the render o 1 trong 2 noi: mac
  // dinh ngay trong header cot ghim (xem <th> ben duoi), hoac qua createPortal vao
  // columnSettingsContainer neu trang goi truyen vao (xem prop). Panel mo ve phia phai (right-0)
  // khi co container rieng, tranh tran ra ngoai khi nut nam sat mep phai 1 hang toolbar cua trang
  // goi - "left-0" khi o vi tri mac dinh trong header (hanh vi cu, giu nguyen CHOT 2026-08-13).
  const columnSettingsControl = storageKey && (
    <span className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setSettingsOpen((v) => !v)}
        className="focus-ring inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--ocean-400)] bg-[var(--ocean-100)] text-[var(--ocean-700)] hover:bg-[var(--ocean-400)] hover:text-white normal-case font-semibold transition-colors"
        title={t("table.customizeTitle")}
      >
        <span className="text-sm leading-none">⚙</span>
        <span className="hidden sm:inline whitespace-nowrap">{t("table.customize")}</span>
      </button>
      {settingsOpen && (
        <div
          className={`absolute ${columnSettingsContainer ? "right-0" : "left-0"} top-full mt-2 w-64 max-h-96 overflow-y-auto bg-[var(--surface)] border border-[var(--line)] rounded-xl shadow-lg py-1.5 z-20 anim-in normal-case font-normal`}
        >
          <div className="px-3 py-1.5 text-xs text-[var(--ink-600)] border-b border-[var(--line)] mb-1">
            {t("table.dragHelp")}
          </div>
          <div className="px-3 py-1.5 text-[11px] font-semibold text-[var(--ink-400)] uppercase tracking-wide">{t("table.visibleCols")}</div>
          {toggleableColumns.map((tc) => (
            <label key={tc.key} className="flex items-center gap-2 px-3 py-1.5 text-xs text-[var(--ink-700)] hover:bg-slate-50 cursor-pointer">
              <input type="checkbox" checked={resolvedOrder.includes(tc.key)} onChange={() => toggleColumn(tc.key)} className="w-3.5 h-3.5" />
              {tc.header}
            </label>
          ))}
        </div>
      )}
    </span>
  );

  // ===== GĐ2 khung mới: hook goi KHONG dieu kien (thu tu hook co dinh), chi dung khi KHUNG_MOI =====
  const idTuDong = useId();
  const mayTinh = useMayTinh();
  const slotTren = useChiemTb(storageKey ?? idTuDong, KHUNG_MOI && mayTinh && !khongLenTren);
  const [tamCot, setTamCot] = useState(false);
  const [xemBang, setXemBang] = useState(false);

  if (KHUNG_MOI) {
    const nhanGT = (col: Column<T>) => col.filterValueLabel ?? ((v: string) => (v === GIA_TRI_TRONG ? tr("(Trống)") : v));
    const dangLoc = effectiveColumns
      .concat(toggleableColumns.filter((c) => !effectiveColumns.includes(c)))
      .filter((c) => c.filter && locCotDangBat(colFilters?.[c.filterKey ?? c.key]));
    const demTxt = totalUnfiltered !== undefined && soCotDangLoc > 0 ? tr("{0} / {1} dòng", total, totalUnfiltered) : t("common.rows", { count: total });
    const nutCot = storageKey ? (
      <button type="button" className="btn sm xls" title={t("table.customizeTitle")} onClick={() => setTamCot(true)}>{tr("Cột ▾")}</button>
    ) : null;
    const ten = (<><div className="sec">{tieuDe ?? tr("Danh sách")}</div><span className="cnt tnum">{demTxt}</span></>);
    const locPop = (col: Column<T>, nut: Parameters<typeof LocCotPopover>[0]["nut"]) => {
      const k = col.filterKey ?? col.key;
      const sortable = !!col.sortKey && !!onSortChange;
      return (
        <LocCotPopover
          kieu={col.filter!}
          tieuDe={col.header}
          value={colFilters?.[k]}
          onChange={(v) => datLocCot(k, v)}
          layGiaTri={loadFilterValues ? () => loadFilterValues(k) : undefined}
          nhanGiaTri={col.filterValueLabel}
          sapXep={sortable ? { dangChon: sortBy === col.sortKey ? (sortDir ?? "asc") : null, onChon: (d) => onSortChange!(col.sortKey!, d) } : undefined}
          nut={nut}
        />
      );
    };
    const coLoc = !!onColFiltersChange;
    const oTrong = (noiDung: ReactNode) => (
      <tr><td colSpan={effectiveColumns.length} className="empty">{noiDung}</td></tr>
    );
    const theRong = (noiDung: ReactNode) => <div className="empty">{noiDung}</div>;
    const [c0, ...conLai] = effectiveColumns;
    const phu = conLai.slice(0, 2);
    const meta = conLai.slice(2, 5);
    return (
      <div className={`gd-p bang-moi${xemBang ? " xem-bang" : ""}`}>
        {/* cong cu bang: may tinh + bang chinh -> dai thanh tren; con lai (bang phu, dien thoai) ngay tren bang */}
        {slotTren
          ? createPortal(<div className="tb-noi">{ten}{locTren}<div className="sp" />{congCuTren}{nutCot}</div>, slotTren)
          : <div className="tbar">{ten}{locTren}<div className="sp" />{congCuTren}{nutCot}</div>}
        {dangLoc.length > 0 && (
          <div className="chiprow">
            {dangLoc.map((c) => {
              const k = c.filterKey ?? c.key;
              return (
                <span key={k} className="chip">{c.header}: {tomTatLoc(colFilters?.[k], nhanGT(c), c.filter!)}
                  <button type="button" aria-label={tr("Xóa lọc cột này")} onClick={() => datLocCot(k, undefined)}>×</button></span>
              );
            })}
            {dangLoc.length > 1 && <button type="button" className="lnk" onClick={() => onColFiltersChange?.({})}>{tr("✕ Xóa tất cả lọc cột")}</button>}
          </div>
        )}
        {/* dien thoai: hang chip loc tung cot (popup loc co ca sap xep) + chuyen dang the / dang bang */}
        <div className="mfil">
          <button type="button" className={xemBang ? "bang" : ""} onClick={() => setXemBang((v) => !v)}>{xemBang ? tr("☰ Dạng thẻ") : tr("▦ Dạng bảng")}</button>
          {coLoc && effectiveColumns.filter((c) => c.filter).map((c) => {
            const k = c.filterKey ?? c.key;
            const f = colFilters?.[k];
            return (
              <span key={k}>{locPop(c, ({ dangBat, mo, ref }) => (
                <button type="button" ref={ref} className={dangBat ? "on" : sortBy && sortBy === c.sortKey ? "so" : ""} onClick={mo}>
                  {c.header}{dangBat ? ": " + tomTatLoc(f, nhanGT(c), c.filter!) : ""}{sortBy && sortBy === c.sortKey ? (sortDir === "asc" ? " ▲" : " ▼") : ""} ▾
                </button>
              ))}</span>
            );
          })}
        </div>
        <div className={`tw${xemBang ? " keep" : ""}`}>
          <table className="tbl">
            <thead><tr>
              {effectiveColumns.map((col, idx) => {
                const isPinned = idx === 0 && col.key === pinnedColumn?.key;
                const sortable = !!col.sortKey && !!onSortChange;
                const isActive = sortable && sortBy === col.sortKey;
                const width = colWidths[col.key];
                const reorderable = !!storageKey && !isPinned;
                const k = col.filterKey ?? col.key;
                const loc = locCotDangBat(colFilters?.[k]);
                return (
                  <th
                    key={col.key}
                    style={storageKey ? { width, maxWidth: width } : undefined}
                    className={`${col.className ?? ""} ${loc ? "act" : ""} ${dragOverKey === col.key ? "keo-toi" : ""}`}
                    draggable={reorderable}
                    onDragStart={reorderable ? (e) => { e.stopPropagation(); draggedColKey.current = col.key; } : undefined}
                    onDragOver={reorderable ? (e) => { e.preventDefault(); if (draggedColKey.current && draggedColKey.current !== col.key) setDragOverKey(col.key); } : undefined}
                    onDragLeave={reorderable ? () => setDragOverKey((x) => (x === col.key ? null : x)) : undefined}
                    onDrop={reorderable ? (e) => { e.preventDefault(); handleColumnDrop(col.key); } : undefined}
                    onDragEnd={reorderable ? () => { draggedColKey.current = null; setDragOverKey(null); } : undefined}
                  >
                    <span className="th">
                      <button type="button" className="s" onClick={sortable ? () => handleSortClick(col) : undefined} style={sortable ? undefined : { cursor: "default" }}>
                        {col.header}<span className="ar">{isActive ? (sortDir === "asc" ? "▲" : "▼") : ""}</span>
                      </button>
                      {col.filter && coLoc && locPop(col, ({ dangBat, mo, ref }) => (
                        <button type="button" ref={ref} draggable={false} className={`f${dangBat ? " on" : ""}`}
                          title={dangBat ? tr("Đang lọc cột này — bấm để sửa") : tr("Lọc / sắp xếp cột này")}
                          aria-label={tr("Lọc / sắp xếp cột này")}
                          onClick={(e) => { e.stopPropagation(); mo(); }} onMouseDown={(e) => e.stopPropagation()}>
                          <svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4 2v-8z" /></svg>
                        </button>
                      ))}
                    </span>
                    {storageKey && (
                      <span className="keo" draggable={false} title={t("table.resizeTitle")} onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => handleResizeStart(e, col.key, width ?? (e.currentTarget.parentElement as HTMLElement).offsetWidth)}><i /></span>
                    )}
                  </th>
                );
              })}
            </tr></thead>
            <tbody>
              {isLoading && Array.from({ length: 6 }).map((_, i) => (
                <tr key={`ske-${i}`}>{effectiveColumns.map((col) => <td key={col.key}><div className="ske" style={{ width: `${40 + ((i * 13) % 50)}%` }} /></td>)}</tr>
              ))}
              {!isLoading && isError && oTrong(<>
                <div style={{ color: "var(--coral-600)", fontWeight: 600, marginBottom: 6 }}>{t("common.loadError")}</div>
                {onRetry && <button type="button" className="btn sm" onClick={onRetry}>{t("common.retry")}</button>}
              </>)}
              {!isLoading && !isError && rows.length === 0 && oTrong(emptyText ?? t("common.noData"))}
              {!isLoading && !isError && dongTong && (
                <tr className="dong-tong">
                  {effectiveColumns.map((col) => <td key={col.key} className={col.className ?? ""} style={{ fontWeight: 700, background: "var(--s100, #f5f5f7)" }}>{col.render(dongTong)}</td>)}
                </tr>
              )}
              {!isLoading && !isError && rows.map((row) => (
                <tr key={rowKey(row)} className={`${onRowClick ? "ck" : ""} ${rowClassName?.(row) ?? ""}`} onClick={() => { if (onRowClick) { ghiDongBam(rows, row); onRowClick(row); } }}>
                  {effectiveColumns.map((col) => {
                    const width = colWidths[col.key];
                    return (
                      <td key={col.key} style={storageKey && width ? { width, maxWidth: width, overflow: "hidden" } : undefined} className={col.className ?? ""}>
                        {col.render(row)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* dien thoai: the (cot dau = tieu de, 2 cot ke = dong phu, 3 cot sau = o nho co nhan); bam the = nhu bam dong */}
        <div className="mcards">
          {isLoading && theRong(<LoadingInline className="text-sm font-semibold justify-center" />)}
          {!isLoading && isError && theRong(<>{t("common.loadError")} {onRetry && <button type="button" className="lnk" onClick={onRetry}>{t("common.retry")}</button>}</>)}
          {!isLoading && !isError && rows.length === 0 && theRong(emptyText ?? t("common.noData"))}
          {!isLoading && !isError && c0 && dongTong && (
            <div className="mcard" style={{ fontWeight: 700, background: "var(--s100, #f5f5f7)" }}>
              <div className="r1"><div className="t">{c0.render(dongTong)}</div></div>
              {phu.length > 0 && <div className="r2">{phu.map((c, i) => <span key={c.key}>{i > 0 && " · "}{c.render(dongTong)}</span>)}</div>}
              {meta.length > 0 && <div className="r4">{meta.map((c) => <div key={c.key}><i>{c.header}</i>{c.render(dongTong)}</div>)}</div>}
            </div>
          )}
          {!isLoading && !isError && c0 && rows.map((row) => (
            <div key={rowKey(row)} className={`mcard ${rowClassName?.(row) ?? ""}`} onClick={() => { if (onRowClick) { ghiDongBam(rows, row); onRowClick(row); } }} style={onRowClick ? { cursor: "pointer" } : undefined}>
              <div className="r1"><div className="t">{c0.render(row)}</div></div>
              {phu.length > 0 && <div className="r2">{phu.map((c, i) => <span key={c.key}>{i > 0 && " · "}{c.render(row)}</span>)}</div>}
              {meta.length > 0 && <div className="r4">{meta.map((c) => <div key={c.key}><i>{c.header}</i>{c.render(row)}</div>)}</div>}
            </div>
          ))}
        </div>
        {/* Đợt D (v1.726): bảng trống -> ẩn dải phân trang (tránh "0 dòng" lặp 2 lần, trạng thái trống gọn) */}
        {total > 0 && (
        <div className="tpg">
          <span className="muted">
            {total > 0 ? tr("Hiển thị {0}–{1} / {2}", (page - 1) * pageSize + 1, Math.min(total, page * pageSize), total) : t("common.rows", { count: 0 })}
          </span>
          <div className="sp" style={{ flex: 1 }} />
          <button type="button" className="btn sm" disabled={page <= 1} onClick={() => onPageChange(1)} aria-label={tr("Trang đầu")}>«</button>
          <button type="button" className="btn sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label={tr("Trang trước")}>‹</button>
          <span className="tnum">{tr("Trang {0} / {1}", page, totalPages)}</span>
          <button type="button" className="btn sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} aria-label={tr("Trang sau")}>›</button>
          <button type="button" className="btn sm" disabled={page >= totalPages} onClick={() => onPageChange(totalPages)} aria-label={tr("Trang cuối")}>»</button>
        </div>
        )}
        {tamCot && (
          <TamTruot tieuDe={tr("Chọn cột hiển thị")} onClose={() => setTamCot(false)}>
            <div className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>{t("table.dragHelp")}</div>
            <div style={{ background: "var(--s100)", borderRadius: 12, padding: 6 }}>
              {pinnedColumn && (
                <label style={{ display: "flex", gap: 8, alignItems: "center", padding: "7px 8px", fontSize: 14, opacity: 0.6 }}>
                  <input type="checkbox" checked disabled /> {pinnedColumn.header}
                </label>
              )}
              {toggleableColumns.map((tc) => (
                <label key={tc.key} style={{ display: "flex", gap: 8, alignItems: "center", padding: "7px 8px", fontSize: 14, cursor: "pointer" }}>
                  <input type="checkbox" checked={resolvedOrder.includes(tc.key)} onChange={() => toggleColumn(tc.key)} /> {tc.header}
                </label>
              ))}
            </div>
          </TamTruot>
        )}
      </div>
    );
  }

  return (
    <Card className="overflow-hidden">
      {columnSettingsContainer && createPortal(columnSettingsControl, columnSettingsContainer)}
      <div className="overflow-x-auto">
        <table className="dense w-full text-sm">
          <thead>
            <tr className="text-left text-[var(--ink-400)] text-xs uppercase bg-slate-50 border-b border-[var(--line)]">
              {effectiveColumns.map((col, idx) => {
                const isPinned = idx === 0 && col.key === pinnedColumn?.key;
                const sortable = !!col.sortKey && !!onSortChange;
                const isActive = sortable && sortBy === col.sortKey;
                const width = colWidths[col.key];
                const reorderable = !!storageKey && !isPinned;
                return (
                  <th
                    key={col.key}
                    style={storageKey ? { width, maxWidth: width, position: "relative" } : undefined}
                    className={`py-2.5 px-3 ${col.className ?? ""} ${sortable ? "cursor-pointer select-none hover:text-[var(--ink-600)]" : ""} ${
                      reorderable ? "cursor-grab" : ""
                    } ${dragOverKey === col.key ? "bg-[var(--ocean-100)]" : ""}`}
                    onClick={sortable ? () => handleSortClick(col) : undefined}
                    draggable={reorderable}
                    onDragStart={reorderable ? (e) => { e.stopPropagation(); draggedColKey.current = col.key; } : undefined}
                    onDragOver={
                      reorderable
                        ? (e) => {
                            e.preventDefault();
                            if (draggedColKey.current && draggedColKey.current !== col.key) setDragOverKey(col.key);
                          }
                        : undefined
                    }
                    onDragLeave={reorderable ? () => setDragOverKey((k) => (k === col.key ? null : k)) : undefined}
                    onDrop={reorderable ? (e) => { e.preventDefault(); handleColumnDrop(col.key); } : undefined}
                    onDragEnd={reorderable ? () => { draggedColKey.current = null; setDragOverKey(null); } : undefined}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.header}
                      {isActive ? (
                        <span className="text-[var(--ocean-600)]">{sortDir === "asc" ? "▲" : "▼"}</span>
                      ) : (
                        sortable && <span className="opacity-30" aria-hidden="true">↕</span>
                      )}
                      {col.filter && onColFiltersChange && (
                        <LocCotPopover
                          kieu={col.filter}
                          tieuDe={col.header}
                          value={colFilters?.[col.filterKey ?? col.key]}
                          onChange={(v) => datLocCot(col.filterKey ?? col.key, v)}
                          layGiaTri={loadFilterValues ? () => loadFilterValues(col.filterKey ?? col.key) : undefined}
                          nhanGiaTri={col.filterValueLabel}
                          sapXep={
                            sortable
                              ? { dangChon: isActive ? (sortDir ?? "asc") : null, onChon: (d) => onSortChange!(col.sortKey!, d) }
                              : undefined
                          }
                          nut={({ dangBat, mo, ref }) => (
                            <span className="inline-flex items-center" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
                              <button
                                ref={ref}
                                type="button"
                                draggable={false}
                                onClick={mo}
                                title={dangBat ? tr("Đang lọc cột này — bấm để sửa") : tr("Lọc / sắp xếp cột này")}
                                className={`focus-ring ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded text-[11px] leading-none ${
                                  dangBat ? "bg-[var(--ocean-500)] text-white" : "text-[var(--ink-400)] hover:bg-slate-200 hover:text-[var(--ink-700)]"
                                }`}
                              >
                                <svg viewBox="0 0 16 16" className="h-3 w-3" fill="currentColor" aria-hidden="true">
                                  <path d="M1.5 2h13l-5 6.2V13l-3 1.5V8.2z" />
                                </svg>
                              </button>
                              {dangBat && (
                                <button
                                  type="button"
                                  draggable={false}
                                  onClick={() => datLocCot(col.filterKey ?? col.key, undefined)}
                                  title={tr("Xóa lọc cột này")}
                                  className="ml-0.5 text-[11px] text-[var(--coral-600)] hover:text-[var(--coral-500)]"
                                >
                                  ✕
                                </button>
                              )}
                            </span>
                          )}
                        />
                      )}
                    </span>
                    {isPinned && storageKey && !columnSettingsContainer && (
                      // CHOT 2026-08-13: nut "⚙" truoc qua nho/mo nhat (chi 1 ky tu mau xam), nhieu
                      // nguoi dung khong biet co the tuy chinh cot - doi sang nut co nen/vien mau
                      // ocean + nhan chu (an tren man hinh rat hep) de noi bat hon han phan header con
                      // lai, dung chung cho MOI bang trong app (component nay dung lai khap noi). MO
                      // RONG 2026-08-13 (lan 2): truoc chi liet ke optionalColumns (an mac dinh) trong
                      // panel - nguoi dung yeu cau ro "tat bot ca cot dang hien thi" (khong chi bat cot
                      // an) giong dung the "Quan ly ton", nen gio liet ke TOAN BO toggleableColumns
                      // (gom ca cot "thuong" truoc day co dinh) - moi cot tru cot ghim dau tien deu bat/
                      // tat duoc. Neu columnSettingsContainer duoc truyen vao, nut nay duoc portal ra
                      // ngoai container do thay vi render o day (xem createPortal ngay tren <Card>).
                      <span className="ml-2 inline-block">{columnSettingsControl}</span>
                    )}
                    {storageKey && (
                      // CHOT 2026-08-13: them 1 duong ke doc LUON HIEN (khong chi khi hover nua) giua
                      // 2 cot de nguoi dung nhan ra ngay vi tri co the keo - vung bam/keo (w-2.5) van
                      // rong hon duong ke that (chi 1px) de de trung chuot, nen mau dam han khi hover.
                      <span
                        onMouseDown={(e) => handleResizeStart(e, col.key, width ?? (e.currentTarget.parentElement as HTMLElement).offsetWidth)}
                        onClick={(e) => e.stopPropagation()}
                        draggable={false}
                        className="group absolute top-0 right-0 h-full w-2.5 cursor-col-resize select-none flex items-center justify-center hover:bg-[var(--ocean-100)]"
                        title={t("table.resizeTitle")}
                      >
                        <span className="w-px h-3/5 bg-[var(--ink-400)] group-hover:bg-[var(--ocean-500)]" />
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={effectiveColumns.length} className="py-4 px-3 text-center">
                  <LoadingInline className="text-sm font-semibold text-[var(--ink-600)] justify-center" />
                </td>
              </tr>
            )}
            {isLoading &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={`skeleton-${i}`} className="border-b border-[var(--line)] last:border-0">
                  {effectiveColumns.map((col) => (
                    <td key={col.key} className="py-3 px-3">
                      <div className="h-3.5 rounded bg-slate-100 animate-pulse" style={{ width: `${40 + ((i * 13) % 50)}%` }} />
                    </td>
                  ))}
                </tr>
              ))}

            {!isLoading && isError && (
              <tr>
                <td colSpan={effectiveColumns.length} className="py-8 text-center">
                  <div className="text-sm text-[var(--coral-500)] font-semibold mb-2">{t("common.loadError")}</div>
                  {onRetry && (
                    <Btn size="sm" variant="ghost" onClick={onRetry}>
                      {t("common.retry")}
                    </Btn>
                  )}
                </td>
              </tr>
            )}

            {!isLoading && !isError && rows.length === 0 && (
              <tr>
                <td colSpan={effectiveColumns.length} className="py-8 text-center text-[var(--ink-400)] text-sm">
                  {emptyText ?? t("common.noData")}
                </td>
              </tr>
            )}

            {!isLoading && !isError && dongTong && (
              <tr className="border-b border-[var(--line)] bg-slate-50 font-bold">
                {effectiveColumns.map((col) => (
                  <td key={col.key} className={`py-2 px-3 ${col.className ?? ""}`}>
                    {col.render(dongTong)}
                  </td>
                ))}
              </tr>
            )}
            {!isLoading &&
              !isError &&
              rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className={`border-b border-[var(--line)] last:border-0 hover:bg-slate-50 ${onRowClick ? "cursor-pointer" : ""} ${rowClassName?.(row) ?? ""}`}
                  onClick={() => { if (onRowClick) { ghiDongBam(rows, row); onRowClick(row); } }}
                >
                  {effectiveColumns.map((col) => {
                    const width = colWidths[col.key];
                    return (
                      <td
                        key={col.key}
                        style={storageKey && width ? { width, maxWidth: width, overflow: "hidden" } : undefined}
                        className={`py-2 px-3 ${col.className ?? ""}`}
                      >
                        {col.render(row)}
                      </td>
                    );
                  })}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between px-3 py-2.5 border-t border-[var(--line)] text-xs text-[var(--ink-400)]">
        {soCotDangLoc > 0 ? (
          <span className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[var(--ocean-600)]">
              {totalUnfiltered !== undefined ? tr("{0} / {1} dòng (đang lọc {2} cột)", total, totalUnfiltered, soCotDangLoc) : tr("{0} dòng (đang lọc {1} cột)", total, soCotDangLoc)}
            </span>
            <button type="button" onClick={() => onColFiltersChange?.({})} className="text-[var(--coral-600)] hover:underline">
              {tr("✕ Xóa tất cả lọc cột")}
            </button>
          </span>
        ) : (
          <span>{t("common.rows", { count: total })}</span>
        )}
        <div className="flex gap-1">
          <Btn variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
            ‹
          </Btn>
          <span className="px-2 py-1.5">
            {page}/{totalPages}
          </span>
          <Btn variant="ghost" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
            ›
          </Btn>
        </div>
      </div>
    </Card>
  );
}
