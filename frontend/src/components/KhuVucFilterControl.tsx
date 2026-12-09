import { useEffect, useState } from "react";
import { Select, type SelectOption } from "./ui/Select";
import { shortKhuVuc, soSanhNhom } from "../lib/khuVucShortLabel";
import { tr } from "../i18n/tr";
import { coNhomDvbh, useQuocGiaDangXem } from "../lib/phamVi";
import { QLDVBH_FILTER_VALUE } from "../constants";

/**
 * Bo loc "khu vuc" dung chung cho moi module (FilterBar + 6 module co Select khu_vuc rieng le).
 * "myAreas" = user.khu_vuc_phu_trach (co the rong, 1, hoac nhieu khu vuc). "options" giu NGUYEN
 * hinh dang/thu tu tung noi goi dang dung hom nay (phan tu DAU TIEN luon la lua chon "Tat ca khu
 * vuc" - "" hoac hang so ALL_KHU_VUC tuy noi goi) - component tu suy ra gia tri "tat ca" tu do,
 * khong hardcode, de tuong thich nguoc 100% voi backend/parseFilterParams hien co.
 *
 * - 0 hoac 1 khu vuc phu trach: Select don nhu cu (khong doi giao dien), chi khac la TU DONG chon
 *   san khu vuc cua ho ngay lan dau (thay vi mac dinh "Tat ca khu vuc") - giam tai du lieu phai tai
 *   cho vai tro khong bi gioi han server-side (Admin/Viewer/TBP...) nhung van xem duoc het neu can
 *   (chi can doi lai Select). Voi vai tro BI gioi han server-side (scopeByKhuVuc), day chi la UI ro
 *   rang hon - ket qua du lieu von da giong het nhau du co chon hay khong (backend luon AND them
 *   dieu kien scope rieng).
 * - 2+ khu vuc phu trach: hien danh sach "chip" CHI gom khu vuc cua rieng ho, bam de bat/tat tung
 *   khu vuc (mac dinh tat ca deu duoc chon = dung nhu hanh vi cu, khong loc gi them) + 1 nut phu de
 *   mo Select day du (xem het khu vuc he thong) cho ai can xem ngoai pham vi cua minh.
 */
