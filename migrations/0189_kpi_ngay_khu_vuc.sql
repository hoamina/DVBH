-- So KPI chot theo NGAY x KHU VUC x NHOM CA (2026-12-05, chu he thong): "tôi cần 1 API để bên hệ thống của giám đốc gọi và kéo tất cả các thông tin
-- báo cáo này" - chot 0 gio moi ngay, chi so lieu theo khu vuc (khong danh sach chi tiet), co luy ke thang + so tung ngay.
-- Ghi boi lib/kpiNgay.ts chotKpiThang() (cron 0h VN tinh lai CA THANG dang chay - so hom truoc duoc bu du khi import sau 15h ve muon).
-- Doc boi GET /api/muc-tieu/kpi (routes/mucTieu.ts). Chi luu TU SO / MAU SO (cong duoc qua ngay / khu vuc), ty le tinh luc doc.
-- Moc ngay: ca dong (24h, SLA, RTAT) theo ngay hoan thanh; hen 120' theo ngay CSKH tiep nhan; khieu nai theo ngay ket thuc khieu nai.
CREATE TABLE kpi_ngay_khu_vuc (
    ngay            TEXT NOT NULL,
    khu_vuc         TEXT NOT NULL,
    nhom_ca         TEXT NOT NULL,
    ca_dong         INTEGER NOT NULL DEFAULT 0,
    d24_cu          INTEGER NOT NULL DEFAULT 0,
    m24_cu          INTEGER NOT NULL DEFAULT 0,
    d24_moi         INTEGER NOT NULL DEFAULT 0,
    m24_moi         INTEGER NOT NULL DEFAULT 0,
    sla_ok_cu       INTEGER NOT NULL DEFAULT 0,
    sla_tinh_cu     INTEGER NOT NULL DEFAULT 0,
    sla_ok_moi      INTEGER NOT NULL DEFAULT 0,
    sla_tinh_moi    INTEGER NOT NULL DEFAULT 0,
    gio_cu          REAL NOT NULL DEFAULT 0,
    co_gio_cu       INTEGER NOT NULL DEFAULT 0,
    gio_moi         REAL NOT NULL DEFAULT 0,
    co_gio_moi      INTEGER NOT NULL DEFAULT 0,
    tiep_nhan       INTEGER NOT NULL DEFAULT 0,
    nghi_ngo_120p   INTEGER NOT NULL DEFAULT 0,
    goi_hen_120p    INTEGER NOT NULL DEFAULT 0,
    kn_ket_thuc     INTEGER NOT NULL DEFAULT 0,
    kn_xong_48h     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ngay, khu_vuc, nhom_ca)
);

-- 1 dong / thang: lan chot gan nhat + so ton chot 08:00 gan nhat (JSON theo khu vuc) de API tra kem.
CREATE TABLE kpi_chot_thang (
    thang           TEXT PRIMARY KEY,
    chot_luc        TEXT NOT NULL,
    den_ngay        TEXT NOT NULL,
    ton_json        TEXT
);
