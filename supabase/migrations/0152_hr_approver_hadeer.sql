-- 0152 (شادي ٢٣ ديسمبر): أي طلب إجازة/سلفة بيوصل مرحلة الموارد البشرية بيروح لهدير بس (أو المالك).
-- طلب هدير نفسها بيروح للمالك (0151: مديرها المباشر المالك).
insert into settings (key, value) select 'hr.approver', to_jsonb(id::text) from profiles where name = 'هدير ابراهيم' and deleted_at is null limit 1
  on conflict (key) do update set value = excluded.value;

create or replace function public.hr_approver() returns uuid language sql stable security definer set search_path to 'public' as $$
  select nullif(value #>> '{}', '')::uuid from settings where key = 'hr.approver'
$$;
grant execute on function public.hr_approver() to authenticated;

do $$ declare d text := pg_get_functiondef('public.decide_leave(bigint,boolean,text)'::regprocedure);
  o text := $q$  if r.stage = 'owner' and not is_owner() then raise exception 'الطلب ده بيروح للمالك بس'; end if;$q$;
begin
  if position(o in d) = 0 then raise exception 'decide_leave changed'; end if;
  execute replace(d, o, o || E'\n' || $q$  if r.stage = 'hr' and not is_owner() and hr_approver() is not null and auth.uid() is distinct from hr_approver() then raise exception 'طلبات الإجازات والسلف بتروح لمسؤولة الموارد البشرية بس'; end if;$q$);
end $$;

do $$ declare d text := pg_get_functiondef('public.my_approvals()'::regprocedure);
  o text := $q$(r.stage = 'hr' or (r.stage = 'owner' and is_owner()))$q$;
begin
  if position(o in d) = 0 then raise exception 'my_approvals changed'; end if;
  execute replace(d, o, $q$((r.stage = 'hr' and (is_owner() or hr_approver() is null or auth.uid() = hr_approver())) or (r.stage = 'owner' and is_owner()))$q$);
end $$;
