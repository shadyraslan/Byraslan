-- 0161 (شادي ٢٣ ديسمبر): الطيار مش لازم ٩ ساعات — كل واحد ورديته بعدد ساعاتها (مثلاً كريم ٧ ساعات).
-- hourly_window: خطة اليوم (بداية/نهاية أو ساعات مرنة) ← ساعات الموظف المرنة ← ساعات قالب ورديته؛ المرنة بتبدأ من أول حضور.
create or replace function public.hourly_window(p_user uuid, p_day date, out s timestamptz, out e timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
declare pl shift_plans%rowtype; st time; cfg jsonb := (select value from settings where key = 'hr.payroll'); fx numeric; fi timestamptz;
begin
  select * into pl from shift_plans where user_id = p_user and day = p_day;
  fx := coalesce(pl.flex_hours, att_flex(p_user),
                 (select t.flex_hours from employee_attendance ea join shift_templates t on t.id = ea.template_id where ea.user_id = p_user and t.kind = 'flex'));
  select min(at) into fi from attendance where user_id = p_user and kind = 'in' and status <> 'rejected' and (at at time zone 'Africa/Cairo')::date = p_day;
  if pl.start_at is not null then
    s := (p_day + pl.start_at) at time zone 'Africa/Cairo';
  elsif fx is not null and fi is not null then
    s := fi;
  else
    s := (p_day + coalesce((select shift_start from employee_pay where user_id = p_user), '09:00')) at time zone 'Africa/Cairo';
  end if;
  st := (s at time zone 'Africa/Cairo')::time;
  e := case when pl.end_at is not null then (p_day + pl.end_at + case when pl.end_at <= st then interval '1 day' else interval '0' end) at time zone 'Africa/Cairo'
            when fx is not null then s + make_interval(mins => (fx * 60)::int)
            else s + make_interval(mins => (coalesce((cfg->>'day_hours')::numeric, 8) * 60 + coalesce((cfg->>'break_min')::numeric, 0))::int) end;
end $$;
