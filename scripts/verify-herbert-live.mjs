import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const clients = [0,1].map(()=>createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}));
const rpc=async(c,name,args={})=>{const r=await c.rpc(name,args);if(r.error)throw Error(r.error.message);return r.data;};
let room;const users=[];
try {
 for(const c of clients){const r=await c.auth.signInAnonymously();if(r.error)throw r.error;users.push(r.data.user.id);}
 room=await rpc(clients[0],'create_room',{player_name:'Regeltest A'});
 const code=(await clients[0].from('rooms').select('code').eq('id',room).single()).data.code;
 await rpc(clients[1],'join_room',{invite_code:code,player_name:'Regeltest B'});
 const id=await rpc(clients[0],'open_game',{target:room,game:'herbert',replay:true});
 const read=async(c=clients[0])=>{const r=await c.from('game_sessions').select('state,status,revision,total_rounds').eq('id',id).single();if(r.error)throw r.error;return r.data;};
 const act=async(i,action,payload={})=>rpc(clients[i],'herbert_action',{target:id,request_id:randomUUID(),expected_revision:(await read()).revision,action,payload});
 for(let round=1;round<=5;round++){
  await assert.rejects(act(0,'call'));
  for(const seat of [0,1]){await act(seat,'peek');await act(seat,'ready');}
  const caller=(round-1)%2,other=1-caller;
  await assert.rejects(act(other,'call'),/am Zug/);
  if(round===1){
   await act(caller,'draw');await assert.rejects(act(caller,'call'),/Anfang/);
   const drawn=(await rpc(clients[caller],'herbert_view',{target:id})).drawn;
   assert.equal((await rpc(clients[other],'herbert_view',{target:id})).drawn,null);
   await act(caller,'discard');await act(other,'take_discard');
   assert.equal((await rpc(clients[other],'herbert_view',{target:id})).drawn,drawn);
   await act(other,'discard');
  }
  await act(caller,'call');await act(other,'draw');await act(other,'discard');
  await new Promise(resolve=>setTimeout(resolve,2200));await act(0,'settle');
  const end=await read();assert.equal(end.state.phase,'finished');assert.equal(end.total_rounds,5);
  assert.equal(end.state.history.length,round);assert.equal(end.status,round===5?'finished':'playing');
  assert.deepEqual(end.state,(await read(clients[1])).state);
  if(round<5)await act(0,'next_round');else await assert.rejects(act(0,'next_round'),/Keine nächste/);
 }
 console.log(JSON.stringify({result:'PASS',fiveRounds:true,offTurnCallRejected:true,privateDraw:true,discardStack:true,twoClientsAgree:true}));
} finally { if(room)await rpc(clients[0],'close_my_rooms');for(const c of clients)await c.auth.signOut(); }
