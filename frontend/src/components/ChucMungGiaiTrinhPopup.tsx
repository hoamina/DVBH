import { useEffect, useRef, useState } from "react";
import { tr } from "../i18n/tr";
import { layFileChucMung, SU_KIEN_CHUC_MUNG_GIAI_TRINH } from "../lib/hieuUngChucMung";

/**
 * Popup chuc mung "Giai trinh xong" (v1.743) - chi gan cho vai tro Giam sat (App.tsx). Mo app: tai san file hieu ung vao may (1 lan,
 * chi tai lai khi server co ban moi - lib/hieuUngChucMung.ts). Nhan su kien SU_KIEN_CHUC_MUNG_GIAI_TRINH -> khung gan toan man hinh
 * chay NGUYEN file HTML chu he thong gui trong iframe (blob cung goc), tu bam nut "#play" cua file; hieu ung chay xong (nut "#esc" cua
 * file an lai) / bam Esc / nut Dong -> dong popup.
 */
export function ChucMungGiaiTrinhPopup() {
  const [url, setUrl] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const t = setTimeout(() => void layFileChucMung(), 4000); // tai san luc ranh, khong tranh bang thong voi man dau
    const mo = async () => {
      const html = await layFileChucMung();
      if (html) setUrl(URL.createObjectURL(new Blob([html], { type: "text/html" })));
    };
    window.addEventListener(SU_KIEN_CHUC_MUNG_GIAI_TRINH, mo);
    return () => {
      clearTimeout(t);
      window.removeEventListener(SU_KIEN_CHUC_MUNG_GIAI_TRINH, mo);
    };
  }, []);

  const dong = () =>
    setUrl((u) => {
      if (u) URL.revokeObjectURL(u);
      return null;
    });

  useEffect(() => {
    if (!url) return;
    const phim = (e: KeyboardEvent) => e.key === "Escape" && dong();
    window.addEventListener("keydown", phim);
    const hetGio = setTimeout(dong, 20_000); // phong file loi / khong phat duoc video
    return () => {
      window.removeEventListener("keydown", phim);
      clearTimeout(hetGio);
    };
  }, [url]);

  const khiTai = () => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    doc.addEventListener("keydown", (e) => e.key === "Escape" && setTimeout(dong, 50));
    // v1.746: file ban "tu chay" tu phat khi mo (nut "#esc" da hien) -> khong bam lai (bam se phat lai tu dau); file cu -> bam "#play".
    const esc0 = doc.querySelector("#esc") as HTMLElement | null;
    if (!esc0 || esc0.hidden) (doc.querySelector("#play") as HTMLButtonElement | null)?.click();
    // Theo doi nut "#esc" cua file: hien = dang chay, an lai = chay xong / nguoi dung dung -> dong popup.
    let daChay = false;
    const theoDoi = setInterval(() => {
      const esc = doc.querySelector("#esc") as HTMLElement | null;
      if (!esc) return;
      if (!esc.hidden) daChay = true;
      else if (daChay) {
        clearInterval(theoDoi);
        setTimeout(dong, 250);
      }
    }, 200);
    setTimeout(() => clearInterval(theoDoi), 20_000);
  };

  if (!url) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr("Chúc mừng giải trình xong")}
      className="fixed inset-0 z-[1000] bg-[#1a1327]"
    >
      {/* v1.745: phu 100% man hinh (chu he thong) - truoc 96% x 94% co vien mo. */}
      <div className="relative h-full w-full overflow-hidden">
        <iframe
          ref={iframeRef}
          src={url}
          title={tr("Chúc mừng giải trình xong")}
          sandbox="allow-scripts allow-same-origin"
          className="h-full w-full border-0"
          onLoad={khiTai}
        />
        <button
          onClick={dong}
          className="absolute left-3 top-3 rounded-full bg-white/85 px-4 py-1.5 text-sm font-semibold text-[#1d1d1f] shadow backdrop-blur hover:bg-white"
        >
          {tr("Đóng")}
        </button>
      </div>
    </div>
  );
}
