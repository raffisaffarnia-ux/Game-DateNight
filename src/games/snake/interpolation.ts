import type { SnakeState } from "./types";
/** Rendering only: no interpolated coordinate is sent to the authoritative simulation. */
export function interpolateSnake(from: SnakeState, to: SnakeState, progress: number): SnakeState {
  const t = Math.max(0, Math.min(1, progress));
  if (to.tick !== from.tick + 1 || to.status === "finished") return to;
  return { ...to, snakes: Object.fromEntries(Object.entries(to.snakes).map(([id, snake]) => {
    const old = from.snakes[id];
    if (!old) return [id, snake];
    return [id, { ...snake, body: snake.body.map((point, index) => {
      const previous = old.body[Math.min(index, old.body.length - 1)];
      return { x: previous.x + (point.x - previous.x) * t, y: previous.y + (point.y - previous.y) * t };
    }) }];
  })) };
}
