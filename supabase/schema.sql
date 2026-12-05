-- =====================================================================
--  پلکان جبر و معادله — ساختار پایگاه داده در Supabase
--  کل این فایل را در Supabase ← SQL Editor بچسبانید و Run بزنید.
--  اجرای دوباره‌اش بی‌خطر است (جدول‌های موجود پاک نمی‌شوند).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- جدول‌ها ----------
create table if not exists public.teachers (
  email text primary key
);

create table if not exists public.students (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  class       text not null,
  pin_hash    text not null,
  token       uuid not null default gen_random_uuid() unique,
  fails       int  not null default 0,
  last_fail   timestamptz,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  unique (name, class)
);

create table if not exists public.progress (
  student_id  uuid not null references public.students(id) on delete cascade,
  stage       smallint not null check (stage between 1 and 9),
  attempts    int not null default 0,       -- تعداد دفعات شروع آزمون ۱۰سؤالی
  answered    int not null default 0,       -- کل سؤال‌های پاسخ‌داده
  correct     int not null default 0,       -- پاسخ‌های درست
  mastered    boolean not null default false,
  stars       smallint not null default 0,
  seconds     int not null default 0,       -- زمان کار در آزمون‌ها
  replays     int not null default 0,       -- تکرار داوطلبانه پس از اتمام همهٔ مراحل
  last_set    smallint[] not null default '{}',
  mastered_at timestamptz,
  updated_at  timestamptz not null default now(),
  primary key (student_id, stage)
);

create table if not exists public.attempts (
  id          bigint generated always as identity primary key,
  student_id  uuid not null references public.students(id) on delete cascade,
  stage       smallint not null,
  score       smallint not null,
  seconds     int not null default 0,
  is_replay   boolean not null default false,
  answers     jsonb,                         -- [{i: شمارهٔ سؤال در بانک, ok: درست/نادرست}, ...]
  created_at  timestamptz not null default now()
);
create index if not exists attempts_student_idx on public.attempts(student_id, stage);

create table if not exists public.stage_videos (
  stage smallint primary key check (stage between 1 and 9),
  url   text not null default ''
);
insert into public.stage_videos(stage) select g from generate_series(1,9) g on conflict do nothing;

-- ---------- امنیت ----------
alter table public.teachers     enable row level security;
alter table public.students     enable row level security;
alter table public.progress     enable row level security;
alter table public.attempts     enable row level security;
alter table public.stage_videos enable row level security;

create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teachers
                 where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

drop policy if exists t_self      on public.teachers;
drop policy if exists t_students  on public.students;
drop policy if exists t_progress  on public.progress;
drop policy if exists t_attempts  on public.attempts;
drop policy if exists v_read      on public.stage_videos;
drop policy if exists v_write     on public.stage_videos;

create policy t_self     on public.teachers     for select to authenticated using (public.is_teacher());
create policy t_students on public.students     for all    to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy t_progress on public.progress     for all    to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy t_attempts on public.attempts     for all    to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy v_read     on public.stage_videos for select to anon, authenticated using (true);
create policy v_write    on public.stage_videos for all    to authenticated using (public.is_teacher()) with check (public.is_teacher());

-- دانش‌آموزان مستقیم به جدول‌ها دسترسی ندارند؛ فقط از راه توابع زیر و با «توکن» خودشان.

