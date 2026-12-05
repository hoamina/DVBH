// Huy hieu nut "Thong bao" tu xoa (2026-12-05, chu he thong: "sao thông báo lúc nào cũng +999. thông báo này tự clear đi").
// Truoc: huy hieu = TONG ton dong (can giai trinh + cho QC chot) -> Admin luon ~1.400 = "999+", khong bao gio giam khi da xem.
// Gio: mo bang Thong bao = DA XEM (luu tong luc do theo tung tai khoan, tung may - localStorage); huy hieu chi hien SO TANG THEM
// so voi lan xem truoc ("+12"). Tong giam (ca da xu ly) -> moc da xem ha theo, de lan tang sau van bao dung.
// Dung chung: khung moi (layout/KhungMoi.tsx) + thanh tren cu (layout/TopBar.tsx).
import { useCallback, useEffect, useState } from "react";

const khoa = (email: string) => `dvbh_tb_da_xem:${email}`;

function doc(email: string): number | null {
  try {
    const v = localStorage.getItem(khoa(email));
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}
function ghi(email: string, n: number) {
  try {
    localStorage.setItem(khoa(email), String(n));
  } catch {
    /* che do rieng tu - bo qua */
  }
}

/** tong = so ton dong hien tai (undefined = chua tai). Tra ve so moi chua xem + ham danh dau da xem (goi khi mo bang). */
export function useThongBaoChuaXem(email: string, tong: number | undefined) {
  const [daXem, setDaXem] = useState<number | null>(() => doc(email));

  useEffect(() => {
    if (tong === undefined) return;
    // Lan dau (chua tung xem) hoac tong da giam xuong duoi moc -> lay tong hien tai lam moc.
    if (daXem === null || tong < daXem) {
      ghi(email, tong);
      setDaXem(tong);
    }
  }, [email, tong, daXem]);

  const danhDauDaXem = useCallback(() => {
    if (tong === undefined) return;
    ghi(email, tong);
    setDaXem(tong);
  }, [email, tong]);

  const soMoi = tong === undefined || daXem === null ? 0 : Math.max(0, tong - daXem);
  return { soMoi, danhDauDaXem };
}
