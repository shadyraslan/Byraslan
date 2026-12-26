-- 0171 (شادي ٢٦ ديسمبر): الراحة المرنة من غير ما المدير يحدد كل أسبوع. الأسبوع من السبت للجمعة.
-- الموظف يختار يوم راحته من التطبيق («يوم راحتي»: my_rest_week / my_rest_pick — الأسبوع ده أو الجاي، يقدر يغيّره لحد ما ييجي اليوم).
-- لو ما اختارش: flex_rest_auto (cron 'flex-rest-auto' كل ليلة ١٢:٢٠ ص القاهرة، آخر ١٤ يوم) يحط أول يوم ما حضرش فيه في الأسبوع
-- (مش يوم شركة ولا إجازة متوافق عليها ولا عليه وردية) راحة: shift_plans off, note 'راحة مرنة', auto = true. أي غياب بعده = غياب.
-- اتشغّل على ديسمبر (من أول حضور لكل موظف = calc_start): ١٨ موظف خدوا راحة أوتوماتيك بين ٢٢ و٢٥ ديسمبر.
-- النص الكامل للدوال اتطبّق من الأداة؛ اقرأه من الداتابيز (pg_get_functiondef). 0172: بطّل تذكير يوم ٢٥ «حدد أيام الراحة للشهر الجاي».
alter table shift_plans add column if not exists auto boolean not null default false;
create or replace function public.week_sat(d date) returns date language sql immutable as $$ select d - ((extract(dow from d)::int + 1) % 7) $$;
