import { useEffect, useState, type RefObject } from 'react';
import { loadMissions, type Missions } from './storage';
import styles from './App.module.css';

export function MissionPage({ heading, onBack }: { heading: RefObject<HTMLHeadingElement | null>; onBack: () => void }) {
  const [missions, setMissions] = useState<Missions | null>(null);
  const [request, setRequest] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    loadMissions().then(
      data => { if (active) setMissions(data); },
      () => { if (active) setError('Не удалось открыть миссии. Попробуй ещё раз.'); },
    );
    return () => { active = false; };
  }, [request]);

  function retry() {
    setMissions(null);
    setError('');
    setRequest(value => value + 1);
  }

  async function mark(number: number, done: boolean) {
    setSaving(true);
    setError('');
    try { setMissions(await loadMissions({ number, done })); }
    catch { setError('Отметка не сохранилась. Попробуй ещё раз.'); }
    finally { setSaving(false); }
  }

  return <section className={styles.dashboard}>
    <div className={styles.welcome}>
      <p className={styles.eyebrow}>Только для тебя</p>
      <h1 ref={heading} tabIndex={-1} className={styles.heading}>Секретные <em>миссии</em></h1>
    </div>
    {!missions && !error && <p className={styles.body} role="status">Открываем твои миссии…</p>}
    {missions?.status === 'locked' && <div className={styles.statusCard}>
      <h2>Ещё рано</h2>
      <p>Миссии откроются 12 декабря в 18:00 по Москве.</p>
      <button className={styles.secondary} onClick={retry}>Проверить ещё раз</button>
    </div>}
    {missions?.status === 'unavailable' && <div className={styles.statusCard}>
      <h2>Пока нет миссий</h2>
      <p>Открой приглашение в том браузере, где заполнялась анкета. Если ты уже здесь, скажи Ире.</p>
    </div>}
    {missions?.status === 'ready' && <>
      <p className={styles.body}>Выбери хотя бы одну миссию. За каждую выполненную — один балл. Сохрани задания в секрете до финала.</p>
      <p className={styles.missionScore} role="status">Выполнено {missions.done.filter(Boolean).length} из {missions.tasks.length}</p>
      <div className={styles.missionList}>
        {missions.tasks.map((task, index) => <article key={task} className={styles.missionCard}>
          <h2>Миссия {index + 1}</h2>
          <p>{task}</p>
          <label className={styles.missionCheck}>
            <input type="checkbox" checked={missions.done[index]} disabled={saving} onChange={event => void mark(index + 1, event.target.checked)} />
            <span>Миссия выполнена<span className={styles.srOnly}>, задание {index + 1}</span></span>
          </label>
        </article>)}
      </div>
    </>}
    {error && <div className={styles.error} role="alert">
      {error}
      {!missions && <button className={styles.textButton} onClick={retry}>Повторить</button>}
    </div>}
    <button className={styles.textButton} onClick={onBack}>На мою страницу</button>
  </section>;
}
