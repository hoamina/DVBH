-- Chu he thong chot (2026-12-11): pipeline Odoo gui kem "ngay_dong_ca" (thoi_gian_hoan_thanh cua
-- case tai thoi diem Odoo gui) ngay trong payload /khao-sat-odoo, de khoi "hai_long" cua
-- GET /api/partner/muc-tieu/bao-hanh KHONG can JOIN case_hieu_luc nua (tranh hoi them du lieu tu
-- bang/nguon khac - cung tinh than voi cot vung/nhan migration 0194).
ALTER TABLE case_khao_sat_hai_long_odoo ADD COLUMN ngay_dong_ca TEXT;  -- gio VN "YYYY-MM-DD HH:MM:SS", tu pipeline
