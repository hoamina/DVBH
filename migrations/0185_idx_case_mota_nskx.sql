-- v1.704 (2026-12-03, chu he thong "Có, thêm mô tả"): ca NSKX (lib/nskxDatLoi.ts DK_NSKX) them dieu kien mo ta co "nskx" (vd "NSKX báo ca: ..." cua ca
-- doi tac KAROFI). Chi muc MOT PHAN cho GET /ql-nskx/thang (nhanh 3 UNION ALL, khong co khoang ngay) - bieu thuc WHERE giong het truy van.
CREATE INDEX IF NOT EXISTS idx_case_mota_nskx ON case_dvbh (thoi_gian_cskh_tiep_nhan) WHERE mo_ta_loi LIKE '%nskx%';
