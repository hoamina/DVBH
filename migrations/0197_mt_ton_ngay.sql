-- Ton theo khu vuc x nhan KRF/B2B, chot 08:00 moi ngay (v1.783, chu he thong 2026-12-11: "dong nhat hien thi tren app va api kéo ra phai giong nhau").
-- Ghi CUNG luc va tu CUNG du lieu voi so chot 08:00 cua Quan ly ton (lib/chotTon.ts chotNhom, pham vi VN):
--   dang_mo     = ca con ton luc 08:00 (= "Tổng tồn" chot 08:00)
--   ton_7_ngay  = tuoi >= 7 (= "Tồn trên 7 ngày")
--   ton_cap_ceo = ca Canh bao ton Cap 2 (gop 5 chi tieu, = the "CEO cần giải trình (cảnh báo cấp 2)")
-- Doc boi: web Quan ly ton (GET /api/cases/ton-theo-nhan) va cong App Muc tieu (khoi "ton" cua /api/partner/muc-tieu/bao-hanh).
CREATE TABLE mt_ton_ngay (
    ngay         TEXT NOT NULL,
    quoc_gia     TEXT NOT NULL,
    khu_vuc      TEXT NOT NULL,
    nhan         TEXT NOT NULL,
    dang_mo      INTEGER NOT NULL DEFAULT 0,
    ton_7_ngay   INTEGER NOT NULL DEFAULT 0,
    ton_cap_ceo  INTEGER NOT NULL DEFAULT 0,
    chot_luc     TEXT NOT NULL,
    PRIMARY KEY (ngay, quoc_gia, khu_vuc, nhan)
);
