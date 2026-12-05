-- Enable anonymous sign-ins in Supabase Auth before using the application.
create table public.guests (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  question_ids integer[] not null check (cardinality(question_ids) = 8 and 0 <= all(question_ids) and 24 >= all(question_ids) and array_position(question_ids, null) is null),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 32768),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.guests enable row level security;
revoke all on public.guests from anon;
revoke all on public.guests from authenticated;
grant select, insert on public.guests to authenticated;
grant update (question_ids, answers, completed) on public.guests to authenticated;

create policy "Guests read their own questionnaire" on public.guests
  for select to authenticated using ((select auth.uid()) = id);
create policy "Guests register themselves" on public.guests
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Guests edit their own questionnaire" on public.guests
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
