-- Khieu nai tu App Khieu nai (Worker "tiepnhan") - 2026-12-05, chu he thong chot:
--   "App khieu nai tu dong ban API neu ghi nhan 1 khieu nai lien quan den 1 ID CRM", "khieu nai co ID CRM lien ket thanh cong dong thi
--   phan hoi ket qua ve app dvbh, de app dvbh luon co ket qua khieu nai moi nhat => sau nay ban api sang cho giam doc".
-- 1 dong / 1 khieu nai (kn_id = id ben App Khieu nai). case_id = ID CRM lien ket (NULL = khieu nai chua / khong co ID CRM - van giu de
-- tong "Ty le xong trong 48h" khop so App Khieu nai hien). Chi luu truong trang thai / ket qua, KHONG luu ten / SDT khach.
-- Ghi boi: POST /api/partner/khieu-nai (App Khieu nai tu day), nut "Kiem tra voi App Khieu nai" (keo ca thang), mo chi tiet ca (keo theo ID CRM).
CREATE TABLE khieu_nai_ca (
    kn_id               TEXT PRIMARY KEY,
    case_id             TEXT,
    trang_thai          TEXT NOT NULL,
    ngay_tiep_nhan      TEXT,
    ngay_ket_thuc       TEXT,
    ngay_huy            TEXT,
    nguon               TEXT,
    nhom_yeu_cau        TEXT,
    nhom_van_de         TEXT,
    van_de_dau_vao      TEXT,
    muc_do              TEXT,
    ket_luan            TEXT,
    loi_nha_san_xuat    TEXT,
    loi_lap_dat         TEXT,
    loi_thai_do_ktv     TEXT,
    loi_quy_trinh_nskx  TEXT,
    danh_gia_ql         TEXT,
    gio_xu_ly_he_thong  REAL,
    ngay_thay_doi_kn    TEXT,
    dong_bo_luc         TEXT NOT NULL,
    dong_bo_boi         TEXT NOT NULL
);
CREATE INDEX idx_khieu_nai_ca_case ON khieu_nai_ca (case_id) WHERE case_id IS NOT NULL;
CREATE INDEX idx_khieu_nai_ca_ket_thuc ON khieu_nai_ca (ngay_ket_thuc);
CREATE INDEX idx_khieu_nai_ca_tiep_nhan ON khieu_nai_ca (ngay_tiep_nhan);
