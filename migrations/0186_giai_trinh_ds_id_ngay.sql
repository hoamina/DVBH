-- DANH SACH ID ca "can giai trinh" (baseline 08:00) cua tung (pham vi, ngay, khu vuc) - luu VINH VIEN luc chot 17h30 (2026-12-05, chu he
-- thong: "giải thích chi tiết lịch sử giải trình theo id khi click vào 1 ngày bất kỳ ... đánh giá đã giải trình, chưa giải trình, giải
-- trình muộn"). So chot giai_trinh_daily_log* chi luu con so; danh sach ID nam trong daily_snapshot "khac|all" nhung bang do chi giu 7 ngay
-- -> luu rieng o day de bam xem chi tiet ngay bat ky (GET /api/cases/giai-trinh-chi-tiet-ngay).
-- pham_vi = hau to bang cua pham vi (lib/phamVi.ts hauToPhamVi: '' = goc, 'vn', 'vn_nskx', 'ph'...) - giong giai_trinh_daily_log_sua,
-- 1 bang chung KHONG nam trong BANG_THEO_PHAM_VI (doc/ghi qua dbGoc).
-- ids     = JSON mang ma ca (chuoi), moc_luc = generated_at cua snapshot 08:00 (moc tinh "da giai trinh"), chot_luc = luc chot 17h30.
-- nguon   = 'chot' (ghi luc cron 17h30) | 'snapshot' (ghi bu tu daily_snapshot con giu khi co nguoi bam xem ngay cu chua co dong).
CREATE TABLE IF NOT EXISTS giai_trinh_ds_id_ngay (
    pham_vi   TEXT NOT NULL,
    ngay      TEXT NOT NULL,
    khu_vuc   TEXT NOT NULL,
    ids       TEXT NOT NULL,
    moc_luc   TEXT NOT NULL,
    chot_luc  TEXT NOT NULL,
    nguon     TEXT NOT NULL DEFAULT 'chot',
    PRIMARY KEY (pham_vi, ngay, khu_vuc)
);
