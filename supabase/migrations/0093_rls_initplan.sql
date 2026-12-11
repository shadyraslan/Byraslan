-- ============ 0093 سرعة: قواعد الصلاحية بتتحسب مرة واحدة في الاستعلام مش مع كل صف ============
-- is_staff() و has_perm('x') في قواعد RLS كانوا بيتنادوا لكل صف (نسخة الكاشير كانت بتاخد ~٣ ثواني وبتقع أحيانًا).
-- (select is_staff()) / (select has_perm('x')) بيتحسبوا مرة واحدة. نفس المعنى بالظبط — alter policy بس، من غير مسح.
do $$ declare r record; q text; c text; begin
for r in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
  q := r.qual; c := r.with_check;
  if q = 'is_staff()' then q := '(select is_staff())';
  elsif q ~ '^has_perm\(''[^'']+''::text\)$' then q := '(select ' || q || ')'; else q := null; end if;
  if c = 'is_staff()' then c := '(select is_staff())';
  elsif c ~ '^has_perm\(''[^'']+''::text\)$' then c := '(select ' || c || ')'; else c := null; end if;
  if q is not null then execute format('alter policy %I on %I.%I using (%s)', r.policyname, r.schemaname, r.tablename, q); end if;
  if c is not null then execute format('alter policy %I on %I.%I with check (%s)', r.policyname, r.schemaname, r.tablename, c); end if;
end loop;
end $$;
