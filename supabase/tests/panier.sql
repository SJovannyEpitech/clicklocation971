-- Panier : plusieurs articles en une réservation, stock compté en exemplaires, calendrier fidèle, aucune double location.
-- Rejouable sur la base locale, tout est annulé à la fin :
--   docker exec -i supabase_db_clicklocation971-local psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/panier.sql
begin;

truncate public.profiles, public.day_blocks cascade;

insert into auth.users (id, email, instance_id, aud, role)
select ('00000000-0000-0000-0000-0000000000' || n)::uuid, n || '@t.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'
from unnest(array['a1', 'c1', 'c2', 'c3', 'c4', 'c5']) n;
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';

-- Prix et stocks du scénario, quels que soient ceux réglés dans la gestion.
update public.machines set name = 'Puzzi', price_cents = 5000, stock = 2, active = true where id = 'puzzi';
update public.machines set price_cents = 3500, stock = 1, active = true where id = 'se';
update public.options set price_cents = 4000, stock = 1, active = true, standalone = true where id = 'perche';
update public.options set price_cents = 450, stock = 5, active = true, standalone = false where id = 'detachant';

create function pg_temp.login(p_who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || p_who, 'role', 'authenticated')::text, true);
$$;

-- « ok », ou le code d'erreur suivi de l'article en cause.
create function pg_temp.attempt(p_sql text) returns text language plpgsql as $$
declare v_detail text;
begin
  execute p_sql;
  return 'ok';
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return sqlerrm || case when sqlerrm in ('unavailable', 'option_unavailable', 'out_of_stock', 'machine_blocked') then ':' || v_detail else '' end;
end $$;

create function pg_temp.book(p_machines text, p_options text default '[]', p_day integer default 30, p_payment text default 'cash') returns text language sql as $$
  select pg_temp.attempt(format('select public.create_rental(%L::jsonb, public.today_local() + %s, %L::jsonb, %L, %L)', p_machines, p_day, p_options, '0690000001', p_payment));
$$;

create function pg_temp.expect(p_step text, p_got text, p_want text) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then raise exception '% : attendu « % », obtenu « % »', p_step, p_want, p_got; end if;
end $$;

-- « exemplaires/état » d'un article au calendrier, un jour donné.
create function pg_temp.cell(p_kind text, p_id text, p_day integer default 30) returns text language sql as $$
  select (cell ->> 'free') || '/' || (cell ->> 'state')
  from (select case when p_kind = 'machine' then machines else options end -> p_id as cell
        from public.calendar_availability(public.today_local() + p_day, public.today_local() + p_day)) c;
$$;

-- ---------------------------------------------------------------- commandes refusées d'emblée
select pg_temp.login('c1');
select pg_temp.expect('panier vide', pg_temp.book('[]'), 'machine_required');
select pg_temp.expect('accessoire dépendant seul', pg_temp.book('[]', '[{"id":"detachant"}]'), 'machine_required');
select pg_temp.expect('machine inconnue', pg_temp.book('[{"id":"puzzi"},{"id":"fusee"}]'), 'unknown_machine');
select pg_temp.expect('option inconnue', pg_temp.book('[{"id":"puzzi"}]', '[{"id":"fusee"}]'), 'unknown_option');
select pg_temp.expect('quantité nulle', pg_temp.book('[{"id":"puzzi","qty":0}]'), 'invalid_cart');
select pg_temp.expect('quantité décimale', pg_temp.book('[{"id":"puzzi","qty":1.5}]'), 'invalid_cart');
select pg_temp.expect('pas une liste', pg_temp.book('{"id":"puzzi"}'), 'invalid_cart');
-- l'erreur nomme l'article qui manque
select pg_temp.expect('plus que le stock', pg_temp.book('[{"id":"puzzi","qty":3}]'), 'unavailable:Puzzi');
-- cité deux fois : les quantités s'additionnent
select pg_temp.expect('doublons additionnés', split_part(pg_temp.book('[{"id":"puzzi","qty":2},{"id":"puzzi"}]'), ':', 1), 'unavailable');
select pg_temp.expect('option au-delà du stock', split_part(pg_temp.book('[{"id":"puzzi"}]', '[{"id":"detachant","qty":6}]'), ':', 1), 'option_unavailable');
select pg_temp.expect('rien enregistré', (select count(*)::text from public.bookings), '0');

-- ---------------------------------------------------------------- une commande de plusieurs articles
select pg_temp.expect('commande complète', pg_temp.book('[{"id":"puzzi","qty":2},{"id":"se"}]', '[{"id":"perche"},{"id":"detachant","qty":3}]'), 'ok');
select pg_temp.expect('total', (select total_cents::text from public.bookings), (2 * 5000 + 3500 + 4000 + 3 * 450)::text);
select pg_temp.expect('lignes machines', (select string_agg((l ->> 'id') || 'x' || (l ->> 'qty'), ' ' order by l ->> 'id') from public.bookings, jsonb_array_elements(machines) l), 'puzzix2 sex1');
select pg_temp.expect('calendrier puzzi', pg_temp.cell('machine', 'puzzi'), '0/booked');
select pg_temp.expect('calendrier se', pg_temp.cell('machine', 'se'), '0/booked');
select pg_temp.expect('calendrier perche', pg_temp.cell('option', 'perche'), '0/booked');
select pg_temp.expect('calendrier détachant', pg_temp.cell('option', 'detachant'), '2/ok');
select pg_temp.expect('le lendemain est libre', pg_temp.cell('machine', 'puzzi', 31), '2/ok');