export function KhuVucFilterControl({
  value,
  onChange,
  options,
  myAreas: myAreasGoc,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  myAreas: string[];
}) {
  // Nuoc khac VN (2026-11-12): khu vuc da gan la khu vuc VN -> khong hien chip / khong tu chon, chi Select khu vuc cua nuoc do.
  const qg = useQuocGiaDangXem();
  // VN (2026-11-13): nguoi xem ca VN + PH -> bo chip khu vuc PH (khong co trong options VN). Chi loc khi options da tai (>1),
  // tranh mat chip trong luc dang tai danh sach.
  const coTrongOptions = (a: string) => options.some((o) => (typeof o === "string" ? o : o.value) === a);
  const myAreas = coNhomDvbh(qg) ? (options.length > 1 ? myAreasGoc.filter(coTrongOptions) : myAreasGoc) : myAreasGoc.filter(coTrongOptions);
  const [showFullList, setShowFullList] = useState(false);
  const firstOption = options[0];
  const allValue = typeof firstOption === "string" ? firstOption : (firstOption?.value ?? "");
  // Rut gon nhan hien thi (khong doi "value") - ap dung 1 cho o day la phu het moi noi goi component
  // nay, xem lib/khuVucShortLabel.ts. Chi xu ly dang {value,label} - moi noi goi component nay deu
  // dung dang nay cho options khu_vuc (khong dung string thuan, xem cac callsite), nen KHONG dong
  // cham dang string de tranh rui ro lam value bien thanh nhan rut gon.
  // 2026-11-20: khu vuc theo thu tu co dinh (MB1-3, MN1-3, B2B, KDDV, SCVP...) - lua chon "Tat ca" (dau danh sach) giu tren cung.
  const shortOptions: SelectOption[] = options.map((o) => (typeof o === "string" ? o : { value: o.value, label: shortKhuVuc(o.label) }));
  if (shortOptions.length > 2) {
    const [dau, ...con] = shortOptions;
    const giaTri = (o: SelectOption) => (typeof o === "string" ? o : o.value);
    shortOptions.splice(0, shortOptions.length, dau, ...con.sort((a, b) => soSanhNhom(giaTri(a), giaTri(b))));
  }

  // Tu dong chon san khu vuc duy nhat cua ho ngay lan dau (chi khi dang o gia tri "Tat ca" mac
  // dinh) - chi ap dung cho truong hop CHINH XAC 1 khu vuc, vi 2+ khu vuc da co che do chip rieng
  // (chon san CA nhom, khong can ep ve 1 gia tri don). Chay 1 lan luc mount la du (khu_vuc_phu_trach
  // gan nhu khong doi trong 1 phien lam viec).
  useEffect(() => {
    if (myAreas.length === 1 && value === allValue) onChange(myAreas[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // v1.764 (loi 2026-12-09 "fix bug load data PH"): bo loc khu vuc luu tren trinh duyet con giu khu vuc KHONG con ton tai / ngoai
  // pham vi (vd "MM" truoc khi tach MM-KRF / MM-Brills / Sales team o v1.760) -> server tra 403 FORBIDDEN_KHU_VUC, Quan ly ton
  // bao "Khong tai duoc", chip cua nguoi dung deu trang. Danh sach options (/dashboard/filters) da theo pham vi nguoi xem, nen khi
  // da tai xong (co it nhat 1 khu vuc that) ma gia tri dang luu co phan tu khong co trong options -> bo phan tu do (het thi "Tat ca").
  const giaTriOptions = options.map((o) => (typeof o === "string" ? o : o.value));
  const daTaiOptions = giaTriOptions.some((v) => v !== allValue && v !== QLDVBH_FILTER_VALUE);
  const giaTriHopLe = (() => {
    if (!daTaiOptions || value === allValue || value === QLDVBH_FILTER_VALUE || giaTriOptions.includes(value)) return value;
    const conLai = value.split(",").map((v) => v.trim()).filter((v) => v && giaTriOptions.includes(v));
    return conLai.length ? conLai.join(",") : allValue;
  })();
  useEffect(() => {
    if (giaTriHopLe !== value) onChange(giaTriHopLe);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giaTriHopLe, value]);

  if (myAreas.length <= 1 || showFullList) {
    return (
      <div className="flex items-center gap-1.5">
        <Select value={value} onChange={onChange} options={shortOptions} />
        {myAreas.length > 1 && (
          <button
            type="button"
            onClick={() => setShowFullList(false)}
            className="text-xs text-[var(--ocean-600)] underline whitespace-nowrap"
          >
            {tr("← Khu vực của tôi")}</button>
        )}
      </div>
    );
  }

  const selected = value === allValue ? myAreas : myAreas.filter((a) => value.split(",").includes(a));

  function toggle(area: string) {
    const next = selected.includes(area) ? selected.filter((a) => a !== area) : [...selected, area];
    onChange(next.length === 0 || next.length === myAreas.length ? allValue : next.join(","));
  }

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-xs text-[var(--ink-400)]">{tr("Khu vực:")}</span>
      {myAreas.map((area) => {
        const active = selected.includes(area);
        return (
          <button
            key={area}
            type="button"
            onClick={() => toggle(area)}
            title={active ? tr("Bấm để bỏ chọn") : tr("Bấm để chọn")}
            className={`text-xs px-2 py-1 rounded-full border transition-colors ${
              active
                ? "bg-[var(--ocean-500)] text-white border-[var(--ocean-500)]"
                : "bg-white text-[var(--ink-400)] border-[var(--line)] hover:border-[var(--ocean-300)]"
            }`}
          >
            {shortKhuVuc(area)}
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => setShowFullList(true)}
        className="text-xs text-[var(--ocean-600)] underline whitespace-nowrap"
      >
        {tr("Xem tất cả khu vực hệ thống →")}</button>
    </div>
  );
}
