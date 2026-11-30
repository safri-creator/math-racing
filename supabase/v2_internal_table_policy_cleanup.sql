-- Explicitly deny all browser roles access to internal service/session state.
drop policy if exists "internal tables deny browser access" on public.login_attempts;
create policy "internal tables deny browser access" on public.login_attempts
for all to anon,authenticated using(false) with check(false);

drop policy if exists "internal tables deny browser access" on public.race_question_states;
create policy "internal tables deny browser access" on public.race_question_states
for all to anon,authenticated using(false) with check(false);

create index if not exists race_question_states_question_id_idx
  on public.race_question_states(question_id);
