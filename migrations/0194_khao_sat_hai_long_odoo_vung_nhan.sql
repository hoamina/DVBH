-- Them "vung" (= ts_zone_id Odoo, "MB1".."MN3") + "nhan" ("KRF"/"B2B", tu is_partner_case) vao
-- case_khao_sat_hai_long_odoo (migration 0156) - pipeline auto-qs gui kem 2 field nay trong cung 1
-- lan RPC doc khao sat (khong ton them truy van). Dung cho POST /api/partner/muc-tieu/bao-hanh muc
-- 1 ("Hai long khach hang bao hanh tai nha" theo vung, chi ca KRF) - GROUP BY vung, nhan truc tiep
-- tren bang nay, khong can join case_dvbh/bang khu vuc.
ALTER TABLE case_khao_sat_hai_long_odoo ADD COLUMN vung TEXT;
ALTER TABLE case_khao_sat_hai_long_odoo ADD COLUMN nhan TEXT;
