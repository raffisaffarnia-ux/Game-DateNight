import test from "node:test";
import assert from "node:assert/strict";
import { createFlipperState, serveFlipperBall, stepFlipper, paddle, PADDLE_LENGTH } from "../src/games/flipper-duo/engine.ts";
import { interpolateFlipper } from "../src/games/flipper-duo/interpolation.ts";

const players = ["alex", "sam"];

test("serve is one-shot and a bumper awards points to a player", () => {
  let state = createFlipperState(players);
  state = serveFlipperBall(state);
  assert.equal(state.ballActive, true);
  assert.equal(serveFlipperBall(state), state);
  state = { ...state, launching: false, ball: { x: 150, y: 158, vx: 0, vy: 100 } };
  state = stepFlipper(state, { left: false, right: false }, players);
  assert.ok(state.score > 0);
  assert.equal(state.scores_by_player.alex, state.score);
  assert.equal(state.lastEvent, "bumper");
});

test("quick follow-up hits build a combo and both players contribute", () => {
  let state = createFlipperState(players);
  state = serveFlipperBall(state);
  state = { ...state, launching: false, ball: { x: 150, y: 158, vx: 0, vy: 100 } };
  state = stepFlipper(state, { left: false, right: false }, players);
  const first = state.score;
  state = { ...state, launching: false, lastFlipper: "right", ball: { x: 330, y: 158, vx: 0, vy: 100 } };
  state = stepFlipper(state, { left: false, right: false }, players);
  assert.equal(state.combo, 2);
  assert.ok(state.score > first);
  assert.ok(state.scores_by_player.sam > 0);
});

test("a round ends cleanly after the third lost ball", () => {
  let state = createFlipperState(players);
  for (let lost = 1; lost <= 3; lost++) {
    state = serveFlipperBall(state);
    state = { ...state, launching: false, ball: { x: 240, y: 694, vx: 0, vy: 0 } };
    state = stepFlipper(state, { left: false, right: false }, players);
    assert.equal(state.ballsRemaining, 3 - lost);
  }
  assert.equal(state.status, "finished");
  assert.equal(state.ballActive, false);
  assert.equal(serveFlipperBall(state), state);
});


test("a real serve reaches the scoring field without a forced ball position", () => {
 let state=serveFlipperBall(createFlipperState(players));
 let highest=state.ball.y;
 for(let tick=0;tick<600 && state.ballActive;tick++) {
   state=stepFlipper(state,{left:false,right:false},players);
   highest=Math.min(highest,state.ball.y);
 }
 assert.ok(highest<400,"the launch must reach the bumpers, not fall straight into the drain");
 assert.ok(state.score>0,"the normal launch path should reach a scoring obstacle");
});
test("holding an unrelated flipper does not steal the previous player's next bumper", () => {
 let state=serveFlipperBall(createFlipperState(players));
 state={...state,launching:false,lastFlipper:"right",ball:{x:330,y:158,vx:0,vy:100}};
 state=stepFlipper(state,{left:true,right:false},players);
 assert.equal(state.lastFlipper,"right");
 assert.equal(state.scores_by_player.alex,0);
 assert.ok(state.scores_by_player.sam>0);
});

test("varied serves reach the playfield and both paddles can rescue a falling ball",()=>{
 const velocities=new Set<string>();
 for(let launch=0;launch<30;launch++){
  let state=serveFlipperBall({...createFlipperState(players),tick:launch*37});
  velocities.add(`${state.ball.vx},${state.ball.vy}`);
  let top=state.ball.y;
  for(let frame=0;frame<240&&state.ballActive;frame++){
   state=stepFlipper(state,{left:frame%24<12,right:frame%24>=12},players);
   top=Math.min(top,state.ball.y);
   assert.ok(Number.isFinite(state.ball.x)&&Number.isFinite(state.ball.y));
  }
  assert.ok(top<400,`launch ${launch} reaches the playfield`);
 }
 assert.ok(velocities.size>10);
 for(const side of ["left","right"] as const){
  let state=serveFlipperBall(createFlipperState(players));
  state={...state,launching:false,ball:{x:side==="left"?195:285,y:600,vx:0,vy:200}};
  for(let i=0;i<6;i++) state=stepFlipper(state,{left:side==="left",right:side==="right"},players);
  assert.equal(state.lastFlipper,side);
  assert.ok(state.ball.vy<0);
 }
});

