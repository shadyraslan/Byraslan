-- 0131: صفحة «الموظف» في تطبيق المؤسس كانت بتفتح من غير رقم الموظف: الكاشير وأيام الحضور يرجّعوا id
do $$ declare d text := pg_get_functiondef('public.founder_insights(integer)'::regprocedure);
  a1 text := $q$select p.name, count(*) n, sum(s.total) v from sales s join profiles p on p.id = s.cashier$q$;
  a2 text := $q$group by p.name order by sum(s.total) desc limit 10) z)$q$;
  b1 text := $q$select p.name, count(distinct (a.at at time zone 'Africa/Cairo')::date) days$q$;
  b2 text := $q$group by p.name order by 2 desc limit 15) z)$q$;
begin
  if position(a1 in d) = 0 or position(a2 in d) = 0 or position(b1 in d) = 0 or position(b2 in d) = 0 then raise exception 'founder_insights changed'; end if;
  d := replace(d, a1, $q$select p.id, p.name, count(*) n, sum(s.total) v from sales s join profiles p on p.id = s.cashier$q$);
  d := replace(d, a2, $q$group by p.id, p.name order by sum(s.total) desc limit 10) z)$q$);
  d := replace(d, b1, $q$select p.id, p.name, count(distinct (a.at at time zone 'Africa/Cairo')::date) days$q$);
  d := replace(d, b2, $q$group by p.id, p.name order by 3 desc limit 15) z)$q$);
  execute d;
end $$;
