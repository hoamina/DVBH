-- Migration 0192 (v1.736): index tra ma KTV theo email cho "KTV hien thi" (backend/src/lib/ktvHienThi.ts).
-- case_dvbh.ktv_trien_khai (Odoo) dang "Ten (email)" thuong KHONG co "(ma)" -> tim ma qua ktv_lien_he.gmail. Bieu thuc index phai
-- KHOP DUNG bieu thuc trong ktvHienThiSql() (lower(TRIM(gmail))) de moi lan tra chi doc 1 dong, khong quet ca danh ba.
-- Chi them index (khong doi bang, khong FK).
CREATE INDEX IF NOT EXISTS idx_ktv_lien_he_gmail_lower ON ktv_lien_he (lower(TRIM(gmail)));
