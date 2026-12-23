-- 0159 (شادي ٢٣ ديسمبر — التحديث الإجباري): التطبيق القديم لما يلاقي نسخة إجبارية بينادي att_update_grace() → ساعة سماح
-- من الانصراف الأوتوماتيك بسبب فصل الموبايل (att_track.grace_until) لحد ما الموظف يسطّب النسخة الجديدة ويفتحها.
alter table att_track add column if not exists grace_until timestamptz;
create or replace function public.att_update_grace() returns void language sql security definer set search_path to 'public' as $$
  update att_track set grace_until = now() + interval '60 minutes' where user_id = auth.uid() and (grace_until is null or grace_until < now() + interval '30 minutes')
$$;
grant execute on function public.att_update_grace() to authenticated;
-- att_away_tick: الشرطين «and t.pings >= 3» بقوا كمان «and (t.grace_until is null or t.grace_until < now())»
