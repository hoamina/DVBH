/** Pham vi quoc gia cua 1 ly do ton (settings_ly_do.quoc_gia, migration 0199): "VN,ID" / "PH" ...; rong = moi nuoc. */
export function dsNuocLyDo(quocGia: string | null | undefined): string[] {
  return (quocGia ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

/** Ly do co duoc chon cho ca thuoc nuoc `nuoc` khong (ca chua co nuoc -> VN). */
export function lyDoApDungChoNuoc(row: { quoc_gia?: string | null }, nuoc: string | null | undefined): boolean {
  const ds = dsNuocLyDo(row.quoc_gia);
  return ds.length === 0 || ds.includes(nuoc || "VN");
}
