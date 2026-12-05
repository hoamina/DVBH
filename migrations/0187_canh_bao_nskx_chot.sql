-- So chot chi tieu "NSKX tồn ≥1 ngày" (Cảnh báo tồn Cấp 1 · TP DVBH) - 2026-12-05, chu he thong: "Báo cáo tồn cấp Trưởng phòng bổ sung giải
-- trình tồn NSKX 2 lần 1 ngày từ 12h và 17h30" + "Gửi báo cáo bổ sung tự động trên nhóm Telegram 12h + 17h về tồn NSKX". Chot: chi CHOT SO 2 lan
-- (giai trinh 1 lan/ngay la du; 17h30 cong don tu sang). NSKX = dieu kien QL NSKX (lib/nskxDatLoi.ts DK_NSKX).
-- moc: '08h00' (tap ca chot sang = baseline, dung lam lich su theo ngay), '12h00', '17h30'. theo_kv = JSON { khu_vuc: {can, gt, kt, con} }.
-- pham_vi = hau to bang cua pham vi (lib/phamVi.ts hauToPhamVi) - 1 bang chung (khong nam trong BANG_THEO_PHAM_VI), doc/ghi qua dbGoc.
CREATE TABLE IF NOT EXISTS canh_bao_nskx_chot (
    pham_vi   TEXT NOT NULL,
    ngay      TEXT NOT NULL,
    moc       TEXT NOT NULL,
    can       INTEGER NOT NULL,
    vip       INTEGER NOT NULL DEFAULT 0,
    svip      INTEGER NOT NULL DEFAULT 0,
    da_gt     INTEGER NOT NULL DEFAULT 0,
    ket_thuc  INTEGER NOT NULL DEFAULT 0,
    con       INTEGER NOT NULL DEFAULT 0,
    theo_kv   TEXT NOT NULL DEFAULT '{}',
    chot_luc  TEXT NOT NULL,
    PRIMARY KEY (pham_vi, ngay, moc)
);
