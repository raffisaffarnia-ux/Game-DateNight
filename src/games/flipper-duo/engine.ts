export const TABLE_WIDTH = 480;
export const TABLE_HEIGHT = 700;
export const FLIPPER_STEP_SECONDS = 1 / 60;
export const BALL_RADIUS = 8;
export const PADDLE_LENGTH = 70;
export const PADDLE_SPEED = 12;
export const GUIDES = [[35, 500, 148, 590], [391, 500, 332, 590]];
export const BUMPERS = [
  { x: 150, y: 190, radius: 25, points: 100 },
  { x: 330, y: 190, radius: 25, points: 100 },
  { x: 240, y: 285, radius: 28, points: 150 },
  { x: 150, y: 365, radius: 21, points: 75 },
  { x: 330, y: 365, radius: 21, points: 75 },
];
export function paddle(side: "left" | "right", lift: number) {
  const angle = side === "left" ? .38 - .88 * lift : Math.PI - .38 + .88 * lift;
  const x = side === "left" ? 152 : 328;
  return { x, y: 604, endX: x + Math.cos(angle) * PADDLE_LENGTH, endY: 604 + Math.sin(angle) * PADDLE_LENGTH, angle };
}
export function advancePaddle(lift: number, held: boolean, dt: number) {
  return held ? Math.min(1, lift + PADDLE_SPEED * dt) : Math.max(0, lift - PADDLE_SPEED * dt);
}

export type FlipperInput = { left: boolean; right: boolean };
export type FlipperState = {
  status: "playing" | "finished";
  tick: number;
  ballsRemaining: number;
  ballActive: boolean;
  launching: boolean;
  ball: { x: number; y: number; vx: number; vy: number };
  score: number;
  scores_by_player: Record<string, number>;
  combo: number;
  lastHitTick: number;
  lastFlipper: "left" | "right" | null;
  lastEvent: "serve" | "bumper" | "ramp" | "target" | "flipper" | "lost" | null;
  eventId: number;
  rampCooldown: number;
  targetCooldown: number;
  leftHeld: boolean;
  rightHeld: boolean;
  leftLift: number;
  rightLift: number;
  leftHitTick: number;
  rightHitTick: number;
};

export function createFlipperState(playerIds: string[]): FlipperState {
  if (playerIds.length !== 2 || playerIds[0] === playerIds[1]) {
    throw new Error("Flipper Duo braucht genau zwei verschiedene Spieler.");
  }
  return {
    status: "playing",
    tick: 0,
    ballsRemaining: 3,
    ballActive: false,
    launching: false,
    ball: { x: 430, y: 600, vx: 0, vy: 0 },
    score: 0,
    scores_by_player: { [playerIds[0]]: 0, [playerIds[1]]: 0 },
    combo: 0,
    lastHitTick: -10000,
    lastFlipper: null,
    lastEvent: null,
    eventId: 0,
    rampCooldown: 0,
    targetCooldown: 0,
    leftHeld: false,
    rightHeld: false,
    leftLift: 0,
    rightLift: 0,
    leftHitTick: -10000,
    rightHitTick: -10000,
  };
}

export function serveFlipperBall(state: FlipperState): FlipperState {
  if (state.status === "finished" || state.ballActive || state.ballsRemaining <= 0) return state;
  return {
    ...state,
    ballActive: true,
    launching: true,
    ball: { x: 430, y: 600, vx: 0, vy: -760 - ((state.tick + state.ballsRemaining * 13) % 35) },
    lastEvent: "serve",
    eventId: state.eventId + 1,
  };
}

function scoreHit(state: FlipperState, playerId: string, base: number, event: "bumper" | "ramp" | "target" | "flipper"): FlipperState {
  const combo = state.tick - state.lastHitTick <= 180 ? Math.min(5, state.combo + 1) : 1;
  const points = base * combo;
  return {
    ...state,
    score: state.score + points,
    scores_by_player: { ...state.scores_by_player, [playerId]: (state.scores_by_player[playerId] || 0) + points },
    combo,
    lastHitTick: state.tick,
    lastEvent: event,
    eventId: state.eventId + 1,
  };
}

