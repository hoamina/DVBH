-- Khao sat hai long rieng tu Odoo (pipeline auto-qs ocrm/survey.py, cua so 90 ngay doc lap voi
-- cua so -3/+1 ngay cua case) - TACH KHOI cot "khao_sat_odoo" hien co (migration 0155, ghi boi
-- import case thuong qua ratchet.ts OPTIONAL_FIELDS/ODOO_BO_SUNG_FIELDS, GIU NGUYEN khong dung toi).
-- Khao sat co the xay ra nhieu ngay sau khi case da dong (luc do case khong doi gi khac nua) nen can
-- 1 duong ghi rieng (POST /api/external-import/khao-sat-odoo) khong phai gui lai ca case.
-- Moi case chi giu 1 ban khao sat MOI NHAT (khong phai lich su) - "ngay" rieng de so sanh
-- ngay_cap_nhat_odoo luc UPDATE, tranh ghi de bang ban cu hon (dong goi muon/ban tin lap).
ALTER TABLE case_dvbh ADD COLUMN khao_sat_hai_long_odoo TEXT;       -- JSON {cuoc_goi, hai_long, ly_do, ghi_chu}
ALTER TABLE case_dvbh ADD COLUMN khao_sat_hai_long_odoo_ngay TEXT;  -- ngay_cap_nhat_odoo cua ban dang luu, gio VN "YYYY-MM-DD HH:MM:SS"
