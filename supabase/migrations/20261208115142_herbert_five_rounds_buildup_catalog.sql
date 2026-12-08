-- Guarded, additive replacements preserve existing authorization and transaction locks.
-- No cards are recreated or recycled during a round. Finished rounds still deal a new deck.
do $migration$
declare definition text;
begin
  definition:=replace(pg_get_functiondef('public.herbert_action(uuid,uuid,bigint,text,jsonb)'::regprocedure),chr(13),'');
  if position($old$   if h.phase not in ('peek','turn','drawn') then raise exception 'Die Runde ist vorbei'; end if;
   h.caller:=me;
   if h.phase='drawn' and h.turn_user=me then
     h.discards:=array_append(h.discards,h.drawn);h.drawn:=null;
   end if;
   -- An already drawn opponent card belongs to their final turn.
   h.turn_user:=other;
   h.phase:=case when h.drawn is not null then 'drawn' else 'turn' end;
$old$ in definition)=0 then raise exception 'Unexpected Herbert function version'; end if;
  definition:=replace(definition,$old$   if h.phase not in ('peek','turn','drawn') then raise exception 'Die Runde ist vorbei'; end if;
   h.caller:=me;
   if h.phase='drawn' and h.turn_user=me then
     h.discards:=array_append(h.discards,h.drawn);h.drawn:=null;
   end if;
   -- An already drawn opponent card belongs to their final turn.
   h.turn_user:=other;
   h.phase:=case when h.drawn is not null then 'drawn' else 'turn' end;
$old$,$new$   if h.turn_user<>me then raise exception 'Du bist noch nicht am Zug'; end if;
   if h.phase<>'turn' then raise exception 'FERTIG ist nur am Anfang deines Zuges möglich'; end if;
   h.caller:=me;
   h.turn_user:=other;
   h.phase:='turn';
$new$);
  definition:=replace(definition,$old$     if cardinality(h.deck)=0 and cardinality(h.discards)>1 then
       h.deck:=private.herbert_shuffle(h.discards[1:cardinality(h.discards)-1]);
       h.discards:=array[h.discards[cardinality(h.discards)]];
     end if;
$old$,'');
  definition:=replace(definition,'h.round_no>=10','h.round_no>=5');
  execute definition;
  definition:=replace(pg_get_functiondef('private.herbert_publish(uuid,text)'::regprocedure),chr(13),'');
  definition:=replace(replace(definition,'total_rounds=10','total_rounds=5'),'h.round_no=10','h.round_no>=5');
  execute definition;
end $migration$;
-- Re-entering a game from the library starts fresh; reconnecting keeps the
-- current session. Preserve old rows/results without granting abandonment rewards.
create or replace function public.select_game(target uuid, game text, wheel_mode boolean) returns void
language plpgsql security definer set search_path='' as $$
declare r public.rooms; sid uuid;
begin
 select * into r from public.rooms where id=target for update;
 if not public.is_room_member(target) then raise exception 'Raum nicht verfügbar'; end if;
 if game is null then
   if r.current_game='buildup' then
     delete from private.buildup_entries where room_id=target;
     delete from public.game_states where room_id=target and game_id='buildup';
   end if;
   update public.rooms set active_session_id=null,current_game=null where id=target;
 elsif game='buildup' then
   if (select count(*) from public.room_members where room_id=target)<>2 then raise exception 'Ihr braucht beide Plätze'; end if;
   if r.current_game='buildup' then return; end if;
   delete from private.buildup_entries where room_id=target;
   delete from public.game_states where room_id=target and game_id='buildup';
   insert into public.game_states(room_id,game_id,state,revision) values(target,'buildup',jsonb_build_object('session',gen_random_uuid(),'phase','setup','round',0,'topics','[]'::jsonb,'history','[]'::jsonb,'done','[]'::jsonb,'ready','[]'::jsonb,'wheel_mode',coalesce(wheel_mode,false)),1);
   update public.rooms set active_session_id=null,current_game='buildup' where id=target;
 elsif r.active_session_id is not null and r.current_game=game then
   return; -- concurrent selection/reconnect must not deal a second session
 else
   sid:=public.open_game(target,game,true);
   update public.game_sessions set state=state||jsonb_build_object('wheel_mode',coalesce(wheel_mode,false)),revision=revision+1 where id=sid;
 end if;
end; $$;
revoke all on function public.select_game(uuid,text,boolean) from public,anon;
grant execute on function public.select_game(uuid,text,boolean) to authenticated;

do $migration$
declare definition text;
begin
 definition:=replace(pg_get_functiondef('public.buildup_move(uuid,text,jsonb)'::regprocedure),chr(13),'');
 definition:=replace(definition,$old$    return;
  end if;$old$,$new$    update public.rooms set current_game=null where id=target and current_game='buildup';
    return;
  end if;$new$);
 definition:=replace(definition,$old$s := jsonb_build_object('session',gen_random_uuid(),'settings'$old$,$new$s := jsonb_build_object('wheel_mode',coalesce(s->'wheel_mode','false'::jsonb),'session',gen_random_uuid(),'settings'$new$);
 definition:=replace(definition,$old$  insert into public.game_states(room_id,game_id,state,revision) values(target,'buildup',s,1)$old$,$new$  update public.rooms set current_game='buildup',active_session_id=null where id=target;
  insert into public.game_states(room_id,game_id,state,revision) values(target,'buildup',s,1)$new$);
 execute definition;
end $migration$;
