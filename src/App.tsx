import { useEffect, useRef, useState } from 'react';
import { questions, replacementFor } from './questions';
import { isDemo, loadGuest, registerGuest, saveGuest, type Guest } from './storage';
import { MissionPage } from './MissionPage';
import { QuizGame } from './QuizGame';
import styles from './App.module.css';

type Screen = 'invite' | 'name' | 'card' | 'intro' | 'question' | 'waiting' | 'answers' | 'quiz' | 'missions';

export default function App() {
  const [screen, updateScreen] = useState<Screen>(() => window.location.hash === '#quiz' ? 'quiz' : 'invite');
  const [guest, setGuest] = useState<Guest | null>(null);
  const [name, setName] = useState('');
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const guestRef = useRef<Guest | null>(null);
  guestRef.current = guest;
  const [editing, setEditing] = useState(false);
  const answeredCount = guest?.question_ids.filter(id => guest.answers[id]?.trim()).length ?? 0;

  function setScreen(nextScreen: Screen, position = index, edit = false) {
    history.pushState({ screen: nextScreen, index: position, editing: edit }, '', `#${nextScreen}`);
    setEditing(edit);
    updateScreen(nextScreen);
  }

  function draftKey(profile: Guest, position: number) {
    return `birthday-draft-${profile.id}-${profile.question_ids[position]}`;
  }

  function readAnswer(profile: Guest, position: number) {
    return localStorage.getItem(draftKey(profile, position)) ?? profile.answers[profile.question_ids[position]] ?? '';
  }

  function changeAnswer(value: string) {
    setAnswer(value);
    if (!guest) return;
    try { localStorage.setItem(draftKey(guest, index), value); }
    catch { setError('Не удалось сохранить черновик в браузере. Сохрани ответ кнопкой ниже.'); }
  }

  useEffect(() => {
    function onBack(event: PopStateEvent) {
      const profile = guestRef.current;
      const route = event.state;
      const nextScreen = route?.screen ?? (profile ? 'waiting' : 'invite');
      if (!profile && !['invite', 'name', 'quiz'].includes(nextScreen)) return;
      if (nextScreen === 'question' && profile) {
        const position = Math.min(Math.max(route.index ?? 0, 0), profile.question_ids.length - 1);
        setIndex(position);
        setAnswer(readAnswer(profile, position));
      }
      setEditing(route?.editing ?? false);
      updateScreen(nextScreen);
      setError('');
    }
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  async function restore() {
    setError('');
    setLoading(true);
    try {
      const profile = await loadGuest();
      setGuest(profile);
      const route = history.state;
      const valid = ['invite', 'name', 'card', 'intro', 'question', 'waiting', 'answers', 'quiz'];
      let nextScreen: Screen = window.location.hash === '#quiz' || route?.screen === 'quiz' ? 'quiz' : profile ? (profile.completed ? 'waiting' : 'card') : 'invite';
      if (profile && window.location.hash !== '#quiz' && valid.includes(route?.screen) && !['invite', 'name'].includes(route.screen)) nextScreen = route.screen;
      if (profile?.completed && window.location.hash === '#missions') nextScreen = 'missions';
      if (profile && nextScreen === 'question') {
        const position = Math.min(Math.max(route.index ?? 0, 0), profile.question_ids.length - 1);
        setIndex(position);
        setAnswer(readAnswer(profile, position));
        setEditing(route.editing ?? false);
      }
      history.replaceState({ ...route, screen: nextScreen }, '', `#${nextScreen}`);
      updateScreen(nextScreen);
    }
    catch {
      if (window.location.hash !== '#quiz') setError('Не удалось загрузить анкету. Проверь подключение и попробуй снова.');
    }
    finally { setLoading(false); }
  }

  useEffect(() => { void restore(); }, []);
  useEffect(() => {
    if (screen !== 'invite') heading.current?.focus();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [screen, index]);

  function openQuestion(profile: Guest, position: number, edit = false) {
    setIndex(position);
    setAnswer(readAnswer(profile, position));
    setScreen('question', position, edit);
  }

  async function register(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const profile = await registerGuest(name.trim());
      setGuest(profile);
      setScreen(profile.completed ? 'waiting' : 'card');
    } catch { setError('Не получилось сохранить имя. Попробуй ещё раз.'); }
    finally { setBusy(false); }
  }

  async function persist(profile: Guest) {
    setBusy(true);
    setError('');
    try { await saveGuest(profile); setGuest(profile); return true; }
    catch { setError('Ответ не сохранился. Проверь подключение и попробуй снова.'); return false; }
    finally { setBusy(false); }
  }

  async function next(skip = false) {
    if (!guest || busy) return;
    const answers = { ...guest.answers, [guest.question_ids[index]]: skip ? '' : answer.trim() };
    const last = index === guest.question_ids.length - 1;
    const profile = { ...guest, answers, completed: (last && !editing) || guest.completed };
    if (await persist(profile)) {
      localStorage.removeItem(draftKey(guest, index));
      if (editing) setScreen('answers');
      else if (last) setScreen('waiting');
      else openQuestion(profile, index + 1);
    }
  }

  async function replace() {
    if (!guest || busy) return;
    const ids = [...guest.question_ids];
    const oldId = ids[index];
    ids[index] = replacementFor(ids, oldId);
    const answers = { ...guest.answers };
    delete answers[oldId];
    const profile = { ...guest, question_ids: ids, answers };
    if (await persist(profile)) {
      localStorage.removeItem(draftKey(guest, index));
      openQuestion(profile, index, editing);
    }
  }

  async function pause() {
    if (!guest || busy) return;
    const profile = { ...guest, answers: { ...guest.answers, [guest.question_ids[index]]: answer.trim() } };
    if (await persist(profile)) {
      localStorage.removeItem(draftKey(guest, index));
      setScreen(editing ? 'answers' : 'waiting');
    }
  }

  async function previous() {
    if (!guest || busy) return;
    const profile = { ...guest, answers: { ...guest.answers, [guest.question_ids[index]]: answer.trim() } };
    if (await persist(profile)) {
      localStorage.removeItem(draftKey(guest, index));
      openQuestion(profile, index - 1);
    }
  }

  function resume() {
    if (!guest) return;
    const pending = guest.question_ids.findIndex((id, position) => localStorage.getItem(draftKey(guest, position)) !== null || !guest.answers[id]?.trim());
    openQuestion(guest, pending < 0 ? 0 : pending);
  }

  return (
    <div className={styles.page}>

      <main className={styles.main}>
        {screen === 'invite' && <section className={styles.invitation}>
          <div className={styles.inviteCopy}>
            <h1 className={styles.title}>Приходи ко мне<br />на день <em>рождения</em></h1>
            <div className={styles.details}><p>12 декабря 2026</p><p>Примерно в 18:00 <span aria-hidden="true">·</span> У меня дома</p><p>Обязательно сделай открытку своими руками и возьми её с собой.</p></div>
            <button className={styles.primary} disabled={loading || busy || !!error} onClick={() => setScreen(guest ? 'waiting' : 'name')}>
              {loading ? 'Загружаем…' : guest ? 'Моя страница' : 'Я приду'}
            </button>
            <button className={styles.textButton} onClick={() => setScreen('quiz')}>Квиз для вечеринки</button>
          </div>
          <div className={styles.art}><img src={import.meta.env.BASE_URL + 'birthday-still-life.png'} alt="Торт со свечой и цветок в керамической вазе, в сиреневой волнистой рамке" fetchPriority="high" width="1024" height="1280" /></div>
        </section>}

        {screen === 'name' && <section className={styles.panel}>
          <p className={styles.eyebrow}>Будет здорово увидеться</p>
          <h1 ref={heading} tabIndex={-1} className={styles.heading}>Как тебя зовут?</h1>
          <form onSubmit={register} className={styles.form}>
            <label className={styles.srOnly} htmlFor="guest-name">Как тебя зовут?</label>
            <input id="guest-name" autoComplete="given-name" value={name} onChange={event => setName(event.target.value)} maxLength={60} required disabled={busy} />
            <button className={styles.primary} disabled={busy || !name.trim()}>{busy ? 'Сохраняем…' : 'Подтвердить участие'}</button>
          </form>
          <button className={styles.textButton} onClick={() => setScreen('invite')} disabled={busy}>Назад</button>
        </section>}

        {screen === 'card' && guest && <section className={`${styles.panel} ${styles.cardPanel}`}><p className={styles.eyebrow}>Маленькая просьба</p><h1 ref={heading} tabIndex={-1} className={styles.heading}>Сделай открытку своими руками</h1><p className={styles.body}>Возьми её с собой 12 декабря. Можно сделать самую простую — важна именно твоя.</p><img className={styles.cardExample} src={import.meta.env.BASE_URL + 'card-example.png'} alt="Объёмная открытка ручной работы в виде праздничного торта со свечами" width="800" height="1000" /><button className={styles.primary} onClick={() => setScreen('intro')}>Дальше</button></section>}

        {screen === 'intro' && guest && <section className={`${styles.panel} ${styles.lilac}`}>
          <h1 ref={heading} tabIndex={-1} className={styles.heading}>Ты в списке,<br /><em>{guest.name}!</em></h1>
          <p className={styles.body}>Теперь — небольшая анкета для квиза.</p>
          <p className={styles.body}>Восемь коротких вопросов для игры на вечеринке. Пары слов достаточно.</p>
          <p className={styles.body}>Ответы прозвучат в общем квизе. Любой вопрос можно заменить или пропустить.</p>
          <button className={styles.primary} onClick={resume}>Ответить на 8 вопросов</button>
          <button className={styles.textButton} onClick={() => setScreen('waiting')}>Заполню позже</button>
        </section>}

        {screen === 'question' && guest && <section className={`${styles.panel} ${styles.questionPanel}`}>
          <div className={styles.progressLabel}><span>Немного о тебе</span><span>{index + 1} из {guest.question_ids.length}</span></div>
          <progress className={styles.progress} value={index + 1} max={guest.question_ids.length} aria-label="Прогресс анкеты" />
          <h1 ref={heading} tabIndex={-1} className={styles.question}>{questions[guest.question_ids[index]]}</h1>
          <label className={styles.srOnly} htmlFor="answer">Твой ответ</label>
          <textarea id="answer" placeholder="Первое, что пришло в голову…" value={answer} maxLength={500} disabled={busy} onChange={event => changeAnswer(event.target.value)} />
          <button className={styles.textButton} onClick={() => void replace()} disabled={busy}>Другой вопрос</button>
          <button className={styles.primary} onClick={() => void next()} disabled={busy || !answer.trim()}>{busy ? 'Сохраняем…' : editing ? 'Сохранить ответ' : index === 7 ? 'Завершить анкету' : 'Дальше'}</button>
          <div className={styles.questionActions}>
            {index > 0 && !editing && <button className={styles.textButton} onClick={() => void previous()} disabled={busy}>Назад</button>}
            <button className={styles.textButton} onClick={() => void next(true)} disabled={busy}>Пропустить</button>
          </div>
          <button className={styles.textButton} onClick={() => void pause()} disabled={busy}>{editing ? 'Сохранить и вернуться к ответам' : 'Сохранить и продолжить позже'}</button>
        </section>}

        {screen === 'waiting' && guest && <section className={styles.dashboard}>
          <div className={styles.welcome}>
            <p className={styles.eyebrow}>12 декабря · примерно в 18:00</p>
            <h1 ref={heading} tabIndex={-1} className={styles.heading}>{guest.completed ? 'Спасибо,' : 'Ты в списке,'}<br /><em>{guest.name}!</em></h1>
            <p>У меня дома</p>
          </div>
          <div className={styles.statusCard}>
            <h2>{guest.completed ? 'До встречи 12 декабря' : 'Анкета для квиза'}</h2>
            <p>{answeredCount === 0 ? 'Пока нет ответов для квиза.' : `Сохранено ответов: ${answeredCount} из 8.`}</p>
            {guest.completed && <p>Можно закрыть сайт. Возвращайся сюда на вечеринке за секретными миссиями.</p>}
            <button className={styles.secondary} onClick={() => guest.completed ? setScreen('answers') : resume()}>
              {guest.completed ? 'Посмотреть и изменить ответы' : 'Продолжить анкету'}
            </button>
          </div>
          <div className={styles.lockedCard}>
            <span className={styles.lock} aria-hidden="true">✳</span>
            <h2>Секретные миссии</h2>
            <p>Три задания на выбор. Выполни хотя бы одно и постарайся остаться незамеченным.</p>
            {guest.completed && <button className={styles.secondary} onClick={() => setScreen('missions')}>Мои миссии</button>}
          </div>
          <p className={styles.accessNote}>Открывай приглашение в этом же браузере, чтобы вернуться к своей анкете.</p>
        </section>}

        {screen === 'answers' && guest && <section className={styles.dashboard}>
          <h1 ref={heading} tabIndex={-1} className={styles.heading}>Твои ответы</h1>
          <p className={styles.body}>Сохранено ответов: {answeredCount} из 8. Пропущенные вопросы можно заполнить позже.</p>
          {guest.question_ids.map((id, position) => <article className={styles.statusCard} key={id}>
            <h2>{questions[id]}</h2>
            <p>{guest.answers[id]?.trim() || 'Вопрос пропущен'}</p>
            {localStorage.getItem(draftKey(guest, position)) !== null && <p>Есть несохранённый черновик. Открой вопрос, чтобы продолжить.</p>}
            <button className={styles.secondary} onClick={() => openQuestion(guest, position, true)}>
              {guest.answers[id]?.trim() ? 'Изменить ответ' : 'Ответить'}
            </button>
          </article>)}
          <button className={styles.primary} onClick={() => setScreen('waiting')}>На мою страницу</button>
        </section>}

        {screen === 'missions' && guest?.completed && <MissionPage heading={heading} onBack={() => setScreen('waiting')} />}
        {screen === 'quiz' && <QuizGame heading={heading} onBack={() => setScreen('invite')} />}

        {error && <div role="alert" className={styles.error}>{error}{screen === 'invite' && <button className={styles.textButton} onClick={() => void restore()}>Повторить</button>}</div>}
      </main>
      <footer className={styles.footer}><div className={styles.checker} aria-hidden="true" />{isDemo && <p>Демо · ответы сохраняются в этом браузере</p>}</footer>
    </div>
  );
}
