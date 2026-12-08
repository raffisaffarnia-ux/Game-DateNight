import test from "node:test";
import assert from "node:assert/strict";
import {
  initialSnake,
  tick,
  queueTurn,
  validSnapshot,
} from "../src/games/snake/engine.ts";
import type { Direction } from "../src/games/snake/types.ts";
import { tickIntervalMs } from "../src/games/snake/engine.ts";
test("Snake is deterministic, grows and rejects reversals and double turns", () => {
  const a = initialSnake(["a", "b"], 123);
  assert.deepEqual(a, initialSnake(["a", "b"], 123));
  a.food = { x: 6, y: 7 };
  const b = tick(a);
  assert.equal(b.snakes.a.score, 1);
  assert.equal(b.snakes.a.body.length, 4);
  assert.equal(a.tick, 0);
  const q: Partial<Record<string, Direction>> = {};
  queueTurn(a, q, "a", "left");
  assert.deepEqual(q, {});
  queueTurn(a, q, "a", "up");
  queueTurn(a, q, "a", "left");
  assert.equal(q.a, "up");
  assert.ok(validSnapshot(b, ["a", "b"]));
  assert.equal(validSnapshot({ ...b, tick: -1 }, ["a", "b"]), false);
});
test("Snake dies at walls and resolves body and head collisions", () => {
  let s = initialSnake(["a", "b"], 1);
  s.snakes.a.body = [
    { x: 23, y: 7 },
    { x: 22, y: 7 },
  ];
  assert.equal(tick(s).status, "finished");
  assert.equal(tick(s).snakes.a.alive, false);
  s.snakes.a.body = [
    { x: 0, y: 0 },
    { x: 0, y: 1 },
  ];
  s.snakes.a.direction = "up";
  assert.equal(tick(s).snakes.a.alive, false);
  s = initialSnake(["a", "b"], 1);
  s.snakes.a.body = [
    { x: 4, y: 4 },
    { x: 4, y: 5 },
    { x: 5, y: 5 },
    { x: 5, y: 4 },
    { x: 6, y: 4 },
  ];
  assert.equal(tick(s).snakes.a.alive, false);
  s = initialSnake(["a", "b"], 1);
  s.snakes.b.body = [
    { x: 6, y: 6 },
    { x: 6, y: 7 },
    { x: 6, y: 8 },
  ];
  assert.equal(tick(s).snakes.a.alive, false);
  s = initialSnake(["a", "b"], 1);
  s.snakes.b.body = [
    { x: 7, y: 7 },
    { x: 8, y: 7 },
  ];
  assert.equal(tick(s).winner, null);
  assert.equal(tick(s).status, "finished");
  s = initialSnake(["a", "b"], 1);
  s.snakes.b.body = [
    { x: 6, y: 7 },
    { x: 7, y: 7 },
  ];
  assert.equal(tick(s).winner, null);
  assert.equal(tick(s).snakes.a.alive, false);
});
test("team snakes pass through each other and share a goal, but self collision ends the run", () => {
  let s = initialSnake(["a", "b"], 7, "together");
  s.snakes.b.body = [
    { x: 6, y: 7 },
    { x: 7, y: 7 },
    { x: 8, y: 7 },
  ];
  assert.equal(tick(s).status, "playing");
  assert.equal(tick(s).snakes.a.alive, true);
  s.snakes.b.body = [
    { x: 7, y: 7 },
    { x: 8, y: 7 },
  ];
  s.food = { x: 6, y: 7 };
  const sharedApple = tick(s);
  assert.equal(sharedApple.snakes.a.score + sharedApple.snakes.b.score, 1);
  s = initialSnake(["a", "b"], 7, "together");
  s.snakes.a.score = 10;
  s.snakes.b.score = 9;
  s.food = { x: 6, y: 7 };
  const won = tick(s);
  assert.equal(won.status, "playing");
  assert.equal(won.winner, null);
  assert.equal(won.snakes.a.score + won.snakes.b.score, 20);
  s = initialSnake(["a", "b"], 7, "together");
  s.snakes.a.body = [
    { x: 4, y: 4 },
    { x: 4, y: 5 },
    { x: 5, y: 5 },
    { x: 5, y: 4 },
    { x: 6, y: 4 },
  ];
  assert.equal(tick(s).status, "finished");
  assert.equal(tick(s).winner, null);
});
test("Food never spawns inside either snake", () => {
  for (let seed = 1; seed < 200; seed++) {
    const s = initialSnake(["a", "b"], seed);
    assert.ok(
      !Object.values(s.snakes).some((a) =>
        a.body.some((p) => p.x === s.food.x && p.y === s.food.y),
      ),
    );
  }
});

test("Snake starts gently and speeds up gradually as hearts are collected", () => {
  assert.equal(tickIntervalMs(0), 360);
  assert.equal(tickIntervalMs(1), 348);
  assert.equal(tickIntervalMs(20), 120);
  assert.equal(tickIntervalMs(100), 120);
});

import { nextTeamGoal } from "../src/games/snake/engine.ts";
import { interpolateSnake } from "../src/games/snake/interpolation.ts";
test("team targets keep increasing and never finish the round", () => {
 for (const goal of [10,20,30,100]) {
  const s = initialSnake(["a","b"], 10, "together");
  s.snakes.a.score=goal-1;s.food={x:6,y:7};
  const next=tick(s);assert.equal(next.status,"playing");assert.equal(nextTeamGoal(goal),goal+10);
 }
});
test("rendering interpolates between ticks without changing authoritative cells", () => {
 const from=initialSnake(["a","b"],123), to=tick(from);
 for (const t of [.1,.25,.5,.75,.9]) assert.equal(interpolateSnake(from,to,t).snakes.a.body[0].x,5+t);
 assert.equal(from.snakes.a.body[0].x,5);assert.equal(to.snakes.a.body[0].x,6);
 assert.equal(interpolateSnake(from,{...to,tick:20},.5).snakes.a.body[0].x,6);
});
