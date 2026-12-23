-- ko12：📨 成績のお知らせを保護者に（12/22 Junki：メールでは「届きました」だけ・中身は保護者の高卒部のページで見る）
-- ・kosotsu_report_letters：スタッフが「保護者に出す」を押したときの「成績のお知らせ」の写し（そのときの見た目のまま）。保護者は自分の子の分だけ読める
-- ・kosotsu_parent_emails：保護者のメールアドレス（保護者が自分で入れる・スタッフも入れられる）
-- ・kosotsu_report_mails：メールを送った記録（スタッフだけ）
-- ・kr_mail_targets(letter_ids)：送り先（スタッフだけ・関数 kosotsu-mail が使う。宛先は画面から渡さず、ここからだけ）

create table if not exists public.kosotsu_report_letters (
  id uuid primary key default gen_random_uuid(),
  round_id uuid references public.kosotsu_report_rounds(id) on delete cascade,
  student_id uuid not null,
  title text not null,
  html text not null,
  published_at timestamptz not null default now(),
  created_by text,
  updated_at timestamptz default now(),
  unique (round_id, student_id)
);
alter table public.kosotsu_report_letters enable row level security;
drop policy if exists krl_staff on public.kosotsu_report_letters;
create policy krl_staff on public.kosotsu_report_letters for all to authenticated using ((select public.fit_is_staff())) with check ((select public.fit_is_staff()));
drop policy if exists krl_parent on public.kosotsu_report_letters;
create policy krl_parent on public.kosotsu_report_letters for select to authenticated
  using (public.fit_kind() = 'parent' and student_id = any (public.fit_visible_sids()));

create table if not exists public.kosotsu_parent_emails (
  parent_id uuid primary key references public.parent_accounts(id) on delete cascade,
  email text not null check (email ~* '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$' and length(email) <= 200),
  updated_at timestamptz default now(),
  updated_by text
);
alter table public.kosotsu_parent_emails enable row level security;
drop policy if exists kpe_staff on public.kosotsu_parent_emails;
create policy kpe_staff on public.kosotsu_parent_emails for all to authenticated using ((select public.fit_is_staff())) with check ((select public.fit_is_staff()));
drop policy if exists kpe_own on public.kosotsu_parent_emails;
create policy kpe_own on public.kosotsu_parent_emails for all to authenticated
  using (public.fit_kind() = 'parent' and parent_id::text = public.fit_uid())
  with check (public.fit_kind() = 'parent' and parent_id::text = public.fit_uid());

create table if not exists public.kosotsu_report_mails (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid references public.kosotsu_report_letters(id) on delete cascade,
  parent_id uuid,
  email text,
  ok boolean,
  error text,
  sent_at timestamptz default now(),
  created_by text
);
create index if not exists kosotsu_report_mails_letter on public.kosotsu_report_mails(letter_id);
alter table public.kosotsu_report_mails enable row level security;
drop policy if exists krm_staff on public.kosotsu_report_mails;
create policy krm_staff on public.kosotsu_report_mails for all to authenticated using ((select public.fit_is_staff())) with check ((select public.fit_is_staff()));

create or replace function public.kr_mail_targets(p_letters uuid[])
returns table (letter_id uuid, parent_id uuid, parent_name text, email text, student_name text, title text)
language sql stable security definer set search_path = public as $$
  select l.id, pa.id, pa.name, e.email, s.name, l.title
    from kosotsu_report_letters l
    join parent_students ps on ps.student_id = l.student_id
    join parent_accounts pa on pa.id = ps.parent_id and coalesce(pa.is_active, true)
    join kosotsu_parent_emails e on e.parent_id = pa.id
    join students s on s.id = l.student_id
   where public.fit_is_staff() and l.id = any (p_letters)
$$;
revoke all on function public.kr_mail_targets(uuid[]) from public, anon;
grant execute on function public.kr_mail_targets(uuid[]) to authenticated;
