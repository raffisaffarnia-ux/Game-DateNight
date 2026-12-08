import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './database.ts';
test('BuildUp catalog selection is shared, keeps wheel mode and exits cleanly',async()=>{
 const {db,as,room}=await database();
 try{
  const select=(game:string|null,wheel=false)=>db.query('select public.select_game($1,$2,$3)',[room,game,wheel]);
  const read=async()=> (await db.query<{state:{session:string;wheel_mode:boolean;phase:string;round:number}}>("select state from public.game_states where room_id=$1 and game_id='buildup'",[room])).rows[0].state;
  await select('buildup',true);const initial=await read();assert.equal(initial.wheel_mode,true);
  await as(1);await select('buildup',true);assert.equal((await read()).session,initial.session);
  const r=(await db.query<{current_game:string;active_session_id:string|null}>('select current_game,active_session_id from public.rooms where id=$1',[room])).rows[0];
  assert.equal(r.current_game,'buildup');assert.equal(r.active_session_id,null);
  await as(0);await db.query("select public.buildup_move($1,'start',$2)",[room,JSON.stringify({mode:'same',rounds:3,topics:['room','date'],session:initial.session})]);
  assert.equal((await read()).wheel_mode,true);
  const started=await read();await as(1);await db.query("select public.buildup_move($1,'leave',$2)",[room,JSON.stringify({session:started.session,phase:started.phase,round:0})]);
  assert.equal((await db.query<{current_game:string|null}>('select current_game from public.rooms where id=$1',[room])).rows[0].current_game,null);
  await select('herbert');assert.ok((await db.query<{active_session_id:string}>('select active_session_id from public.rooms where id=$1',[room])).rows[0].active_session_id);
  await as(2);await assert.rejects(select('buildup'),/Raum/);
 }finally{await db.close();}
});
