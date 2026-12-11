-- Khao sat hai long rieng tu Odoo (pipeline auto-qs ocrm/survey.py, cua so 90 ngay doc lap voi
-- cua so -3/+1 ngay cua case) - TACH KHOI cot "khao_sat_odoo" hien co tren case_dvbh (migration
-- 0155, ghi boi import case thuong qua ratchet.ts OPTIONAL_FIELDS/ODOO_BO_SUNG_FIELDS, GIU NGUYEN
-- khong dung toi). Khao sat co the xay ra nhieu ngay sau khi case da dong (luc do case khong doi gi
-- khac nua) nen can 1 duong ghi rieng (POST /api/external-import/khao-sat-odoo) khong phai gui lai
-- ca case.
--
-- Bang phu 1-1 rieng, KHONG them cot vao case_dvbh (da 99 cot, ALTER TABLE ADD COLUMN bi tu choi
-- "too many columns on sqlite_altertab_case_dvbh" - xac nhan qua wrangler d1 migrations apply
-- 2026-12-11). Giong mau cac bang phu 1-1 khac cua he thong (case_lada...): khoa chinh = case_id,
-- KHONG FK toi case_dvbh (case_dvbh.id co the chua ton tai luc ghi, hoac bi xoa/archive sau).
-- Moi case chi giu 1 ban MOI NHAT (khong phai lich su) - "ngay_cap_nhat_odoo" rieng de so sanh luc
-- UPDATE/INSERT, tranh ghi de bang ban cu hon (dong goi muon/ban tin lap).
CREATE TABLE case_khao_sat_hai_long_odoo (
    case_id             TEXT PRIMARY KEY,   -- = case_dvbh.id (id/ID cua case tren Odoo)
    cuoc_goi            TEXT,
    hai_long            TEXT,
    ly_do               TEXT,
    ghi_chu             TEXT,
    ngay_cap_nhat_odoo  TEXT NOT NULL        -- gio VN local "YYYY-MM-DD HH:MM:SS", dung de dedup
);
