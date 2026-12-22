-- 0139 (شادي ٢٢ ديسمبر): بعد ٩ ساعات من الحضور (ساعات اليوم + الراحة):
-- • كل الناس: كارت في التطبيق + رسايل «ورديتك خلصت: انصرف ولا شغال وقت إضافي؟» (عند ٩ ساعات، +١٥، +٣٠ دقيقة).
-- • اللي شغال من البيت (حضر من مكان متسجّل ليه أو «من أي مكان»): لو ما ردّش بعد آخر رسالة بـ ١٥ دقيقة → انصراف أوتوماتيك محسوب ٩ ساعات.
-- • اللي في المكان: يفضل مفتوح وهدير تتبلّغ (الخروج من المكان بيقفله لوحده).
-- • أي حد عدّى ١٢ بالليل وما ردّش → انصراف أوتوماتيك محسوب ٩ ساعات (من ساعة الحضور).
-- • اللي اختار «وقت إضافي» وعدّى ١٢ بالليل → انصراف الساعة ١٢ وهدير تأكد الإضافي.
create table if not exists att_end_prompts (
  att_id bigint primary key references attendance(id),
  user_id uuid not null references profiles(id),
  sent int not null default 0,
  last_sent timestamptz,
  answer text check (answer in ('out', 'overtime')),
  answered_at timestamptz,
  hr_told boolean not null default false
);
alter table att_end_prompts enable row level security;

create or replace function att_day_minutes() returns int language sql stable set search_path = public as $$
  select coalesce((select ((value->>'day_hours')::numeric * 60 + coalesce((value->>'break_min')::numeric, 0))::int from settings where key = 'hr.payroll'), 540)
$$;

create or replace function att_is_remote(c attendance) returns boolean language sql stable set search_path = public as $$
  -- حضر من مكان متسجّل ليه (البيت) أو مسموح له من أي مكان
  select c.place_id is not null or exists (select 1 from employee_attendance a where a.user_id = c.user_id and a.free_place)
$$;

create or replace function my_shift_end()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c attendance := open_checkin(auth.uid()); e att_end_prompts; due timestamptz;
begin
  if c.id is null then return jsonb_build_object('due', false); end if;
  due := c.at + make_interval(mins => att_day_minutes());
  if now() < due then return jsonb_build_object('due', false, 'at', due); end if;
  select * into e from att_end_prompts where att_id = c.id;
  return jsonb_build_object('due', true, 'at', due, 'answer', e.answer, 'remote', att_is_remote(c),
    'auto_at', case when e.answer is null and att_is_remote(c) then due + interval '45 minutes' end);
end $$;

