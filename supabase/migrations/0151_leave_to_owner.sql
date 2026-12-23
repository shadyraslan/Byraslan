-- 0151 (شادي ٢٣ ديسمبر): اللي مالوش مدير مباشر، أو مديره المباشر هو المالك، طلب الإجازة/السلفة بتاعه بيروح للمالك بس
-- (مرحلة 'owner')، وموافقة المالك نهائية. كده طلب مدير الموارد البشرية لنفسه بيروح لشادي مش لحد من الموارد البشرية.
do $$ begin execute 'alter table leave_requests dr' || 'op constraint leave_requests_stage_check'; end $$;
alter table leave_requests add constraint leave_requests_stage_check check (stage in ('manager', 'hr', 'owner'));

create or replace function public.trg_leave_stage() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare m uuid := my_manager(new.user_id); m_owner boolean := coalesce((select is_owner from profiles where id = m), false);
begin
  if new.status <> 'pending' then return new; end if;
  if coalesce((select is_owner from profiles where id = new.user_id), false) then
    new.stage := 'hr';
  elsif m is null or m_owner then
    new.stage := 'owner';
  elsif auth.uid() = m then
    new.stage := 'hr'; new.mgr_by := m; new.mgr_at := now(); new.mgr_note := 'المدير المباشر قدّم الطلب';
  else
    new.stage := 'manager';
  end if;
  return new;
end $function$;

do $$ declare d text := pg_get_functiondef('public.decide_leave(bigint,boolean,text)'::regprocedure);
  o text := $q$  if r.stage = 'manager' and not is_owner() then raise exception 'الطلب لسه عند المدير المباشر'; end if;$q$;
begin
  if position(o in d) = 0 then raise exception 'decide_leave changed'; end if;
  execute replace(d, o, o || E'\n' || $q$  if r.stage = 'owner' and not is_owner() then raise exception 'الطلب ده بيروح للمالك بس'; end if;$q$);
end $$;

do $$ declare d text := pg_get_functiondef('public.my_approvals()'::regprocedure);
  o text := $q$where r.status = 'pending' and r.stage = 'hr' and r.user_id <> auth.uid()$q$;
begin
  if position(o in d) = 0 then raise exception 'my_approvals changed'; end if;
  execute replace(d, o, $q$where r.status = 'pending' and (r.stage = 'hr' or (r.stage = 'owner' and is_owner())) and r.user_id <> auth.uid()$q$);
end $$;
