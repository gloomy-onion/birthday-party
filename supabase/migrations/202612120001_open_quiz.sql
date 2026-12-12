begin;

-- Freeze five questions with three distinct responses each at deployment.
create materialized view public.birthday_open_quiz_entries as
with topics(question_id, priority) as (
  values (22, 1), (2, 2), (16, 3), (12, 4), (7, 5), (3, 6),
         (6, 7), (8, 8), (9, 9), (13, 10), (23, 11)
), candidates as (
  select topics.question_id, topics.priority, btrim(guest.name) as name,
         btrim(guest.answers ->> topics.question_id::text) as answer
  from topics cross join public.guests as guest
  where guest.completed and jsonb_typeof(guest.answers -> topics.question_id::text) = 'string'
), distinct_people as (
  select distinct on (question_id, lower(name)) question_id, priority, name, answer
  from candidates
  where char_length(answer) between 2 and 160
  order by question_id, lower(name), answer
), distinct_answers as (
  select distinct on (question_id, lower(answer)) question_id, priority, name, answer
  from distinct_people
  order by question_id, lower(answer), name
), chosen_topics as (
  select question_id
  from distinct_answers
  group by question_id, priority
  having count(*) >= 3
  order by priority
  limit 5
), ranked as (
  select question_id, name, answer,
         row_number() over (partition by question_id order by md5(question_id::text || ':' || name)) as position
  from distinct_answers join chosen_topics using (question_id)
)
select question_id, name, answer from ranked where position <= 3;

revoke all on public.birthday_open_quiz_entries from public, anon, authenticated;

create function public.birthday_open_quiz()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'answers', answers) order by name), '[]'::jsonb)
  from (
    select name, jsonb_object_agg(question_id, answer) as answers
    from public.birthday_open_quiz_entries
    group by name
  ) as deck;
$$;

revoke all on function public.birthday_open_quiz() from public, anon, authenticated;
grant execute on function public.birthday_open_quiz() to anon, authenticated;

commit;
