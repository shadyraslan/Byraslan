-- ============ 0095 الكاشير يقدر يبيع في أي فرع بيغطي فيه ============
-- شيلنا شرط loc_ok من pos_snapshot (0094): كاشير فرع ممكن يغطّي وردية في فرع تاني ومحتاج أسعاره وعلبه. صلاحية البيع لسه شرط.
do $$ declare d text; o text; begin
d := pg_get_functiondef('pos_snapshot(text)'::regprocedure); o := d;
d := replace(d, '
  if not loc_ok(p_loc) then raise exception ''الفرع ده مش فرعك''; end if;', '');
if d = o then raise exception 'pos_snapshot patch did not match'; end if;
execute d;
end $$;