test("resting paddles do not keep a ball alive and scoring indefinitely",()=>{
 let state=serveFlipperBall(createFlipperState(players));
 for(let frame=0;frame<1800&&state.ballActive;frame++)state=stepFlipper(state,{left:false,right:false},players);
 assert.equal(state.ballActive,false,"without a player rescue the ball must drain");
 assert.equal(state.ballsRemaining,2);
});

test("the ball waits for an explicit launch while paddles can be tested beforehand", () => {
 let state=createFlipperState(players);
 const ball={...state.ball};
 for(let i=0;i<600;i++)state=stepFlipper(state,{left:true,right:false},players);
 assert.deepEqual(state.ball,ball);
 assert.equal(state.ballActive,false);assert.equal(state.ballsRemaining,3);
 assert.equal(state.leftLift,1);assert.equal(state.rightLift,0);
});

test("paddles rotate progressively at constant length and release fully",()=>{
 let state=createFlipperState(players);
 state=stepFlipper(state,{left:true,right:true},players);
 assert.ok(state.leftLift>0&&state.leftLift<1,"no instantaneous teleport");
 for(const side of ['left','right'] as const)for(const lift of [0,.25,.5,.75,1]){
  const p=paddle(side,lift);assert.ok(Math.abs(Math.hypot(p.endX-p.x,p.endY-p.y)-PADDLE_LENGTH)<.001);
 }
 for(let i=0;i<8;i++)state=stepFlipper(state,{left:false,right:false},players);
 assert.equal(state.leftLift,0);assert.equal(state.rightLift,0);
});

test("a launch uses the protected lane and cannot immediately drain",()=>{
 for(let seed=0;seed<40;seed++){
  let state=serveFlipperBall({...createFlipperState(players),tick:seed*37});
  let reachedTop=false;
  for(let i=0;i<180;i++){
   state=stepFlipper(state,{left:false,right:false},players);
   if(state.launching)assert.equal(state.ball.x,430);
   reachedTop ||= state.ball.y<130;
   assert.equal(state.ballActive,true,`serve ${seed} should give players time to react`);
  }
  assert.ok(reachedTop);
 }
});

test("holding a paddle does not repeatedly inject energy or farm paddle hits",()=>{
 let state={...createFlipperState(players),ballActive:true,leftHeld:true,leftLift:1,ball:{x:190,y:560,vx:0,vy:350}};
 for(let i=0;i<120;i++)state=stepFlipper(state,{left:true,right:false},players);
 assert.equal(state.leftHitTick,-10000);
 for(let i=0;i<1800&&state.ballActive;i++)state=stepFlipper(state,{left:false,right:false},players);
 assert.equal(state.ballActive,false,"releasing must let a trapped ball go");
});

test("high speed contact cannot tunnel through either swinging paddle",()=>{
 for(const side of ['left','right'] as const){
  let state={...createFlipperState(players),ballActive:true,ball:{x:side==='left'?195:285,y:580,vx:0,vy:800}};
  for(let i=0;i<6;i++)state=stepFlipper(state,{left:side==='left',right:side==='right'},players);
  assert.equal(state.lastFlipper,side);assert.ok(state.ball.vy<0);
 }
});

test("remote rendering interpolates known positions and never extrapolates through collisions",()=>{
 const from=serveFlipperBall(createFlipperState(players));
 const to={...from,tick:from.tick+3,ball:{...from.ball,x:400,y:550,vx:-500,vy:200},leftLift:1};
 const middle=interpolateFlipper(from,to,.5);
 assert.equal(middle.ball.x,415);assert.equal(middle.ball.y,575);assert.equal(middle.leftLift,.5);
 assert.equal(interpolateFlipper(from,to,10).ball.x,400);
 assert.equal(from.leftLift,0);assert.equal(from.ball.x,430);
 const lost={...to,ballsRemaining:2,ballActive:false};
 assert.equal(interpolateFlipper(to,lost,.5),lost);
});
