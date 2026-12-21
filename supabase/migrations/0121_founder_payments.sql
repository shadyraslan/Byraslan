-- 0121 (شادي ٢١ ديسمبر): «صرفياتي» — مكان سهل للمؤسس يكتب فيه أي حاجة دفعها (المبلغ، اتصرف على إيه، دفع منين، صورة اختياري)،
-- والمحاسب بعد كده يرحّلها بنفسه على الحساب الصح (قيد يدوي مربوط بيها).
insert into permissions (id, grp, label) values
  ('acc.founder', 'الحسابات', 'صرفياتي: تسجيل اللي دفعته كمؤسس/شريك (المحاسب يرحّله)')
on conflict (id) do nothing;

create table if not exists public.founder_payments (
  id bigserial primary key,
  no bigint generated always as identity,
  day date not null default (now() at time zone 'Africa/Cairo')::date,
  amount numeric not null check (amount > 0),
  note text not null,
  paid_via text not null default 'pocket' check (paid_via in ('pocket', 'bank', 'safe', 'wallet', 'other')),
  photos text[] not null default '{}',
  status text not null default 'new' check (status in ('new', 'posted', 'returned', 'cancelled')),
  entry_id bigint references public.gl_entries(id),
  acc_note text,
  posted_by uuid, posted_at timestamptz,
  "by" uuid not null default auth.uid(),
  at timestamptz not null default now()
);
alter table public.founder_payments enable row level security;
create policy founder_payments_read on public.founder_payments for select to authenticated
  using ("by" = auth.uid() or has_perm('acc.post') or has_perm('acc.close'));

-- دفع منين ← الحساب الدائن المقترح
create or replace function public.founder_via_account(p_via text)
returns text language sql immutable as $$
  select case p_via when 'pocket' then '3200' when 'bank' then '1120' when 'safe' then '1109' when 'wallet' then '1112' else null end
$$;

create or replace function public.founder_pay_save(p_id bigint, p_day date, p_amount numeric, p_note text, p_via text, p_photos text[])
returns bigint language plpgsql security definer set search_path = public as $$
declare r founder_payments%rowtype; v bigint;
begin
  if not (is_owner() or has_perm('acc.founder')) then raise exception 'محتاج صلاحية «صرفياتي»'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'اكتب المبلغ'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'اكتب اتصرف على إيه'; end if;
  if p_id is null then
    insert into founder_payments (day, amount, note, paid_via, photos)
    values (coalesce(p_day, (now() at time zone 'Africa/Cairo')::date), p_amount, trim(p_note), coalesce(p_via, 'pocket'), coalesce(p_photos, '{}'))
    returning id into v;
    perform staff_note(g.user_id, 'صرفية جديدة محتاجة ترحيل 🧾', format('%s ج — %s', p_amount, trim(p_note)))
      from (select distinct user_id from grants where perm = 'acc.post' and not paused and (until is null or until >= current_date)) g where g.user_id <> auth.uid();
    return v;
  end if;
  select * into r from founder_payments where id = p_id for update;
  if not found or r."by" <> auth.uid() then raise exception 'مش لاقي الصرفية دي'; end if;
  if r.status = 'posted' then raise exception 'المحاسب رحّلها خلاص — كلّمه لو فيه تعديل'; end if;
  update founder_payments set day = coalesce(p_day, day), amount = p_amount, note = trim(p_note), paid_via = coalesce(p_via, paid_via),
    photos = coalesce(p_photos, photos), status = 'new' where id = p_id;
  return p_id;
end $$;
revoke all on function public.founder_pay_save(bigint, date, numeric, text, text, text[]) from public, anon;
grant execute on function public.founder_pay_save(bigint, date, numeric, text, text, text[]) to authenticated;

create or replace function public.founder_pay_cancel(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update founder_payments set status = 'cancelled' where id = p_id and "by" = auth.uid() and status in ('new', 'returned');
  if not found then raise exception 'مينفعش تلغيها (اترحّلت أو مش بتاعتك)'; end if;
end $$;
revoke all on function public.founder_pay_cancel(bigint) from public, anon;
grant execute on function public.founder_pay_cancel(bigint) to authenticated;

-- المحاسب: يرحّلها بقيد (مدين = اتصرف على إيه، دائن = دفع منين) أو يرجّعها بسؤال
create or replace function public.founder_pay_post(p_id bigint, p_debit text, p_credit text, p_loc text, p_memo text)
returns bigint language plpgsql security definer set search_path = public as $$
declare r founder_payments%rowtype; e bigint;
begin
  if not (has_perm('acc.post') or has_perm('acc.close')) then raise exception 'محتاج صلاحية تسجيل القيود'; end if;
  select * into r from founder_payments where id = p_id for update;
  if not found or r.status not in ('new', 'returned') then raise exception 'الصرفية دي مش مستنية ترحيل'; end if;
  e := gl_post_manual(r.day, coalesce(nullif(trim(p_memo), ''), format('صرفية مؤسس %s — %s', r.no, r.note)),
         jsonb_build_array(jsonb_build_object('account', p_debit, 'debit', r.amount, 'credit', 0),
                           jsonb_build_object('account', p_credit, 'debit', 0, 'credit', r.amount)), nullif(p_loc, ''));
  update founder_payments set status = 'posted', entry_id = e, posted_by = auth.uid(), posted_at = now() where id = p_id;
  perform staff_note(r."by", 'اترحّلت صرفيتك ✅', format('%s ج — %s', r.amount, r.note));
  return e;
end $$;
revoke all on function public.founder_pay_post(bigint, text, text, text, text) from public, anon;
grant execute on function public.founder_pay_post(bigint, text, text, text, text) to authenticated;

create or replace function public.founder_pay_return(p_id bigint, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r founder_payments%rowtype;
begin
  if not (has_perm('acc.post') or has_perm('acc.close')) then raise exception 'محتاج صلاحية تسجيل القيود'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'اكتب سؤالك أو السبب'; end if;
  update founder_payments set status = 'returned', acc_note = trim(p_note) where id = p_id and status = 'new' returning * into r;
  if not found then raise exception 'الصرفية دي مش مستنية ترحيل'; end if;
  perform staff_note(r."by", 'المحاسب عنده سؤال على صرفية', format('%s ج — %s: %s', r.amount, r.note, trim(p_note)));
end $$;
revoke all on function public.founder_pay_return(bigint, text) from public, anon;
grant execute on function public.founder_pay_return(bigint, text) to authenticated;
