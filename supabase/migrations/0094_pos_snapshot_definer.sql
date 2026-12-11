-- ============ 0094 نسخة الكاشير أسرع: pos_snapshot بيشتغل بصلاحية الدالة (من غير قواعد RLS لكل صف) ============
-- الدالة بتتحقق بنفسها: صلاحية البيع + الفرع ضمن فروع الموظف (loc_ok). كانت بتاخد ثواني وبتقع أحيانًا (statement timeout ٨ ثواني).
do $$ declare d text; o text; begin
d := pg_get_functiondef('pos_snapshot(text)'::regprocedure); o := d;
d := replace(d, 'if not has_read(''pos.sell'') then raise exception ''محتاج صلاحية البيع''; end if;',
 'if not has_read(''pos.sell'') then raise exception ''محتاج صلاحية البيع''; end if;
  if not loc_ok(p_loc) then raise exception ''الفرع ده مش فرعك''; end if;');
if d = o then raise exception 'pos_snapshot patch did not match'; end if;
execute d;
end $$;
alter function pos_snapshot(text) security definer;
revoke all on function pos_snapshot(text) from anon;
