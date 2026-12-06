-- Nhom Telegram rieng cho bao cao NSKX (2026-12-06, chu he thong: "gui rieng no vao 1 nhom telegram moi, tach khoi nhom
-- bc ket qua giai trinh cu de do roi"; "vip cung gui o nhom nskx luon").
-- Tin NSKX 12:00 / 17:30 + tin VIP/S.VIP ton >=24h (12:00 / 17:30) gui vao quoc_gia.telegram_chat_id_nskx;
-- trong = gui vao nhom cu telegram_chat_id (lib/telegram.ts nhomTelegramNskxCuaPhamVi). Anh 08:00 / 17:30 van o nhom cu.
ALTER TABLE quoc_gia ADD COLUMN telegram_chat_id_nskx TEXT;
UPDATE quoc_gia SET telegram_chat_id_nskx = '-5275614721' WHERE ma = 'VN';