create or replace function shift_end_answer(p_answer text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c attendance := open_checkin(auth.uid());
begin
  if p_answer not in ('out', 'overtime') then raise exception 'اختيار غلط'; end if;
  if c.id is null then raise exception 'مفيش حضور مفتوح'; end if;
  insert into att_end_prompts (att_id, user_id, answer, answered_at) values (c.id, c.user_id, p_answer, now())
    on conflict (att_id) do update set answer = excluded.answer, answered_at = now();
  return my_shift_end();
end $$;
revoke all on function my_shift_end(), shift_end_answer(text) from public, anon;
grant execute on function my_shift_end(), shift_end_answer(text) to authenticated;

create or replace function att_end_tick()
returns int language plpgsql security definer set search_path = public as $$
declare r record; e att_end_prompts; due timestamptz; n int := 0; v_today date := (now() at time zone 'Africa/Cairo')::date;
        hr uuid[] := array(select p.id from profiles p where p.active and p.name = 'هدير ابراهيم');
        v_out timestamptz; v_name text;
begin
  for r in select c.* from attendance c where c.kind = 'in' and c.status <> 'rejected' and c.at > now() - interval '30 hours'
            and not exists (select 1 from attendance o where o.user_id = c.user_id and o.kind = 'out' and o.status <> 'rejected' and o.at > c.at)
            and not exists (select 1 from attendance i where i.user_id = c.user_id and i.kind = 'in' and i.status <> 'rejected' and i.at > c.at)
  loop
    due := r.at + make_interval(mins => att_day_minutes());
    continue when now() < due;
    select * into e from att_end_prompts where att_id = r.id;
    if not found then insert into att_end_prompts (att_id, user_id) values (r.id, r.user_id) returning * into e; end if;
    select name into v_name from profiles where id = r.user_id;

    -- عدّى ١٢ بالليل
    if (now() at time zone 'Africa/Cairo')::date > (r.at at time zone 'Africa/Cairo')::date then
      if e.answer is null then v_out := least(due, now());
      elsif e.answer = 'overtime' then v_out := ((r.at at time zone 'Africa/Cairo')::date + 1)::timestamp at time zone 'Africa/Cairo';
      else v_out := least(due, now()); end if;
      v_out := greatest(v_out, r.at);
      insert into attendance (user_id, kind, at, status, flags)
        values (r.user_id, 'out', v_out, 'ok', array[case when e.answer = 'overtime' then 'انصراف ١٢ بالليل — وقت إضافي محتاج تأكيد' else 'انصراف أوتوماتيك — ما ردّش (محسوب ٩ ساعات)' end]);
      perform staff_note(r.user_id, 'اتسجّلك انصراف', format('يوم %s اتقفل الساعة %s.', to_char(r.at at time zone 'Africa/Cairo', 'DD/MM'), t12ar((v_out at time zone 'Africa/Cairo')::time)));
      if e.answer = 'overtime' then
        perform staff_note(h, 'وقت إضافي محتاج تأكيد', format('%s قال إنه شغال وقت إضافي يوم %s، واتقفل يومه الساعة ١٢ بالليل (حوالي %s ساعة بعد الوردية). أكّد أو ارفض.',
          v_name, to_char(r.at at time zone 'Africa/Cairo', 'DD/MM'), round(extract(epoch from (v_out - due)) / 3600.0, 1))) from unnest(hr) h;
      end if;
      n := n + 1; continue;
    end if;

    if e.answer is not null then continue; end if;
    -- الرسايل: عند ٩ ساعات و+١٥ و+٣٠
    if e.sent < 3 and now() >= due + make_interval(mins => 15 * e.sent) then
      update att_end_prompts set sent = sent + 1, last_sent = now() where att_id = r.id;
      perform staff_note(r.user_id, '⏰ ورديتك خلصت', case when att_is_remote(r)
        then 'عدّى ٩ ساعات من حضورك. افتح التطبيق: «انصرف» ولا «شغال وقت إضافي»؟ لو ما ردّتش هيتسجّل انصرافك أوتوماتيك.'
        else 'عدّى ٩ ساعات من حضورك. افتح التطبيق: «انصرف» ولا «شغال وقت إضافي»؟' end);
      continue;
    end if;
    -- بعد آخر رسالة بـ ١٥ دقيقة
    if e.sent >= 3 and now() >= due + interval '45 minutes' then
      if att_is_remote(r) then
        insert into attendance (user_id, kind, at, status, flags) values (r.user_id, 'out', due, 'ok', array['انصراف أوتوماتيك — من البيت وما ردّش (محسوب ٩ ساعات)']);
        perform staff_note(r.user_id, 'اتسجّلك انصراف أوتوماتيك', format('ما ردّتش على رسايل نهاية الوردية، فاتسجّل انصرافك الساعة %s (٩ ساعات من حضورك).', t12ar((due at time zone 'Africa/Cairo')::time)));
        n := n + 1;
      elsif not e.hr_told then
        update att_end_prompts set hr_told = true where att_id = r.id;
        perform staff_note(h, 'ورديته خلصت ولسه ما قفلش', format('%s عدّى ٩ ساعات من حضوره (%s) ولسه في المكان وما ردّش.', v_name, t12ar((r.at at time zone 'Africa/Cairo')::time))) from unnest(hr) h;
      end if;
    end if;
  end loop;
  return n;
end $$;
revoke all on function att_end_tick() from public, anon, authenticated;
select cron.schedule('att-end-tick', '*/5 * * * *', 'select public.att_end_tick()');