function pointSegmentDistance(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSquared));
  const px = ax + t * dx;
  const py = ay + t * dy;
  return { distance: Math.hypot(x - px, y - py), x: px, y: py, t };
}

function flipperCollision(
  ball: FlipperState["ball"],
  side: "left" | "right",
  before: number,
  lift: number,
  dt: number,
): boolean {
  const p = paddle(side, lift);
  const closest = pointSegmentDistance(ball.x, ball.y, p.x, p.y, p.endX, p.endY);
  const radius = BALL_RADIUS + 8;
  if (closest.distance >= radius) return false;
  const nx = closest.distance > .001 ? (ball.x - closest.x) / closest.distance : 0;
  const ny = closest.distance > .001 ? (ball.y - closest.y) / closest.distance : -1;
  ball.x = closest.x + nx * (radius + .05);
  ball.y = closest.y + ny * (radius + .05);
  // Reflect against the actual moving surface. A held paddle does not add energy.
  const omega = (p.angle - paddle(side, before).angle) / dt;
  const surfaceX = -omega * (closest.y - p.y);
  const surfaceY = omega * (closest.x - p.x);
  const incoming = (ball.vx - surfaceX) * nx + (ball.vy - surfaceY) * ny;
  if (incoming >= 0) return false;
  const rising = lift > before && ny < -.1;
  const impulse = -(1 + (rising ? .7 : .35)) * incoming;
  ball.vx += impulse * nx;
  ball.vy += impulse * ny;
  return rising;
}

function loseBall(state: FlipperState): FlipperState {
  const remaining = Math.max(0, state.ballsRemaining - 1);
  return {
    ...state,
    status: remaining === 0 ? "finished" : "playing",
    ballsRemaining: remaining,
    ballActive: false,
    launching: false,
    ball: { x: 430, y: 600, vx: 0, vy: 0 },
    combo: 0,
    lastHitTick: -10000,
    lastEvent: "lost",
    eventId: state.eventId + 1,
  };
}

