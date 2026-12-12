begin;

create materialized view public.birthday_extra_quiz_entries as
with played as (
  select question_id, name, answer from public.birthday_open_quiz_entries
  union all
  select question_id, name, answer from public.birthday_continuation_entries
), candidates as (
  select topic.question_id, btrim(guest.name) as name,
         btrim(guest.answers ->> topic.question_id::text) as answer
  from public.guests as guest cross join generate_series(0, 24) as topic(question_id)
  where guest.completed and jsonb_typeof(guest.answers -> topic.question_id::text) = 'string'
), unused as (
  select distinct on (candidate.question_id, lower(candidate.answer)) candidate.*
  from candidates as candidate
  where char_length(candidate.answer) between 2 and 200
    and (candidate.question_id <> 15 or lower(candidate.answer) not like 'кака%')
    and (candidate.question_id <> 24 or char_length(candidate.answer) <= 64)
    and not exists (
      select 1 from played where played.question_id = candidate.question_id
        and (lower(played.name) = lower(candidate.name) or lower(played.answer) = lower(candidate.answer))
    )
  order by candidate.question_id, lower(candidate.answer), candidate.name
), grouped as (
  select *, (row_number() over (partition by question_id order by name, answer) - 1) / 3 as batch
  from unused
)
select question_id, batch, name, answer,
       case count(*) over (partition by question_id, batch)
         when 3 then 'choice'
         when 2 then 'match'
         else 'guess'
       end as format
from grouped;

revoke all on public.birthday_extra_quiz_entries from public, anon, authenticated;

create function public.birthday_quiz_extra_answers()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(entry) order by question_id, batch, name), '[]'::jsonb)
  from public.birthday_extra_quiz_entries as entry;
$$;

revoke all on function public.birthday_quiz_extra_answers() from public, anon, authenticated;
grant execute on function public.birthday_quiz_extra_answers() to anon, authenticated;
notify pgrst, 'reload schema';

commit;
