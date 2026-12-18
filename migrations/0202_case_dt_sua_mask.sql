-- 2026-12-18 (chủ hệ thống: "khi import ca sửa doanh thu, nếu người dùng để trống => thì ko sửa để dữ liệu theo mặc định của ca đó").
-- Trước: có dòng case_dt_sua = cả 3 cột dt_* bị khoá trước import CRM, kể cả cột người dùng để trống khi import Excel.
-- Nay khoá THEO TỪNG CỘT: sua_mask bit 1 = dt_san_pham, 2 = dt_linh_kien, 4 = dt_dich_vu. Dòng cũ = 7 (giữ nguyên hành vi cũ).
-- ADD COLUMN (an toàn, không tạo lại bảng).
ALTER TABLE case_dt_sua ADD COLUMN sua_mask INTEGER NOT NULL DEFAULT 7;
