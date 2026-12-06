-- Cong tra so cho App Muc tieu (2026-12-06, mau cua tro ly Giam doc "LUOT 3"): GET /api/partner/muc-tieu/bao-hanh?tu=&den=.
-- Thay 2 bang cua v1.731 (kpi_ngay_khu_vuc / kpi_chot_thang - cong /api/muc-tieu/kpi chua ai dung, chu he thong chon "Go, chi giu cong moi").
-- 2 bang cu khong bi bang nao tham chieu FK -> DROP an toan.
DROP TABLE IF EXISTS kpi_ngay_khu_vuc;
DROP TABLE IF EXISTS kpi_chot_thang;

-- Ca VN, khong luu tru / huy, bo 3 khu vuc an khoi bao cao. nhan = 'B2B' (ma ca co chu T hoac doi tac co B2B) | 'KRF' (con lai).
-- Chi luu SO DEM (tu so / mau so), cach tinh MOI (SLA / 24h / RTAT khong loai tru). Tinh lai ca thang moi dem 0h (lib/mucTieu.ts).

-- (1) kpi: ca dong theo ngay hoan thanh x vung x nganh x nhan.
CREATE TABLE mt_kpi_ngay (
    ngay            TEXT NOT NULL,
    khu_vuc         TEXT NOT NULL,
    nganh           TEXT NOT NULL,
    nhan            TEXT NOT NULL,
    ca_dong         INTEGER NOT NULL DEFAULT 0,
    sla_dat         INTEGER NOT NULL DEFAULT 0,
    sla_tinh        INTEGER NOT NULL DEFAULT 0,
    d24_dat         INTEGER NOT NULL DEFAULT 0,
    d24_tinh        INTEGER NOT NULL DEFAULT 0,
    rtat_tong_gio   REAL NOT NULL DEFAULT 0,
    rtat_so_ca      INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ngay, khu_vuc, nganh, nhan)
);

-- (2) hen_120: ca tiep nhan theo ngay CSKH tiep nhan x vung x nhan.
CREATE TABLE mt_hen120_ngay (
    ngay            TEXT NOT NULL,
    khu_vuc         TEXT NOT NULL,
    nhan            TEXT NOT NULL,
    tiep_nhan       INTEGER NOT NULL DEFAULT 0,
    ktv_chu_dong    INTEGER NOT NULL DEFAULT 0,
    da_goi_hen      INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ngay, khu_vuc, nhan)
);

-- (3) ktv_chu_dong: nhu (2) nhung theo tung KTV (chuoi ky_thuat_vien goc "(ma) Ten").
CREATE TABLE mt_ktv_ngay (
    ngay            TEXT NOT NULL,
    ky_thuat_vien   TEXT NOT NULL,
    khu_vuc         TEXT NOT NULL,
    nhan            TEXT NOT NULL,
    tiep_nhan       INTEGER NOT NULL DEFAULT 0,
    ktv_chu_dong    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ngay, ky_thuat_vien, khu_vuc, nhan)
);

-- Lan chot gan nhat moi thang.
CREATE TABLE mt_chot_thang (
    thang           TEXT PRIMARY KEY,
    chot_luc        TEXT NOT NULL,
    den_ngay        TEXT NOT NULL
);
