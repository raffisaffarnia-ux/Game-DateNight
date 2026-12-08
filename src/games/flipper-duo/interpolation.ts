import type { FlipperState } from "./engine";

/** Render between known snapshots; never predict a ball through a wall/bumper. */
export function interpolateFlipper(from: FlipperState, to: FlipperState, progress: number): FlipperState {
  if (from.ballsRemaining !== to.ballsRemaining || from.ballActive !== to.ballActive || to.status === "finished") return to;
  const t = Math.max(0, Math.min(1, progress));
  const mix = (a: number, b: number) => a + (b - a) * t;
  return { ...to, leftLift: mix(from.leftLift ?? 0, to.leftLift ?? 0), rightLift: mix(from.rightLift ?? 0, to.rightLift ?? 0), ball: {
    ...to.ball, x: mix(from.ball.x, to.ball.x), y: mix(from.ball.y, to.ball.y),
  } };
}
