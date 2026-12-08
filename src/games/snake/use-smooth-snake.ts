"use client";
import { useEffect, useRef, useState } from "react";
import type { SnakeState } from "./types";
import { tickIntervalMs } from "./engine";
import { interpolateSnake } from "./interpolation";
export function useSmoothSnake(state: SnakeState | null, paused: boolean) {
  const [shown, setShown] = useState(state);
  const prior = useRef(state);
  useEffect(() => {
    const from = prior.current;
    prior.current = state;
    if (!from || !state || paused || state.tick !== from.tick + 1 || state.status === "finished" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(state); return;
    }
    const duration = tickIntervalMs(Object.values(from.snakes).reduce((sum, s) => sum + s.score, 0));
    const start = performance.now();
    let frame = 0;
    const animate = (time: number) => {
      const t = Math.min(1, (time - start) / duration);
      setShown(interpolateSnake(from, state, t));
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    setShown(interpolateSnake(from, state, 0));
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [state, paused]);
  return shown;
}
