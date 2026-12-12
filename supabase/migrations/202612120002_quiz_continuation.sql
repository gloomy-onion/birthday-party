begin;

-- One card for every unplayed topic. Question 19 has no answers and is a live bonus.
create materialized view public.birthday_continuation_entries as
with plan(question_id, format, option_count) as (
  values
    (0, 'guess', 1), (1, 'guess', 1), (6, 'guess', 1), (7, 'guess', 1),
    (10, 'guess', 1), (11, 'guess', 1), (18, 'guess', 1),
    (4, 'match', 3), (5, 'match', 2), (8, 'match', 3), (13, 'match', 3),
    (15, 'match', 2), (21, 'match', 3),
    (9, 'choice', 3), (14, 'choice', 3), (17, 'choice', 3),
    (20, 'choice', 3), (23, 'choice', 3), (24, 'choice', 3)
), candidates as (
  select plan.*, btrim(guest.name) as name,
         btrim(guest.answers ->> plan.question_id::text) as answer
  from plan cross join public.guests as guest
  where guest.completed and jsonb_typeof(guest.answers -> plan.question_id::text) = 'string'
), distinct_people as (
  select distinct on (question_id, lower(name)) *
  from candidates
  where char_length(answer) between 2 and 200
    and (question_id <> 15 or lower(answer) not like 'кака%')
    and (question_id <> 24 or char_length(answer) <= 64)
  order by question_id, lower(name), answer
), distinct_answers as (
  select distinct on (question_id, lower(answer)) *
  from distinct_people
  order by question_id, lower(answer), name
), ranked as (
  select *, row_number() over (
    partition by question_id order by md5(question_id::text || ':' || name)
  ) as position
  from distinct_answers
)
select question_id, format, name, answer
from ranked
where position <= option_count;

revoke all on public.birthday_continuation_entries from public, anon, authenticated;

do $$
begin
  if (select count(*) from public.birthday_continuation_entries) <> 41
    or (select count(distinct question_id) from public.birthday_continuation_entries) <> 19
    or (select count(distinct lower(name)) from public.birthday_continuation_entries)
      <> (select count(distinct lower(btrim(name))) from public.guests where completed)
  then
    raise exception 'Incomplete quiz deck or guest coverage';
  end if;
end;
$$;

create function public.birthday_quiz_continuation()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(entry) order by question_id, name), '[]'::jsonb)
  from public.birthday_continuation_entries as entry;
$$;

revoke all on function public.birthday_quiz_continuation() from public, anon, authenticated;
grant execute on function public.birthday_quiz_continuation() to anon, authenticated;
notify pgrst, 'reload schema';

commit;
