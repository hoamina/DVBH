/**
 * Popup chuc mung "Giai trinh xong" (2026-12-07, v1.743, chu he thong): Giam sat giai trinh xong ca cuoi cung cua khu vuc minh ->
 * "Tong can giai trinh" = 0 -> hien hieu ung chu he thong gui (file HTML tren R2, xem backend/src/routes/hieuUng.ts).
 *
 * File tai 1 LAN vao IndexedDB (khong qua server moi lan chay); moi lan mo app chi hoi /meta (R2 head - re, khong doc D1), etag khac
 * (Admin vua tai ban moi len R2) moi tai lai. Kiem tra "ve 0": sau moi lan Giam sat gui giai trinh, hoi GET /cases/backlog-daily (pham
 * vi mac dinh = khu vuc phu trach, giong the "Tong can giai trinh") - baseline 08:00 > 0 va remaining = 0 -> phat su kien. Moi nguoi
 * toi da 1 lan / ngay (so chot 08:00 chi giam trong ngay, ve 0 la xong ca ngay).
 */
import { api } from "../api/client";

export const SU_KIEN_CHUC_MUNG_GIAI_TRINH = "dvbh:chuc-mung-giai-trinh";

const DB_NAME = "dvbh-hieu-ung";
const STORE = "file";
const KHOA_FILE = "chuc-mung-giai-trinh";

interface FileLuu {
  phienBan: string;
  html: string;
}

function moDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB not available"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function docFile(): Promise<FileLuu | null> {
  try {
    const db = await moDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(KHOA_FILE);
      req.onsuccess = () => resolve((req.result as FileLuu) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function ghiFile(f: FileLuu): Promise<void> {
  try {
    const db = await moDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(f, KHOA_FILE);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* khong luu duoc (che do an danh...) - lan sau tai lai */
  }
}

let dangLay: Promise<string | null> | null = null;

/** HTML hieu ung tu may; chi tai tu server khi chua co hoac server co ban moi hon. null = chua co file tren server / loi mang ma may chua co. */
export function layFileChucMung(): Promise<string | null> {
  dangLay ??= (async () => {
    const luu = await docFile();
    try {
      const meta = await api.get<{ co: boolean; phien_ban?: string }>("/hieu-ung/chuc-mung-giai-trinh/meta");
      if (!meta.co || !meta.phien_ban) return luu?.html ?? null;
      if (luu && luu.phienBan === meta.phien_ban) return luu.html;
      const res = await fetch("/api/hieu-ung/chuc-mung-giai-trinh", { credentials: "include" });
      if (!res.ok) return luu?.html ?? null;
      const html = await res.text();
      // Luu DUNG phien_ban cua /meta (header ETag co the bi Cloudflare doi thanh W/"..." khi nen -> khong bao gio khop, tai lai mai).
      await ghiFile({ phienBan: meta.phien_ban, html });
      return html;
    } catch {
      return luu?.html ?? null; // mat mang: van chay ban da luu tren may
    }
  })().finally(() => {
    dangLay = null;
  });
  return dangLay;
}

function ngayVn(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

/** Goi ngay sau khi Giam sat gui giai trinh thanh cong. */
export async function kiemTraChucMungGiaiTrinh(email: string): Promise<void> {
  const khoa = `chuc-mung-gt:${email}:${ngayVn()}`;
  if (localStorage.getItem(khoa)) return;
  try {
    const d = await api.get<{ canGiaiTrinh?: { tong?: { baseline: number; remaining: number } } }>("/cases/backlog-daily");
    const tong = d.canGiaiTrinh?.tong;
    if (!tong || tong.baseline <= 0 || tong.remaining > 0) return;
    localStorage.setItem(khoa, "1");
    window.dispatchEvent(new CustomEvent(SU_KIEN_CHUC_MUNG_GIAI_TRINH));
  } catch {
    /* khong hoi duoc so - bo qua, khong lam phien luong giai trinh */
  }
}

/** Nut "Chay thu" o Cai dat (Admin, v1.744) - bat popup ngay, khong kiem tra so / khong ghi moc 1 lan / ngay. */
export function chayThuChucMungGiaiTrinh(): void {
  window.dispatchEvent(new CustomEvent(SU_KIEN_CHUC_MUNG_GIAI_TRINH));
}

/** Phien ban file tren server (etag) va tren may - hien o Cai dat. */
export async function thongTinFileChucMung(): Promise<{ server: string | null; may: string | null; kichThuoc: number | null }> {
  const luu = await docFile();
  try {
    const meta = await api.get<{ co: boolean; phien_ban?: string; kich_thuoc?: number }>("/hieu-ung/chuc-mung-giai-trinh/meta");
    return { server: meta.co ? meta.phien_ban ?? null : null, may: luu?.phienBan ?? null, kichThuoc: meta.kich_thuoc ?? null };
  } catch {
    return { server: null, may: luu?.phienBan ?? null, kichThuoc: null };
  }
}