-- ---------- توابع دانش‌آموز ----------
create or replace function public.student_login(p_name text, p_class text, p_pin text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  s public.students;
  n text := btrim(regexp_replace(coalesce(p_name,''),  '\s+', ' ', 'g'));
  c text := btrim(regexp_replace(coalesce(p_class,''), '\s+', ' ', 'g'));
begin
  if length(n) < 3 or length(n) > 60 or length(c) < 1 or length(c) > 30 then
    return json_build_object('error', 'نام و کلاس را درست وارد کن.');
  end if;
  if coalesce(p_pin,'') !~ '^[0-9]{4,8}$' then
    return json_build_object('error', 'رمز باید ۴ تا ۸ رقم باشد.');
  end if;

  select * into s from public.students where name = n and class = c;
  if not found then
    insert into public.students(name, class, pin_hash) values (n, c, crypt(p_pin, gen_salt('bf')))
      returning * into s;
    insert into public.progress(student_id, stage) select s.id, g from generate_series(1,9) g;
    return json_build_object('token', s.token, 'name', s.name, 'class', s.class, 'new', true);
  end if;

  if s.fails >= 5 and s.last_fail > now() - interval '10 minutes' then
    return json_build_object('error', 'چند بار رمز اشتباه وارد شد؛ ۱۰ دقیقه دیگر دوباره امتحان کن یا از دبیر کمک بگیر.');
  end if;
  if s.pin_hash <> crypt(p_pin, s.pin_hash) then
    update public.students set fails = fails + 1, last_fail = now() where id = s.id;
    return json_build_object('error', 'رمز درست نیست. اگر بار اول است وارد می‌شوی، شاید هم‌نامی در این کلاس داری؛ نام کامل‌تر بنویس.');
  end if;
  update public.students set fails = 0, last_seen = now() where id = s.id;
  return json_build_object('token', s.token, 'name', s.name, 'class', s.class, 'new', false);
end $$;

create or replace function public.get_progress(p_token uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'name', s.name, 'class', s.class,
    'progress', (select json_agg(row_to_json(p) order by p.stage) from
                  (select stage, attempts, answered, correct, mastered, stars, seconds, replays, last_set
                     from public.progress where student_id = s.id) p))
  from public.students s where s.token = p_token;
$$;

create or replace function public.start_attempt(p_token uuid, p_stage int, p_set smallint[])
returns json language plpgsql security definer set search_path = public as $$
declare sid uuid; prev_ok boolean; all_ok boolean; cur public.progress;
begin
  select id into sid from public.students where token = p_token;
  if sid is null then return json_build_object('error', 'دوباره وارد شو.'); end if;
  select * into cur from public.progress where student_id = sid and stage = p_stage;
  if not found then return json_build_object('error', 'مرحله معتبر نیست.'); end if;
  select bool_and(mastered) into all_ok from public.progress where student_id = sid;
  prev_ok := p_stage = 1 or exists (select 1 from public.progress where student_id = sid and stage = p_stage - 1 and mastered);
  if not prev_ok then return json_build_object('error', 'این مرحله هنوز قفل است.'); end if;
  if cur.mastered and not all_ok then
    return json_build_object('error', 'تمرین دوبارهٔ این مرحله پس از پایان همهٔ مراحل باز می‌شود.');
  end if;
  update public.progress
     set attempts = attempts + 1,
         last_set = coalesce(p_set, '{}'),
         replays  = replays + case when all_ok then 1 else 0 end,
         updated_at = now()
   where student_id = sid and stage = p_stage;
  update public.students set last_seen = now() where id = sid;
  return json_build_object('ok', true, 'replay', all_ok);
end $$;

create or replace function public.record_answer(p_token uuid, p_stage int, p_ok boolean)
returns void language sql security definer set search_path = public as $$
  update public.progress
     set answered = answered + 1, correct = correct + case when p_ok then 1 else 0 end, updated_at = now()
   where stage = p_stage and student_id = (select id from public.students where token = p_token);
$$;

create or replace function public.finish_attempt(p_token uuid, p_stage int, p_score int, p_seconds int, p_answers jsonb, p_replay boolean)
returns json language plpgsql security definer set search_path = public as $$
declare sid uuid; prev_ok boolean; r public.progress;
begin
  select id into sid from public.students where token = p_token;
  if sid is null then return json_build_object('error', 'دوباره وارد شو.'); end if;
  if p_score not between 0 and 10 then return json_build_object('error', 'نمره معتبر نیست.'); end if;
  prev_ok := p_stage = 1 or exists (select 1 from public.progress where student_id = sid and stage = p_stage - 1 and mastered);
  if not prev_ok then return json_build_object('error', 'این مرحله هنوز قفل است.'); end if;
  insert into public.attempts(student_id, stage, score, seconds, is_replay, answers)
       values (sid, p_stage, p_score, least(greatest(p_seconds,0), 7200), coalesce(p_replay,false), p_answers);
  update public.progress
     set seconds = seconds + least(greatest(p_seconds,0), 7200),
         mastered = mastered or (p_score = 10 and prev_ok),
         stars = case when not mastered and p_score = 10 and prev_ok
                      then case when attempts <= 1 then 3 when attempts <= 3 then 2 else 1 end
                      else stars end,
         mastered_at = case when not mastered and p_score = 10 and prev_ok then now() else mastered_at end,
         updated_at = now()
   where student_id = sid and stage = p_stage
   returning * into r;
  return json_build_object('stage', r.stage, 'attempts', r.attempts, 'answered', r.answered, 'correct', r.correct,
                           'mastered', r.mastered, 'stars', r.stars, 'seconds', r.seconds, 'replays', r.replays, 'last_set', r.last_set);
end $$;

-- ---------- تابع دبیر: تغییر رمز دانش‌آموز ----------
create or replace function public.teacher_reset_pin(p_student uuid, p_pin text)
returns json language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_teacher() then return json_build_object('error', 'دسترسی ندارید.'); end if;
  if coalesce(p_pin,'') !~ '^[0-9]{4,8}$' then return json_build_object('error', 'رمز باید ۴ تا ۸ رقم باشد.'); end if;
  update public.students set pin_hash = crypt(p_pin, gen_salt('bf')), fails = 0 where id = p_student;
  return json_build_object('ok', true);
end $$;

-- ---------- مجوزها ----------
revoke all on function public.student_login(text,text,text)                          from public;
revoke all on function public.get_progress(uuid)                                      from public;
revoke all on function public.start_attempt(uuid,int,smallint[])                      from public;
revoke all on function public.record_answer(uuid,int,boolean)                         from public;
revoke all on function public.finish_attempt(uuid,int,int,int,jsonb,boolean)          from public;
revoke all on function public.teacher_reset_pin(uuid,text)                            from public;
grant execute on function public.student_login(text,text,text)                        to anon, authenticated;
grant execute on function public.get_progress(uuid)                                   to anon, authenticated;
grant execute on function public.start_attempt(uuid,int,smallint[])                   to anon, authenticated;
grant execute on function public.record_answer(uuid,int,boolean)                      to anon, authenticated;
grant execute on function public.finish_attempt(uuid,int,int,int,jsonb,boolean)       to anon, authenticated;
grant execute on function public.teacher_reset_pin(uuid,text)                         to authenticated;
grant execute on function public.is_teacher()                                         to anon, authenticated;

-- ---------- معرفی دبیر ----------
-- ۱) در Authentication ← Users ← Add user یک کاربر با ایمیل و رمز خودتان بسازید (Auto Confirm را بزنید).
-- ۲) خط زیر را با ایمیل خودتان اجرا کنید:
-- insert into public.teachers(email) values ('your-email@example.com');
