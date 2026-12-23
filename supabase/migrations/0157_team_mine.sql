-- 0157 (شكوى عمر ٢٣ ديسمبر): «فريقي» في تطبيق الموظفين كانت بتعرض كل الموظفين لأي حد معاه صلاحية الموارد البشرية كأنه مديرهم المباشر.
-- دلوقتي كل سطر عليه mine = انت مديره المباشر؛ التطبيق بيعرض فريقك بس، و«كل الموظفين» تبويب لوحده لأصحاب الصلاحية.
do $$ declare d text := pg_get_functiondef('public.team_summary(date)'::regprocedure);
begin
  if position($q$select p.id, p.name, p.job, p.home_loc from profiles p$q$ in d) = 0 then raise exception 'team_summary changed'; end if;
  d := replace(d, $q$select p.id, p.name, p.job, p.home_loc from profiles p$q$, $q$select p.id, p.name, p.job, p.home_loc, coalesce(ep.manager_id = auth.uid(), false) mine from profiles p$q$);
  d := replace(d, $q$order by p.name loop$q$, $q$order by coalesce(ep.manager_id = auth.uid(), false) desc, p.name loop$q$);
  d := replace(d, $q$out := out || jsonb_build_object('id', r.id, 'name', r.name,$q$, $q$out := out || jsonb_build_object('id', r.id, 'mine', r.mine, 'name', r.name,$q$);
  d := replace(d, $q$'is_manager', jsonb_array_length(out) > 0,$q$, $q$'is_manager', exists (select 1 from jsonb_array_elements(out) x where (x->>'mine')::boolean), 'all', all_,$q$);
  if position('''mine'', r.mine' in d) = 0 or position('''all'', all_' in d) = 0 then raise exception 'team_summary patch failed'; end if;
  execute d;
end $$;
