-- v1.701 (2026-12-03, chu he thong "QL NSKX cũng bổ sung logic nếu có chữ NSKX trong tên kh"): ca NSKX = doi tac NSKX / [NSKX] HOAC ten KH
-- co "nskx" (lib/nskxDatLoi.ts DK_NSKX). Chi muc MOT PHAN chi gom ca co "nskx" trong ten KH - GET /ql-nskx/thang (khong co khoang ngay) doc thang
-- cac ca nay thay vi quet ca bang case_dvbh. Bieu thuc WHERE phai GIONG HET dieu kien trong truy van (khach_hang LIKE '%nskx%').
-- Chi them chi muc (khong doi bang / du lieu).
CREATE INDEX IF NOT EXISTS idx_case_kh_nskx ON case_dvbh (thoi_gian_cskh_tiep_nhan) WHERE khach_hang LIKE '%nskx%';
