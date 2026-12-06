-- الصورة اللي تترفض في «مراجعة صور الأصناف» متجيش تاني (شادي ٦ ديسمبر)
-- كان «غلط» بيشيل الصورة (photo_source = 'off:rejected')، بس مهمة سحب الصور (photo_job_kick) كانت شايفة إن الصنف
-- مصدره مختلف عن الشغلانة فتنزّل نفس الصورة تاني ويرجع الصنف للمراجعة. دلوقتي:
--  * الرفض بيعلّم شغلانة الصورة مرفوضة، والصنف بيرجع من غير صورة ويظهر في «صور الأصناف» عشان تختارله صورة تانية.
--  * مهمة السحب مبتلمسش صنف صورته اتحطت بإيد (manual) أو اترفضت (off:)، ومبتعيدش لينك فشل أكتر من ٥ مرات.

alter table photo_jobs add column if not exists rejected_at timestamptz, add column if not exists tries int not null default 0;

-- الرفض اللي حصل قبل كده: نفس اللينك ميتبعتش تاني
update photo_jobs j set rejected_at = now() from items i where i.id = j.id and i.photo_source = 'off:rejected' and j.rejected_at is null;

create or replace function photo_review(p_items bigint[], p_accept boolean) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (is_staff() and has_perm('items.edit')) then raise exception 'محتاج صلاحية الأصناف'; end if;
  if p_accept then
    update items set photo_pending = false where id = any(p_items) and photo_pending;
  else
    update items set photo = null, photo_pending = false, photo_source = 'off:rejected' where id = any(p_items) and photo_pending;
    get diagnostics n = row_count;
    update photo_jobs set rejected_at = now() where id = any(p_items);
    return n;
  end if;
  get diagnostics n = row_count; return n;
end $$;

create or replace function photo_job_kick(p_n int default 30) returns bigint
language plpgsql security definer set search_path = public as $$
declare b jsonb; s text;
begin
  select j.source into s from photo_jobs j join items i on i.id = j.id
   where j.rejected_at is null and j.tries < 5 and i.photo_source is distinct from j.source
     and coalesce(i.photo_source, '') not like 'manual%' and coalesce(i.photo_source, '') not like 'off:%'
     and (j.sent_at is null or j.sent_at < now() - interval '3 minutes')
   order by j.id limit 1;
  if s is null then return 0; end if;
  select jsonb_agg(jsonb_build_object('id', j.id, 'url', j.url)) into b from (
    select j.id, j.url from photo_jobs j join items i on i.id = j.id
     where j.source = s and j.rejected_at is null and j.tries < 5 and i.photo_source is distinct from j.source
       and coalesce(i.photo_source, '') not like 'manual%' and coalesce(i.photo_source, '') not like 'off:%'
       and (j.sent_at is null or j.sent_at < now() - interval '3 minutes')
     order by j.id limit p_n) j;
  update photo_jobs set sent_at = now(), tries = tries + 1 where id in (select (x->>'id')::bigint from jsonb_array_elements(b) x);
  return net.http_post(url := 'https://byraslan.vercel.app/api/photos/from-urls',
    headers := jsonb_build_object('content-type', 'application/json', 'x-job-token', (select value->>'token' from settings where key = 'jobs.photo_fetch')),
    body := jsonb_build_object('source', s, 'items', b), timeout_milliseconds := 60000);
end $$;
