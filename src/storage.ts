import { createClient } from '@supabase/supabase-js';
import { assignQuestions } from './questions';

export type Guest = {
  id: string;
  name: string;
  question_ids: number[];
  answers: Record<string, string>;
  completed: boolean;
};

export type QuizGuest = Pick<Guest, 'name' | 'question_ids' | 'answers'>;

export type Missions = { status: 'locked' | 'unavailable' } | { status: 'ready'; tasks: string[]; done: boolean[] };

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createClient(url, key) : null;
export const isDemo = !client;
const storageKey = 'birthday-2026-guest-v1';

export async function loadGuest(): Promise<Guest | null> {
  if (!client) {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return null;
    const guest = JSON.parse(saved);
    if (!guest.id || !Array.isArray(guest.question_ids) || !guest.answers) throw new Error('Не удалось прочитать сохранённую анкету.');
    return guest;
  }
  const { data: { session }, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) return null;
  const { data, error } = await client.from('guests').select('*').eq('id', session.user.id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function registerGuest(name: string): Promise<Guest> {
  let id: string = crypto.randomUUID();
  if (client) {
    const { data: { session }, error } = await client.auth.getSession();
    if (error) throw error;
    if (session) id = session.user.id;
    else {
      const { data, error: authError } = await client.auth.signInAnonymously();
      if (authError) throw authError;
      if (!data.user) throw new Error('Не удалось создать доступ. Попробуй ещё раз.');
      id = data.user.id;
    }
    const existing = await loadGuest();
    if (existing) return existing;
  }
  const guest: Guest = { id, name, question_ids: assignQuestions(), answers: {}, completed: false };
  if (client) {
    const { error } = await client.from('guests').insert(guest);
    if (error) {
      if (error.code === '23505') {
        const existing = await loadGuest();
        if (existing) return existing;
      }
      throw error;
    }
  } else localStorage.setItem(storageKey, JSON.stringify(guest));
  return guest;
}

export async function saveGuest(guest: Guest) {
  if (!client) { localStorage.setItem(storageKey, JSON.stringify(guest)); return; }
  const { data, error } = await client.from('guests').update({
    question_ids: guest.question_ids, answers: guest.answers, completed: guest.completed,
  }).eq('id', guest.id).select('id').single();
  if (error || !data) throw error ?? new Error('Не удалось сохранить ответ.');
}

export async function loadQuizGuests(hostKey: string): Promise<QuizGuest[]> {
  if (!client) throw new Error('Для квиза нужны подключённый Supabase и секрет ведущего.');
  const { data, error } = await client.functions.invoke('quiz-guests', { body: { hostKey } });
  if (error) throw new Error('Не удалось загрузить ответы. Проверь секрет ведущего и настройку Supabase Function.');
  if (!Array.isArray(data?.guests)) throw new Error('Supabase Function вернула данные в неизвестном формате.');
  return data.guests;
}

export async function loadMissions(update?: { number: number; done: boolean }): Promise<Missions> {
  if (!client) return { status: 'unavailable' };
  const { data, error } = await client.rpc('birthday_missions', update ? { mission_number: update.number, is_done: update.done } : {});
  if (error) throw error;
  if (data?.status === 'locked' || data?.status === 'unavailable') return { status: data.status };
  if (data?.status === 'ready' && Array.isArray(data.tasks) && data.tasks.length === 3 && data.tasks.every((task: unknown) => typeof task === 'string') &&
      Array.isArray(data.done) && data.done.length === 3 && data.done.every((done: unknown) => typeof done === 'boolean')) {
    return { status: 'ready', tasks: data.tasks, done: data.done };
  }
  throw new Error('Не удалось прочитать миссии.');
}
