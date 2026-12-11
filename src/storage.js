/**
 * High-score persistence in localStorage. No server, no API.
 */

const SCORES_KEY = 'george-block-game.highscores';
const NAME_KEY = 'george-block-game.name';
export const MAX_SCORES = 10;

function sanitise(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e) => e && typeof e.name === 'string' && Number.isFinite(e.score))
    .map((e) => ({ name: e.name, score: e.score, date: typeof e.date === 'string' ? e.date : null }))
    .sort((a, b) => b.score - a.score || (a.date ?? '').localeCompare(b.date ?? ''))
    .slice(0, MAX_SCORES);
}

export function loadScores() {
  try {
    return sanitise(JSON.parse(localStorage.getItem(SCORES_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

/** Persists a score. Returns the new leaderboard and the entry's index (-1 if it missed the top list). */
export function saveScore({ name, score }) {
  const entry = { name: name.trim() || 'Player', score, date: new Date().toISOString() };
  const scores = sanitise([...loadScores(), entry]);
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(scores));
  } catch {
    // Storage may be unavailable (private mode / quota) – the game still works.
  }
  // `sanitise` rebuilds the entries, so find ours by value rather than by identity.
  const index = scores.findIndex((s) => s.date === entry.date && s.name === entry.name && s.score === entry.score);
  return { scores, index };
}

export function qualifies(score) {
  const scores = loadScores();
  return scores.length < MAX_SCORES || score > scores[scores.length - 1].score;
}

export function getLastName() {
  return localStorage.getItem(NAME_KEY) ?? '';
}

export function setLastName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // ignore
  }
}
