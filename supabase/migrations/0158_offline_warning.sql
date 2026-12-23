-- 0158 (٢٣ ديسمبر): قبل الانصراف الأوتوماتيك بسبب فصل الموبايل بـ١٠ دقايق، رسالة «افتح تطبيق الموظفين» (att_track.warned_at).
-- (اتطبّق على السيستم بنفس النص من الأداة؛ التعريف الكامل في att_away_tick)
alter table att_track add column if not exists warned_at timestamptz;