-- ---------------------------------------------------------------- un autre client ne prend pas ce qui est loué
select pg_temp.login('c2');
select pg_temp.expect('puzzi déjà louée', split_part(pg_temp.book('[{"id":"puzzi"}]'), ':', 1), 'unavailable');
select pg_temp.expect('perche déjà louée', split_part(pg_temp.book('[]', '[{"id":"perche"}]'), ':', 1), 'option_unavailable');
-- un article pris suffit à refuser toute la commande
select pg_temp.expect('commande mêlée', split_part(pg_temp.book('[{"id":"sc4"}]', '[{"id":"perche"}]'), ':', 1), 'option_unavailable');
select pg_temp.expect('toujours une seule réservation', (select count(*)::text from public.bookings), '1');

-- ---------------------------------------------------------------- l'annulation rend tous les exemplaires
select pg_temp.login('c1');
select pg_temp.expect('annulation', pg_temp.attempt(format('select public.cancel_booking(%L)', (select id from public.bookings))), 'ok');
select pg_temp.expect('puzzi rendues', pg_temp.cell('machine', 'puzzi'), '2/ok');
select pg_temp.expect('perche rendue', pg_temp.cell('option', 'perche'), '1/ok');

-- ---------------------------------------------------------------- le stock se partage exemplaire par exemplaire
select pg_temp.login('c2');
select pg_temp.expect('première puzzi', pg_temp.book('[{"id":"puzzi"}]'), 'ok');
select pg_temp.expect('il en reste une', pg_temp.cell('machine', 'puzzi'), '1/ok');
select pg_temp.login('c3');
select pg_temp.expect('deux demandées, une libre', split_part(pg_temp.book('[{"id":"puzzi","qty":2}]'), ':', 1), 'unavailable');
select pg_temp.expect('seconde puzzi et perche', pg_temp.book('[{"id":"puzzi"}]', '[{"id":"perche"}]'), 'ok');
select pg_temp.expect('plus de puzzi', pg_temp.cell('machine', 'puzzi'), '0/booked');

-- ---------------------------------------------------------------- carte abandonnée : l'encaissement ne double pas la location
select pg_temp.login('c4');
select pg_temp.expect('carte en attente', pg_temp.book('[{"id":"se"}]', '[]', 30, 'card'), 'ok');
update public.bookings set hold_expires_at = now() - interval '1 minute' where user_id = '00000000-0000-0000-0000-0000000000c4';
select pg_temp.expect('retenue expirée', pg_temp.cell('machine', 'se'), '1/ok');
select pg_temp.login('c5');
select pg_temp.expect('se reprise', pg_temp.book('[{"id":"se"}]'), 'ok');
select pg_temp.login('a1');
select pg_temp.expect('encaissement refusé', split_part(pg_temp.attempt(format('select public.admin_update_booking(%L, %L)',
  (select id from public.bookings where user_id = '00000000-0000-0000-0000-0000000000c4'), 'cash_paid')), ':', 1), 'unavailable');
select pg_temp.expect('confirmation refusée', split_part(pg_temp.attempt(format('select public.admin_update_booking(%L, %L)',
  (select id from public.bookings where user_id = '00000000-0000-0000-0000-0000000000c4'), 'confirm')), ':', 1), 'unavailable');

-- ---------------------------------------------------------------- saisie par l'administrateur, mêmes règles
select pg_temp.expect('admin, article pris', split_part(pg_temp.attempt($$select public.admin_create_rental('00000000-0000-0000-0000-0000000000c1', '[{"id":"puzzi"}]', public.today_local() + 30, '[]', '0690000001')$$), ':', 1), 'unavailable');
select pg_temp.expect('admin, deux articles', pg_temp.attempt($$select public.admin_create_rental('00000000-0000-0000-0000-0000000000c1', '[{"id":"puzzi","qty":2}]', public.today_local() + 31, '[{"id":"perche"}]', '0690000001')$$), 'ok');

-- ---------------------------------------------------------------- une machine réservée ne se supprime pas
select pg_temp.expect('suppression refusée', pg_temp.attempt($$delete from public.machines where id = 'se'$$), 'machine_booked');
insert into public.machines (id, name, price_cents) values ('jamais-louee', 'Jamais louée', 100);
select pg_temp.expect('suppression permise', pg_temp.attempt($$delete from public.machines where id = 'jamais-louee'$$), 'ok');

-- ---------------------------------------------------------------- le calendrier dit la même chose que le stock
-- Il ne calcule que les jours avec fermeture ou location : sur 41 jours, chaque case doit rester égale à machine_free
-- et option_free, les fonctions qui acceptent ou refusent une réservation.
insert into public.day_blocks (date, scope, item_id) values
  (public.today_local() + 33, 'all', ''), (public.today_local() + 34, 'machine', 'sc4'), (public.today_local() + 35, 'option', 'perche');
select pg_temp.expect('calendrier fidèle au stock', (
  select count(*)::text
  from public.calendar_availability(public.today_local(), public.today_local() + 40) c
  cross join lateral (
    select 'machine' as kind, m.id, m.stock, public.machine_free(m.id, c.day) as free, c.machines -> m.id as cell
      from public.machines m where m.active
    union all
    select 'option', o.id, o.stock, public.option_free(o.id, c.day), c.options -> o.id from public.options o where o.active
  ) i
  where i.cell is distinct from jsonb_build_object('free', i.free, 'state', public.day_state(i.kind, i.id, c.day, i.stock, i.free))
), '0');

-- Les locations d'un jour ne se lisent pas depuis le site.
select pg_temp.expect('occupying fermée au public', (
  has_function_privilege('anon', 'public.occupying(date,uuid)', 'execute')
  or has_function_privilege('authenticated', 'public.occupying(date,uuid)', 'execute'))::text, 'false');

do $$ begin raise notice 'Scénario panier : OK'; end $$;
rollback;
