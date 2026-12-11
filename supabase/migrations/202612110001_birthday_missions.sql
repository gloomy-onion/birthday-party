begin;

create table public.birthday_mission_assignments (
  guest_id uuid primary key references public.guests(id) on delete cascade,
  tasks text[] not null check (cardinality(tasks) = 3),
  done boolean[] not null default array[false, false, false] check (cardinality(done) = 3)
);

alter table public.birthday_mission_assignments enable row level security;
revoke all on public.birthday_mission_assignments from public, anon, authenticated;

-- Each set contains one phrase, one action, and one interaction.
with mission_sets(slot, tasks) as (
  values
    (1, array[
      'Вставь слово «таракан» в три разных разговора.',
      'Посмотри на запястье, на котором нет часов, а потом проверь время на телефоне. Повтори дважды.',
      'Сделай так, чтобы двое гостей поменялись местами.'
    ]),
    (2, array[
      'Начни какое-нибудь бытовое рассуждение со слов «По моим расчётам…».',
      'Попади на три разные фотографии с одним и тем же мандарином в руках.',
      'Добейся, чтобы кто-нибудь сказал «Ну это уже уровень».'
    ]),
    (3, array[
      'Объясни какое-нибудь своё действие словами «по техническим причинам».',
      'Прими два бытовых решения за вечер с помощью подбрасывания монетки.',
      'Сделай так, чтобы трое гостей по очереди передали друг другу один и тот же предмет.'
    ]),
    (4, array[
      'После совершенно случайного события скажи «Я всё просчитал(а)» и продолжи заниматься своими делами.',
      'Сделай из салфетки маленькую шапочку и надень её на какой-нибудь предмет на столе. Она должна продержаться там минимум 10 минут.',
      'Добейся, чтобы двое гостей одновременно произнесли одно и то же слово.'
    ]),
    (5, array[
      'Обратись к двум разным гостям «коллега».',
      'Когда кто-нибудь будет показывать размер чего-либо руками, предложи подержать этот размер и повтори его жест.',
      'Добейся, чтобы кто-нибудь сам предложил поаплодировать.'
    ]),
    (6, array[
      'В двух разных разговорах сошлись на одного и того же вымышленного знакомого по имени Валера.',
      'Каждый раз, когда кто-нибудь говорит «кстати», делай глоток воды. Достаточно трёх раз.',
      'Сделай так, чтобы кто-нибудь произнёс «Я так и знал».'
    ]),
    (7, array[
      'Рассказывая обычную историю из жизни, употреби выражение «по версии следствия».',
      'Вернувшись из другой комнаты, поздоровайся за руку с человеком, с которым только что разговаривал(а).',
      'Сделай так, чтобы кто-нибудь вместе с тобой заглянул под стол. Ничего специально ронять нельзя.'
    ]),
    (8, array[
      'Трижды за вечер ответь «Звучит дорого» на совершенно разные предложения.',
      'Незаметно повторяй позу одного из собеседников. Смени её вслед за ним три раза.',
      'Добейся, чтобы кто-нибудь загуглил, сколько сейчас градусов в Якутске, не прося его об этом напрямую.'
    ]),
    (9, array[
      'При обсуждении каких-нибудь планов серьёзно уточни «Это по Москве или по местному времени?».',
      'Объясни что-нибудь собеседнику с помощью предметов на столе. Например, «Смотри, вот эта картошка — это ты, а вот эта вилка — твой начальник».',
      'Сделай так, чтобы кто-нибудь начал изображать, как ходит голубь.'
    ]),
    (10, array[
      'На самое обычное предложение, например попить воды, ответь «Я в этом году уже пробовал(а)».',
      'Запиши в заметки самую обыденную фразу одного из гостей и спустя полчаса процитируй её автору.',
      'Добейся, чтобы кто-нибудь сравнил с тобой размер ладоней, приложив свою ладонь к твоей.'
    ]),
    (11, array[
      'Мимоходом упомяни, что у тебя с гусями давний конфликт. Подробности рассказывай только в том случае, если спросят.',
      'Во время разговора поворачивай кружку ручкой к тому, кто сейчас говорит. Сделай так минимум пять раз.',
      'Сделай так, чтобы собеседник перешёл вместе с тобой на шёпот. Обсуждать при этом нужно что-нибудь совершенно несекретное.'
    ])
),
participants as (
  select id, row_number() over (order by created_at, id) as slot
  from public.guests
  where completed
)
insert into public.birthday_mission_assignments (guest_id, tasks)
select participants.id, mission_sets.tasks
from participants join mission_sets using (slot);

create function public.birthday_missions(mission_number integer default null, is_done boolean default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer_id uuid := auth.uid();
  assignment public.birthday_mission_assignments%rowtype;
begin
  if viewer_id is null then
    return jsonb_build_object('status', 'unavailable');
  end if;

  if now() < timestamptz '2026-12-12 18:00:00+03' then
    return jsonb_build_object('status', 'locked');
  end if;

  if mission_number is null and is_done is null then
    select * into assignment
      from public.birthday_mission_assignments
      where guest_id = viewer_id;
  elsif mission_number between 1 and 3 and is_done is not null then
    update public.birthday_mission_assignments
      set done[mission_number] = is_done
      where guest_id = viewer_id
      returning * into assignment;
  else
    raise exception 'Invalid mission update' using errcode = '22023';
  end if;

  if assignment.guest_id is null then
    return jsonb_build_object('status', 'unavailable');
  end if;

  return jsonb_build_object('status', 'ready', 'tasks', assignment.tasks, 'done', assignment.done);
end;
$$;

revoke all on function public.birthday_missions(integer, boolean) from public, anon, authenticated;
grant execute on function public.birthday_missions(integer, boolean) to authenticated;

commit;