export function stepFlipper(state: FlipperState, input: FlipperInput, playerIds: string[]): FlipperState {
  if (state.status === "finished") return state;
  let next: FlipperState = { ...state, ball: { ...state.ball }, tick: state.tick + 1, leftHeld: input.left, rightHeld: input.right };
  if (next.tick - next.lastHitTick > 180) next.combo = 0;
  next.rampCooldown = Math.max(0, next.rampCooldown - 1);
  next.targetCooldown = Math.max(0, next.targetCooldown - 1);
  // Four small collision steps prevent fast balls or swinging paddles tunnelling.
  const dt = FLIPPER_STEP_SECONDS / 4;
  for (let substep = 0; substep < 4; substep++) {
    const leftBefore = next.leftLift ?? 0, rightBefore = next.rightLift ?? 0;
    next.leftLift = advancePaddle(leftBefore, input.left, dt);
    next.rightLift = advancePaddle(rightBefore, input.right, dt);
    if (!state.ballActive) continue;
    next.ball.vy = Math.min(560, next.ball.vy + 420 * dt);
    next.ball.x += next.ball.vx * dt;
    next.ball.y += next.ball.vy * dt;

    // A protected shooter lane delivers the ball above the bumpers first.
    if (next.launching) {
      if (next.ball.y > 112) continue;
      next.launching = false;
      next.ball.x = 385;
      next.ball.vx = -280 - (next.tick % 45);
      next.ball.vy = -140;
    }
    if (next.ball.x > 391 && next.ball.y > 130) {
      next.ball.x = 391; next.ball.vx = -Math.abs(next.ball.vx) * .85;
    }

    if (next.ball.x < 28) { next.ball.x = 28; next.ball.vx = Math.abs(next.ball.vx) * 0.88; }
    if (next.ball.x > 452) { next.ball.x = 452; next.ball.vx = -Math.abs(next.ball.vx) * 0.88; }
    if (next.ball.y < 38) { next.ball.y = 38; next.ball.vy = Math.abs(next.ball.vy) * 0.9; }

    for (const bumper of BUMPERS) {
      const dx = next.ball.x - bumper.x;
      const dy = next.ball.y - bumper.y;
      const distance = Math.hypot(dx, dy);
      const minimum = bumper.radius + BALL_RADIUS;
      if (distance < minimum) {
        const nx = distance ? dx / distance : 0;
        const ny = distance ? dy / distance : -1;
        next.ball.x = bumper.x + nx * minimum;
        next.ball.y = bumper.y + ny * minimum;
        const dot = next.ball.vx * nx + next.ball.vy * ny;
        if (dot > 0) continue;
        next.ball.vx = (next.ball.vx - 2 * dot * nx) * 0.95 + nx * 55;
        next.ball.vy = (next.ball.vy - 2 * dot * ny) * 0.95 + ny * 55;
        const side = next.lastFlipper || (next.ball.x < TABLE_WIDTH / 2 ? "left" : "right");
        const player = playerIds[side === "left" ? 0 : 1];
        next = scoreHit(next, player, bumper.points, "bumper");
        break;
      }
    }

    if (next.targetCooldown === 0) {
      const targetX = [184, 240, 296].find((x) => Math.abs(next.ball.x - x) < 19 && Math.abs(next.ball.y - 450) < 20);
      if (targetX !== undefined) {
        const scorer = next.lastFlipper || (next.ball.x < TABLE_WIDTH / 2 ? "left" : "right");
        next = scoreHit(next, playerIds[scorer === "left" ? 0 : 1], 125, "target");
        next.ball.vy = -Math.max(300, Math.abs(next.ball.vy) * 0.9);
        next.targetCooldown = 32;
      }
    }

    if (next.rampCooldown === 0 && next.ball.x > 58 && next.ball.x < 118 && next.ball.y > 120 && next.ball.y < 255) {
      next = scoreHit(next, playerIds[0], 250, "ramp");
      next.ball.vx = Math.max(150, next.ball.vx);
      next.ball.vy = -Math.max(210, Math.abs(next.ball.vy));
      next.rampCooldown = 90;
    } else if (next.rampCooldown === 0 && next.ball.x > 362 && next.ball.x < 422 && next.ball.y > 120 && next.ball.y < 255) {
      next = scoreHit(next, playerIds[1], 250, "ramp");
      next.ball.vx = -Math.max(150, Math.abs(next.ball.vx));
      next.ball.vy = -Math.max(210, Math.abs(next.ball.vy));
      next.rampCooldown = 90;
    }

    // Lower guides lead falling balls onto the paddles, instead of into an outlane.
    for (const [ax, ay, bx, by] of GUIDES) {
      const contact=pointSegmentDistance(next.ball.x,next.ball.y,ax,ay,bx,by);
      if(contact.distance<12 && next.ball.y<by+12) {
        const length=Math.hypot(bx-ax,by-ay), sign=ax<240?1:-1;
        const nx=(by-ay)/length*sign, ny=-(bx-ax)/length*sign;
        next.ball.x=contact.x+nx*12.05; next.ball.y=contact.y+ny*12.05;
        const approach=next.ball.vx*nx+next.ball.vy*ny;
        if(approach<0){next.ball.vx-=1.4*approach*nx;next.ball.vy-=1.4*approach*ny;}
      }
    }
    const hitLeft = flipperCollision(next.ball, "left", leftBefore, next.leftLift, dt);
    const hitRight = flipperCollision(next.ball, "right", rightBefore, next.rightLift, dt);
    if (hitLeft && next.tick - (next.leftHitTick ?? -10000) > 12) {
      next.leftHitTick = next.tick;
      next = scoreHit(next, playerIds[0], 25, "flipper");
      next.lastFlipper = "left";
    } else if (hitRight && next.tick - (next.rightHitTick ?? -10000) > 12) {
      next.rightHitTick = next.tick;
      next = scoreHit(next, playerIds[1], 25, "flipper");
      next.lastFlipper = "right";
    }

    const speed=Math.hypot(next.ball.vx,next.ball.vy);
    if(speed>800){next.ball.vx*=800/speed;next.ball.vy*=800/speed;}
    if (next.ball.y > TABLE_HEIGHT - 8) return loseBall(next);
  }
  return next;
}
