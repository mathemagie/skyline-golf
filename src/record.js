export const BALLS_PER_ROUND = 20;
const bestKey = `skylineGolfBest${BALLS_PER_ROUND}`;
const shotsKey = `skylineGolfShots${BALLS_PER_ROUND}`;
export const STREAK_STEP = 25;
export const PANE_POINTS = { regular: 100, gold: 300 };
export const GOLD_PANES = [13, 28, 51];
const maxScore = 2 * (
  PANE_POINTS.regular * BALLS_PER_ROUND +
  (PANE_POINTS.gold - PANE_POINTS.regular) * GOLD_PANES.length +
  STREAK_STEP * BALLS_PER_ROUND * (BALLS_PER_ROUND - 1) / 2
);

export function readRecord() {
  let best = 0;
  try {
    const saved = Number(localStorage[bestKey]);
    if (Number.isSafeInteger(saved) && saved > 0) best = saved;
    const shots = JSON.parse(localStorage[shotsKey] || "null");
    if (
      Array.isArray(shots) &&
      shots.length === BALLS_PER_ROUND &&
      shots.at(-1) === best &&
      shots.every((n, i) => Number.isSafeInteger(n) && n >= (shots[i - 1] ?? 0))
    ) return { best, shots };
  } catch {
    // Storage can be blocked, or an older record may have no usable history.
  }
  return { best, shots: null };
}

export function finishRound(record, shots) {
  const score = shots.at(-1);
  if (score < record.best || (score === record.best && record.shots)) return record;
  try {
    localStorage[bestKey] = String(score);
    localStorage[shotsKey] = JSON.stringify(shots);
  } catch {
    // Keep the new reference for replays even with storage disabled.
  }
  return { best: score, shots };
}

export function resultMessage(score, previousBest) {
  if (score === maxScore) return "Partie parfaite ! Score maximum atteint.";
  if (previousBest === maxScore)
    return `Encore ${maxScore - score} pts pour égaler ton record.`;
  if (score > previousBest) return "Nouveau record !";
  if (!previousBest) return "Vise le vert pour briser ta première vitre !";
  if (score === previousBest) return "Record égalé !";
  // All scores are multiples of 25. Matching the record doesn't beat it.
  const needed = previousBest - score + STREAK_STEP;
  if (needed <= previousBest * 0.1)
    return `Il te manquait seulement ${needed} pts pour battre ton record !`;
  return `Encore ${needed} pts pour battre ton record.`;
}
