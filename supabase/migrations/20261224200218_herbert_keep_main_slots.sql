-- Positions 0..3 are the permanent 2x2 memory grid. Reuse only side slots.
do $migration$
declare
  body text := pg_get_functiondef('public.herbert_action(uuid,uuid,bigint,text,jsonb)'::regprocedure);
  original text := $old$where v='null'::jsonb order by n limit 1;$old$;
  replacement text := $new$where n > 4 and v='null'::jsonb order by n limit 1;$new$;
begin
  if strpos(body, replacement) > 0 then return; end if;
  if strpos(body, original) = 0 or strpos(split_part(body, original, 2), 'if pos is null then pos:=jsonb_array_length') = 0 then
    raise exception 'Unexpected Herbert penalty allocation';
  end if;
  execute replace(body, original, replacement);
end $migration$;
