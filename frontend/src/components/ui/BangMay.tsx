import { useMemo, useState, type ReactNode } from "react";
import { PaginatedTable, type Column } from "./PaginatedTable";
import type { KieuLocCot, LocCot } from "./LocCotPopover";
import { giaTriCot, locDong, sapXepDong, type LayGiaTriCot } from "../../lib/locCotClient";
import { tr } from "../../i18n/tr";

/**
 * Đợt C chuyển giao diện (v1.720): BẢNG DÙNG CHUNG cho danh sách đã tải hết về trình duyệt (vài trăm / vài nghìn dòng) - thay các
 * `<table>` tự viết. Bọc `PaginatedTable` (cùng giao diện cũ / khung mới, cùng "Cột ▾", kéo rộng cột, thẻ trên điện thoại) + lọc / sắp xếp
 * kiểu Excel trên tiêu đề cột chạy phía trình duyệt (`lib/locCotClient.ts`). Bảng phân trang phía SERVER thì dùng thẳng PaginatedTable.
 *
 * Cột: `kieu` = kiểu lọc ("text" | "list" | "number" | "date"), `lay` = giá trị thô để lọc / sắp (mặc định row[key]). Cột không có `kieu`
 * (vd cột nút thao tác) thì không lọc / sắp. `chinh` = bảng chính của màn (khung mới: đầu bảng lên dải công cụ thanh trên); mặc định là
 * bảng phụ (vẽ đầu bảng tại chỗ).
 */
export type CotMay<T> = Column<T> & { kieu?: KieuLocCot; lay?: LayGiaTriCot<T> };

export function BangMay<T>({
  rows,
  cot,
  rowKey,
  onRowClick,
  rowClassName,
  storageKey,
  sapMacDinh,
  soDongTrang = 20,
  tieuDe,
  emptyText,
  isLoading = false,
  isError = false,
  onRetry,
  chinh = false,
  locTren,
  congCuTren,
  dongTong,
}: {
  rows: T[];
  cot: CotMay<T>[];
  rowKey: (r: T) => string | number;
  onRowClick?: (r: T) => void;
  rowClassName?: (r: T) => string;
  storageKey?: string;
  sapMacDinh?: { by: string; dir: "asc" | "desc" };
  soDongTrang?: number;
  tieuDe?: ReactNode;
  emptyText?: string;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  chinh?: boolean;
  locTren?: ReactNode;
  congCuTren?: ReactNode;
  /** dòng tổng ghim đầu bảng (báo cáo). Hàm = tính lại theo các dòng SAU lọc cột (tổng khớp đúng phần đang xem). */
  dongTong?: T | null | ((dongSauLoc: T[]) => T | null);
}) {
  const [loc, setLoc] = useState<Record<string, LocCot>>({});
  const [sap, setSap] = useState<{ by: string; dir: "asc" | "desc" } | null>(sapMacDinh ?? null);
  const [trang, setTrang] = useState(1);
  const lay = useMemo(() => {
    const out: Record<string, LayGiaTriCot<T>> = {};
    for (const c of cot) if (c.kieu) out[c.key] = c.lay ?? ((r: T) => (r as Record<string, string | number | null | undefined>)[c.key]);
    return out;
    // cot thường khai báo lại mỗi lần vẽ - khoá theo danh sách key + kiểu để không tính lại vô ích
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cot.map((c) => `${c.key}:${c.kieu ?? ""}`).join("|")]);
  const hien = useMemo(() => {
    const da = locDong(rows, loc, lay);
    return sap ? sapXepDong(da, lay[sap.by], sap.dir) : da;
  }, [rows, loc, sap, lay]);
  const soTrang = Math.max(1, Math.ceil(hien.length / soDongTrang));
  const trangOk = Math.min(trang, soTrang);
  const dongTrang = useMemo(() => hien.slice((trangOk - 1) * soDongTrang, trangOk * soDongTrang), [hien, trangOk, soDongTrang]);
  return (
    <PaginatedTable<T>
      columns={cot.map((c) => (c.kieu ? { ...c, sortKey: c.key, filter: c.kieu } : c))}
      rows={dongTrang}
      isLoading={isLoading}
      isError={isError}
      onRetry={onRetry}
      page={trangOk}
      pageSize={soDongTrang}
      total={hien.length}
      onPageChange={setTrang}
      rowKey={rowKey}
      onRowClick={onRowClick}
      rowClassName={rowClassName}
      emptyText={emptyText ?? (rows.length ? tr("Không có dữ liệu khớp bộ lọc.") : undefined)}
      sortBy={sap?.by}
      sortDir={sap?.dir}
      onSortChange={(by, dir) => {
        setSap({ by, dir });
        setTrang(1);
      }}
      colFilters={loc}
      onColFiltersChange={(v) => {
        setLoc(v);
        setTrang(1);
      }}
      loadFilterValues={async (k) => giaTriCot(rows, loc, lay, k)}
      totalUnfiltered={rows.length}
      storageKey={storageKey}
      tieuDe={tieuDe}
      locTren={locTren}
      congCuTren={congCuTren}
      khongLenTren={!chinh}
      dongTong={typeof dongTong === "function" ? (dongTong as (d: T[]) => T | null)(hien) : dongTong}
    />
  );
}
