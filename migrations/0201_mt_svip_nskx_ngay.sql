-- Khoi "svip_nskx" cua cong App Muc tieu (chi so NSKX-MK2027-23 "Tỷ lệ đạt VIP, SVIP ca của NSKX", Giam doc chot 16/12/2026).
-- Ca NSKX (DK_NSKX cua QL NSKX, chi VN), tinh KPI, da hoan thanh, khong luu tru / huy, gio xu ly 0..8760 (gio lich lien tuc CSKH tiep nhan -> hoan thanh).
-- Gom theo NGAY HOAN THANH; chot cung lan voi cac bang mt_*_ngay khac (lib/mucTieu.ts chotMucTieuThang).
CREATE TABLE mt_svip_nskx_ngay (
    ngay             TEXT NOT NULL,
    khu_vuc          TEXT NOT NULL,
    tinh             TEXT NOT NULL,
    ktv              TEXT NOT NULL,
    loai             TEXT NOT NULL,   -- 'svip' | 'vip'
    khung_tiep_nhan  TEXT NOT NULL,   -- 'truoc_16h' | 'tu_16h' (gio CSKH tiep nhan)
    tong             INTEGER NOT NULL DEFAULT 0,
    dat              INTEGER NOT NULL DEFAULT 0,
    g_duoi_4         INTEGER NOT NULL DEFAULT 0,
    g_4_6            INTEGER NOT NULL DEFAULT 0,
    g_6_8            INTEGER NOT NULL DEFAULT 0,
    g_8_12           INTEGER NOT NULL DEFAULT 0,
    g_12_24          INTEGER NOT NULL DEFAULT 0,
    g_tren_24        INTEGER NOT NULL DEFAULT 0,
    tong_gio         REAL NOT NULL DEFAULT 0
);
CREATE INDEX idx_mt_svip_nskx_ngay ON mt_svip_nskx_ngay (ngay);

-- Phien ban cach chot cua thang: 2 = co khoi svip_nskx. Thang da chot ban cu (1) duoc chotThangThieu() tinh lai 1 lan khi cong duoc goi.
ALTER TABLE mt_chot_thang ADD COLUMN ban INTEGER NOT NULL DEFAULT 1;
