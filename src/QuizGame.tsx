import { useEffect, useRef, useState, type RefObject } from 'react';
import { questions } from './questions';
import { loadQuizEntries, type QuizEntry } from './storage';
import styles from './QuizGame.module.css';

type GuessCard = { type: 'guess'; questionId: number; text: string; correct: string; choices: string[] };
type MatchCard = { type: 'match'; questionId: number; pairs: { name: string; text: string }[]; choices: string[] };
type ChoiceCard = { type: 'choice'; questionId: number; name: string; correct: string; choices: { text: string; owner: string }[] };
type QuizCard = GuessCard | MatchCard | ChoiceCard | { type: 'live'; questionId: number };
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
  const [playingExtra, setPlayingExtra] = useState(false);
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

  async function start(extra = false) {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const entries = await loadQuizEntries(extra);
      const game = makeRounds(entries, extra);
      setRounds(game);
      setPlayingExtra(extra);
      setActiveTeam(0);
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
    <button className={styles.link} disabled={loading} onClick={() => void start(true)}>Дополнительная игра</button>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <button className={styles.link} onClick={onBack}>К приглашению</button>
  </section>;

  if (finished) return <section className={styles.panel}>
    <p className={styles.eyebrow}>Квиз завершён</p>
    <h1 ref={heading} tabIndex={-1} className={styles.heading}>Итоги игры</h1>
    <div className={styles.finalScores}><p>Команда 1 <strong>{scores[0]}</strong></p><p>Команда 2 <strong>{scores[1]}</strong></p></div>
    {!playingExtra && <button className={styles.primary} disabled={loading} onClick={() => void start(true)}>{loading ? 'Загружаем квиз…' : 'Дополнительная игра'}</button>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    <button className={styles.link} disabled={loading} onClick={() => { setRounds([]); setScores([0, 0]); setError(''); }}>Вернуться</button>
  </section>;

  const card = rounds[round][cardIndex];
  const roundNames = ['Чей это ответ?', 'Соедини пары', 'Угадай ответ человека'];
  let cardLabel = `Раунд ${round + 1}: ${roundNames[round]} · Вопрос ${cardIndex + 1} из ${rounds[round].length}`;
  if (playingExtra) cardLabel = `Дополнительная игра · Карточка ${cardIndex + 1} из ${rounds[round].length}`;
  if (card.type === 'live') cardLabel = 'Бонус · Вопрос всем';
  const checkedPairs = card.type === 'match' ? card.pairs.filter(pair => matches[pair.name] === pair.text).length : 0;
  return <section ref={stage} className={`${styles.panel} ${styles.stage} ${presentation ? styles.presentation : ''}`}>
    <div className={styles.topline}>
      <p className={styles.eyebrow}>{cardLabel}</p>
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
    {card.type === 'live' && <>
      <p className={styles.instruction}>Каждый может ответить вслух. Этот вопрос без баллов.</p>
      <button className={styles.primary} onClick={nextCard}>Посмотреть итог</button>
    </>}
    <button className={styles.link} onClick={onBack}>Выйти из квиза</button>
  </section>;
}

function makeRounds(entries: QuizEntry[], extra: boolean): QuizRounds {
  const names = [...new Set(entries.map(entry => entry.name))];
  if (names.length < 3) throw new Error('В подборке не хватило участников для квиза.');
  const groups = new Map<string, QuizEntry[]>();
  for (const entry of entries) {
    const key = `${entry.question_id}:${entry.batch ?? 0}`;
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }

  const guessCards: GuessCard[] = [];
  const matchCards: MatchCard[] = [];
  const choiceGroups: QuizEntry[][] = [];
  for (const group of groups.values()) {
    const [entry] = group;
    const questionId = entry.question_id;
    if (entry.format === 'guess') {
      const choices = shuffle([entry.name, ...shuffle(names.filter(name => name !== entry.name)).slice(0, 2)]);
      guessCards.push({ type: 'guess', questionId, text: entry.answer, correct: entry.name, choices });
    } else if (entry.format === 'match') {
      const pairs = shuffle(group.map(({ name, answer }) => ({ name, text: answer })));
      matchCards.push({ type: 'match', questionId, pairs, choices: shuffle(pairs.map(pair => pair.text)) });
    } else {
      choiceGroups.push(group);
    }
  }
  if (!extra && (guessCards.length !== 7 || matchCards.length !== 6 || choiceGroups.length !== 6)) {
    throw new Error('В подборке не хватило карточек для всех раундов.');
  }

  const featured = new Set([...guessCards.map(card => card.correct), ...matchCards.flatMap(card => card.pairs.map(pair => pair.name))]);
  const choiceCards: ChoiceCard[] = shuffle(choiceGroups).map(group => {
    const options = shuffle(group);
    const target = options.find(option => !featured.has(option.name)) ?? options[0];
    featured.add(target.name);
    return {
      type: 'choice',
      questionId: target.question_id,
      name: target.name,
      correct: target.answer,
      choices: options.map(option => ({ text: option.answer, owner: option.name })),
    };
  });
  if (extra) {
    const sets = [shuffle(guessCards), shuffle(matchCards), choiceCards];
    const cards: QuizCard[] = [];
    const longest = Math.max(...sets.map(set => set.length));
    for (let index = 0; index < longest; index++) {
      for (const set of sets) {
        const card = set[index];
        if (card) cards.push(card);
      }
    }
    return [cards];
  }
  return [shuffle(guessCards), shuffle(matchCards), choiceCards, [{ type: 'live', questionId: 19 }]];
}

function shuffle<T>(values: T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
