import { useEffect, useRef, useState, type RefObject } from 'react';
import { questions } from './questions';
import { loadQuizGuests, type QuizGuest } from './storage';
import styles from './QuizGame.module.css';

type Entry = { name: string; questionId: number; text: string };
type GuessCard = { type: 'guess'; questionId: number; text: string; correct: string; choices: string[] };
type MatchCard = { type: 'match'; questionId: number; pairs: { name: string; text: string }[]; choices: string[] };
type ChoiceCard = { type: 'choice'; questionId: number; name: string; correct: string; choices: { text: string; owner: string }[] };
type QuizCard = GuessCard | MatchCard | ChoiceCard;
type QuizRounds = QuizCard[][];
const matchLetters = ['А', 'Б', 'В'];

export function QuizGame({ heading, onBack }: { heading: RefObject<HTMLHeadingElement | null>; onBack: () => void }) {
  const [rounds, setRounds] = useState<QuizRounds>([]);
  const [round, setRound] = useState(0);
  const [cardIndex, setCardIndex] = useState(0);
  const [selected, setSelected] = useState('');
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState(false);
  const [scores, setScores] = useState([0, 0]);
  const [activeTeam, setActiveTeam] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [presentation, setPresentation] = useState(false);
  const [finished, setFinished] = useState(false);
  const stage = useRef<HTMLElement>(null);

  useEffect(() => {
    function syncFullscreen() { setPresentation(!!document.fullscreenElement); }
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  async function togglePresentation() {
    if (!document.fullscreenElement) await stage.current?.requestFullscreen?.();
    else await document.exitFullscreen?.();
  }

  async function start() {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const guests = await loadQuizGuests();
      const game = makeRounds(guests);
      setRounds(game);
      setRound(0); setCardIndex(0); setScores([0, 0]); setFinished(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось подготовить квиз.');
    } finally { setLoading(false); }
  }

  function reveal(points: number) {
    setScores(current => current.map((value, i) => i === activeTeam ? value + points : value));
    setRevealed(true);
  }

  function nextCard() {
    setSelected(''); setMatches({}); setRevealed(false);
    if (cardIndex + 1 < rounds[round].length) setCardIndex(value => value + 1);
    else if (round + 1 < rounds.length) { setRound(value => value + 1); setCardIndex(0); }
    else setFinished(true);
  }

  if (!rounds.length) return <section className={styles.panel}>
    <h1 ref={heading} tabIndex={-1} className={styles.heading}>Квиз для вечеринки</h1>
    <p className={styles.copy}>Разделитесь на две команды. Перед проверкой ответа выберите команду, которая отвечает. За верный ответ или пару команда получает один балл.</p>
    <button className={styles.primary} disabled={loading} onClick={() => void start()}>{loading ? 'Загружаем квиз…' : 'Начать квиз'}</button>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <button className={styles.link} onClick={onBack}>К приглашению</button>
  </section>;

  if (finished) return <section className={styles.panel}>
    <p className={styles.eyebrow}>Квиз завершён</p>
    <h1 ref={heading} tabIndex={-1} className={styles.heading}>Итоги игры</h1>
    <div className={styles.finalScores}><p>Команда 1 <strong>{scores[0]}</strong></p><p>Команда 2 <strong>{scores[1]}</strong></p></div>
    <button className={styles.primary} onClick={() => { setRounds([]); setScores([0, 0]); }}>Вернуться</button>
  </section>;

  const card = rounds[round][cardIndex];
  const roundNames = ['Чей это ответ?', 'Соедини пары', 'Угадай ответ человека'];
  const checkedPairs = card.type === 'match' ? card.pairs.filter(pair => matches[pair.name] === pair.text).length : 0;
  return <section ref={stage} className={`${styles.panel} ${styles.stage} ${presentation ? styles.presentation : ''}`}>
    <div className={styles.topline}>
      <p className={styles.eyebrow}>Раунд {round + 1}: {roundNames[round]} · Вопрос {cardIndex + 1} из {rounds[round].length}</p>
      <button className={styles.link} onClick={() => void togglePresentation()}>{presentation ? 'Выйти из показа' : 'На весь экран'}</button>
    </div>
    <div className={styles.scoreboard} aria-label="Счёт">
      {scores.map((score, i) => <button key={i} aria-pressed={activeTeam === i} className={`${styles.team} ${activeTeam === i ? styles.activeTeam : ''}`} onClick={() => setActiveTeam(i)}>Команда {i + 1}: {score}</button>)}
    </div>

    <h1 ref={heading} tabIndex={-1} className={styles.heading}>{questions[card.questionId]}</h1>

    {card.type === 'guess' && <>
      <p className={styles.instruction}>Кто дал этот ответ?</p>
      <blockquote className={styles.answerQuote}>«{card.text}»</blockquote>
      <div className={styles.options}>{card.choices.map(name => <button key={name} disabled={revealed} className={`${styles.option} ${selected === name ? styles.selected : ''}`} onClick={() => setSelected(name)}>{name}</button>)}</div>
      {revealed && <p className={styles.feedback} role="status">Это ответ: {card.correct}</p>}
      {!revealed ? <button className={styles.primary} disabled={!selected} onClick={() => reveal(selected === card.correct ? 1 : 0)}>Проверить ответ</button> : <button className={styles.primary} onClick={nextCard}>Дальше</button>}
    </>}

    {card.type === 'match' && <>
      <p className={styles.instruction}>Подбери букву ответа к каждому имени.</p>
      <ul className={styles.matchChoices}>{card.choices.map((choice, index) => <li key={choice}><strong>{matchLetters[index]}.</strong> {choice}</li>)}</ul>
      <div className={styles.matchList}>{card.pairs.map(pair => (
        <label key={pair.name} className={styles.matchRow}>
          <span>{pair.name}</span>
          <select aria-label={`Ответ участника ${pair.name}`} value={matches[pair.name] ?? ''} disabled={revealed} onChange={event => setMatches(value => ({ ...value, [pair.name]: event.target.value }))}>
            <option value="">Выбери букву</option>
            {card.choices.map((choice, index) => <option key={choice} value={choice}>{matchLetters[index]}</option>)}
          </select>
          {revealed && <small>{matches[pair.name] === pair.text ? 'Верно!' : `Правильный ответ: ${matchLetters[card.choices.indexOf(pair.text)]}`}</small>}
        </label>
      ))}</div>
      {!revealed ? <button className={styles.primary} disabled={Object.keys(matches).length !== card.pairs.length || new Set(Object.values(matches)).size !== card.pairs.length} onClick={() => reveal(checkedPairs)}>Проверить пары</button> : <button className={styles.primary} onClick={nextCard}>Дальше</button>}
    </>}

    {card.type === 'choice' && <>
      <p className={styles.instruction}>Какой из этих ответов принадлежит участнику по имени <strong>{card.name}</strong>?</p>
      <div className={styles.options}>{card.choices.map(choice => <button key={`${choice.owner}-${choice.text}`} disabled={revealed} className={`${styles.option} ${selected === choice.text ? styles.selected : ''}`} onClick={() => setSelected(choice.text)}>{choice.text}</button>)}</div>
      {revealed && <div className={styles.feedback} role="status">{card.choices.map(choice => <p key={choice.owner}><strong>{choice.owner}:</strong> «{choice.text}»</p>)}</div>}
      {!revealed ? <button className={styles.primary} disabled={!selected} onClick={() => reveal(selected === card.correct ? 1 : 0)}>Проверить ответ</button> : <button className={styles.primary} onClick={nextCard}>Дальше</button>}
    </>}
    <button className={styles.link} onClick={onBack}>Выйти из квиза</button>
  </section>;
}

function makeRounds(guests: QuizGuest[]): QuizRounds {
  const entries = shuffle(guests.flatMap(guest => Object.entries(guest.answers)
    .map(([id, text]) => ({ name: guest.name, questionId: Number(id), text: text.trim() }))
    .filter(entry => entry.text && questions[entry.questionId])));
  const names = [...new Set(entries.map(entry => entry.name))];
  if (names.length < 3 || entries.length < 6) throw new Error('Пока мало завершённых анкет для квиза. Нужны ответы хотя бы трёх гостей.');

  const guessCards: GuessCard[] = [];
  for (const entry of entries) {
    const choices = shuffle([entry.name, ...shuffle(names.filter(name => name !== entry.name)).slice(0, 2)]);
    if (choices.length === 3) guessCards.push({ type: 'guess', questionId: entry.questionId, text: entry.text, correct: entry.name, choices });
    if (guessCards.length === 5) break;
  }
  let matchCard: MatchCard | undefined;
  const choiceCards: ChoiceCard[] = [];
  const byQuestion = new Map<number, Entry[]>();
  for (const entry of entries) byQuestion.set(entry.questionId, [...(byQuestion.get(entry.questionId) ?? []), entry]);
  for (const [questionId, answers] of byQuestion) {
    const unique = [...new Map(answers.map(answer => [answer.name, answer])).values()];
    const distinct = [...new Map(unique.map(answer => [answer.text, answer])).values()];
    if (distinct.length < 3) continue;
    if (!matchCard) {
      const pairs = shuffle(distinct).slice(0, 3).map(({ name, text }) => ({ name, text }));
      matchCard = { type: 'match', questionId, pairs, choices: shuffle(pairs.map(pair => pair.text)) };
      continue;
    }
    const [target, ...others] = shuffle(distinct).slice(0, 3);
    const options = shuffle([target, ...others]);
    choiceCards.push({
      type: 'choice',
      questionId,
      name: target.name,
      correct: target.text,
      choices: options.map(answer => ({ text: answer.text, owner: answer.name })),
    });
    if (choiceCards.length === 5) break;
  }
  if (!matchCard || !choiceCards.length) throw new Error('Для квиза нужны хотя бы два вопроса с тремя разными ответами.');
  return [guessCards, [matchCard], choiceCards];
}

function shuffle<T>(values: T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
