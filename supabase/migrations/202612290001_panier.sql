-- Panier : une location peut porter plusieurs machines et plusieurs options, chacune en un ou plusieurs exemplaires,
-- pour un même jour et un même point de retrait.
--
--   bookings.machines : [{"id", "name", "price_cents", "qty"}], à la place de machine_id et machine_name ;
--   bookings.options  : même forme (« qty » en plus). Nom et prix sont ceux du jour de la réservation.
--
-- Le stock se compte en exemplaires : machine_free et option_free additionnent les quantités de toutes les locations
-- qui occupent le jour (voir occupies). reserve_check contrôle toute la commande sous le verrou du jour : deux clients
-- ne prennent pas le dernier exemplaire en même temps.
--
-- À appliquer juste avant de déployer le site : l'ancien site ne sait plus réserver une fois la migration passée.

-- ---------------------------------------------------------------- réservations : les lignes
alter table public.bookings add column machines jsonb not null default '[]'::jsonb check (jsonb_typeof(machines) = 'array');

-- Chaque option déjà réservée compte pour un exemplaire.
update public.bookings
set options = (select jsonb_agg(o || jsonb_build_object('qty', 1)) from jsonb_array_elements(options) o)
where jsonb_array_length(options) > 0;

-- Le prix d'une machine n'était pas noté à part : c'est le sous-total moins les options.
update public.bookings b
set machines = jsonb_build_array(jsonb_build_object(
  'id', b.machine_id,
  'name', coalesce(b.machine_name, b.machine_id),
  'price_cents', greatest(coalesce(b.subtotal_cents, b.total_cents, 0)
    - (select coalesce(sum((o ->> 'price_cents')::integer), 0) from jsonb_array_elements(b.options) o), 0),
  'qty', 1))
where b.machine_id is not null;

alter table public.bookings drop constraint bookings_rental_check;
drop index public.bookings_rental_slot_idx;
alter table public.bookings drop column machine_id, drop column machine_name;
alter table public.bookings add constraint bookings_rental_check
  check (kind <> 'rental' or (total_cents is not null and (jsonb_array_length(machines) > 0 or jsonb_array_length(options) > 0)));
-- Le matériel encore dehors manque aussi les jours suivants (retard) : retrouvé sans parcourir toutes les réservations.
create index bookings_out_idx on public.bookings (date) where status = 'picked_up';

-- Sans la clé étrangère de machine_id, c'est ce déclencheur qui refuse de supprimer une machine déjà réservée
-- (même code d'erreur, que la gestion traduit par « désactivez-la plutôt »).
create function public.keep_booked_machine() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.bookings where machines @> jsonb_build_array(jsonb_build_object('id', old.id))) then
    raise exception 'machine_booked' using errcode = 'foreign_key_violation';
  end if;
  return old;
end $$;

create trigger machines_keep_booked before delete on public.machines
  for each row execute function public.keep_booked_machine();

-- ---------------------------------------------------------------- stock en exemplaires
-- Les locations qui occupent un jour : la seule définition, partagée par le stock et le calendrier. La première
-- condition ne retire rien à occupies, elle permet de passer par les index.
create function public.occupying(p_date date, p_ignore uuid default null) returns setof public.bookings
language sql stable set search_path = '' as $$
  select * from public.bookings b
  where (b.date = p_date or b.status = 'picked_up') and public.occupies(b, p_date)
    and (p_ignore is null or b.id <> p_ignore);
$$;

-- Nombre d'exemplaires d'un article dans les lignes d'une réservation.
create function public.line_qty(p_lines jsonb, p_id text) returns integer
language sql immutable set search_path = '' as $$
  select coalesce(sum(coalesce((l ->> 'qty')::integer, 1)), 0)::integer
  from jsonb_array_elements(p_lines) l where l ->> 'id' = p_id;
$$;

create or replace function public.machine_free(p_machine text, p_date date, p_ignore uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when public.is_blocked('machine', m.id, p_date) then 0 else greatest(m.stock - (
      select coalesce(sum(public.line_qty(b.machines, m.id)), 0) from public.occupying(p_date, p_ignore) b
    ), 0)::integer end
    from public.machines m where m.id = p_machine and m.active
  ), 0);
$$;

create or replace function public.option_free(p_option text, p_date date, p_ignore uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when public.is_blocked('option', o.id, p_date) then 0 else greatest(o.stock - (
      select coalesce(sum(public.line_qty(b.options, o.id)), 0) from public.occupying(p_date, p_ignore) b
    ), 0)::integer end
    from public.options o where o.id = p_option and o.active
  ), 0);
$$;

-- ---------------------------------------------------------------- la commande
-- Lit les lignes d'une commande ([{"id": "puzzi", "qty": 2}, …]) : un même article cité deux fois est additionné.
create function public.cart_lines(p_lines jsonb) returns table (id text, qty integer)
language plpgsql immutable set search_path = '' as $$
begin
  if p_lines is null or p_lines = 'null'::jsonb then return; end if;
  if jsonb_typeof(p_lines) <> 'array' then raise exception 'invalid_cart'; end if;
  if jsonb_array_length(p_lines) > 50 or exists (
    select 1 from jsonb_array_elements(p_lines) l
    where jsonb_typeof(l) <> 'object' or coalesce(l ->> 'id', '') = '' or coalesce(l ->> 'qty', '1') !~ '^[1-9][0-9]?$'
  ) then raise exception 'invalid_cart'; end if;
  return query
    select l ->> 'id', sum(coalesce((l ->> 'qty')::integer, 1))::integer
    from jsonb_array_elements(p_lines) l group by 1;
end $$;

drop function public.reserve_check(text, text[], date, uuid);
drop function public.option_ids(jsonb);

-- Toute la commande est-elle libre ce jour-là ? Le verrou tient jusqu'à la fin de la transaction qui réserve.
-- Le détail de l'erreur nomme l'article qui manque.
create function public.reserve_check(p_machines jsonb, p_options jsonb, p_date date, p_ignore uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l record;
begin
  perform pg_advisory_xact_lock(hashtextextended('rental:' || p_date::text, 0));
  if public.is_blocked('all', '', p_date) then raise exception 'day_closed'; end if;
  for l in
    select c.id, c.qty, coalesce(m.name, c.id) as name, coalesce(m.stock, 0) as stock
    from public.cart_lines(p_machines) c left join public.machines m on m.id = c.id
  loop
    if public.machine_free(l.id, p_date, p_ignore) < l.qty then
      if l.stock = 0 then raise exception 'out_of_stock' using detail = l.name; end if;
      if public.is_blocked('machine', l.id, p_date) then raise exception 'machine_blocked' using detail = l.name; end if;
      raise exception 'unavailable' using detail = l.name;
    end if;
  end loop;
  for l in
    select c.id, c.qty, coalesce(o.name, c.id) as name
    from public.cart_lines(p_options) c left join public.options o on o.id = c.id
  loop
    if public.option_free(l.id, p_date, p_ignore) < l.qty then raise exception 'option_unavailable' using detail = l.name; end if;
  end loop;
end $$;

-- Reprend la version de 202612210001 : des lignes avec quantités à la place d'une machine et d'une liste d'options.
drop function public.admin_create_rental(uuid, text, date, text[], text, text, text, text);
drop function public.create_rental(text, date, text[], text, text, text, text, text);

create function public.create_rental(
  p_machines jsonb, p_date date, p_options jsonb, p_phone text, p_payment text, p_details text default null,
  p_coupon text default null, p_pickup text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_machines jsonb;
  v_machines_total integer;
  v_options jsonb;
  v_options_total integer;
  v_dependent boolean;
  v_subtotal integer;
  v_discount integer := 0;
  v_coupon_id uuid;
  v_coupon_code text;
  v_error text;
  v_id uuid;
begin
  perform public.check_request(p_date, p_phone, p_payment);
  if p_pickup is not null and p_pickup not in ('pepinieres', 'vito') then raise exception 'invalid_pickup'; end if;
  -- L'administrateur peut accepter une location de dernière minute (il remet la machine lui-même).
  if p_date < public.first_rental_day() and not public.is_admin() then raise exception 'too_late'; end if;

  -- Une machine commandée ne peut pas être supprimée pendant qu'on l'enregistre.
  perform 1 from public.machines m where m.id in (select c.id from public.cart_lines(p_machines) c) for share;

  -- Un article inconnu ou retiré fait échouer la commande : le client ne paie jamais autre chose que ce qu'il a vu.
  if exists (select 1 from public.cart_lines(p_machines) c
             where not exists (select 1 from public.machines m where m.id = c.id and m.active)) then
    raise exception 'unknown_machine';
  end if;
  if exists (select 1 from public.cart_lines(p_options) c
             where not exists (select 1 from public.options o where o.id = c.id and o.active)) then
    raise exception 'unknown_option';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'price_cents', m.price_cents, 'qty', c.qty) order by m.position, m.id), '[]'::jsonb),
         coalesce(sum(m.price_cents * c.qty), 0)
    into v_machines, v_machines_total
    from public.cart_lines(p_machines) c join public.machines m on m.id = c.id;

  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'price_cents', o.price_cents, 'qty', c.qty) order by o.position, o.id), '[]'::jsonb),
         coalesce(sum(o.price_cents * c.qty), 0),
         coalesce(bool_or(not o.standalone), false)
    into v_options, v_options_total, v_dependent
    from public.cart_lines(p_options) c join public.options o on o.id = c.id;

  if jsonb_array_length(v_machines) = 0 and (jsonb_array_length(v_options) = 0 or v_dependent) then
    raise exception 'machine_required';
  end if;

  perform public.reserve_check(v_machines, v_options, p_date);

  v_subtotal := v_machines_total + v_options_total;
  if nullif(trim(coalesce(p_coupon, '')), '') is not null then
    select c.out_coupon_id, c.out_discount_cents, c.out_error into v_coupon_id, v_discount, v_error
    from public.check_coupon(p_coupon, v_subtotal, public.acting_user(), null, true) c;
    if v_error is not null then raise exception '%', v_error; end if;
    v_coupon_code := upper(trim(p_coupon));
  end if;

  insert into public.bookings (
    user_id, kind, date, contact_phone, machines, options, details,
    subtotal_cents, discount_cents, total_cents, coupon_id, coupon_code, payment_method, hold_expires_at, pickup_point
  ) values (
    public.acting_user(), 'rental', p_date, trim(p_phone), v_machines, v_options, nullif(trim(p_details), ''),
    v_subtotal, v_discount, v_subtotal - v_discount, v_coupon_id, v_coupon_code, p_payment,
    case when p_payment = 'card' then now() + interval '35 minutes' end, p_pickup
  ) returning id into v_id;

  update public.profiles set phone = trim(p_phone) where id = public.acting_user() and phone is null;
  return v_id;
end $$;

create function public.admin_create_rental(
  p_user uuid, p_machines jsonb, p_date date, p_options jsonb, p_phone text, p_details text default null,
  p_coupon text default null, p_pickup text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'profile_not_found'; end if;
  perform set_config('app.acting_user', p_user::text, true);
  v_id := public.create_rental(p_machines, p_date, p_options, p_phone, 'cash', p_details, p_coupon, p_pickup);
  perform set_config('app.acting_user', '', true);
  update public.bookings set status = 'confirmed', hold_expires_at = null where id = v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- paiement et actions : la commande entière est contrôlée
-- Reprend la version de 202612100002.
create or replace function public.prepare_card_payment(p_booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking and user_id = auth.uid() for update;
  if not found then raise exception 'not_found'; end if;
  if b.status in ('cancelled', 'completed') or b.payment_status <> 'unpaid' or coalesce(b.total_cents, 0) <= 0 then
    raise exception 'not_payable';
  end if;
  perform public.assert_quote_accepted(b);
  -- machine déjà chez le client : on peut encaisser même si le jour est passé
  if b.status <> 'picked_up' then
    if b.date < public.today_local() then raise exception 'invalid_date'; end if;
    if b.kind = 'rental' then
      perform public.reserve_check(b.machines, b.options, b.date, b.id);
    end if;
  end if;
  update public.bookings set
    payment_method = 'card',
    -- seule une location carte pas encore confirmée a une échéance ; celle en espèces garde son matériel
    hold_expires_at = case when b.hold_expires_at is not null then now() + interval '35 minutes' end
  where id = b.id;
end $$;

-- Reprend la version de 202612170001. « confirm » contrôle toute la commande, et « cash_paid » aussi quand
-- la réservation ne retient plus rien (carte abandonnée) : l'encaisser ne doit pas louer deux fois le même matériel.
create or replace function public.admin_update_booking(p_booking uuid, p_action text, p_total_cents integer default null, p_details text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  v_details text := nullif(trim(coalesce(p_details, '')), '');
  v_coupon public.coupons;
  v_discount integer := 0;
  v_error text;
  v_keep boolean := false;
  v_note text := '';
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'not_found'; end if;

  if p_action = 'quote' then
    if b.kind <> 'service' or b.payment_status <> 'unpaid' or b.status not in ('pending', 'confirmed')
       or p_total_cents is null or p_total_cents <= 0 or p_total_cents > 1000000
       or length(coalesce(v_details, '')) > 500 then
      raise exception 'invalid_action';
    end if;

    if b.coupon_id is not null then
      select * into v_coupon from public.coupons where id = b.coupon_id for update;
      select d.out_discount_cents, d.out_error into v_discount, v_error
      from public.coupon_discount(v_coupon, p_total_cents, b.user_id, b.id) d;
      if v_error is null then
        v_keep := true;
        if v_discount > 0 then
          v_note := ' · Code ' || v_coupon.code || ' : -' || replace(to_char(v_discount / 100.0, 'FM999990.00'), '.', ',') || ' €';
        end if;
      else
        v_discount := 0;
        v_note := ' · Code ' || b.coupon_code || ' non appliqué (' || case v_error
          when 'coupon_min_order' then 'montant minimum non atteint'
          when 'coupon_expired' then 'code expiré'
          when 'coupon_not_started' then 'code pas encore valable'
          when 'coupon_limit_reached' then 'code épuisé'
          else 'code plus valable' end || ')';
      end if;
    end if;

    -- la prestation reste en attente jusqu'à l'acceptation du client
    -- chaque devis envoyé reçoit son numéro (DEV-année-numéro) : un devis modifié est un nouveau devis
    update public.bookings set
      subtotal_cents = p_total_cents, discount_cents = v_discount, total_cents = p_total_cents - v_discount,
      coupon_id = case when v_keep then b.coupon_id end, coupon_code = case when v_keep then b.coupon_code end,
      quote_details = v_details, status = 'pending', quote_accepted_at = null,
      quote_number = nextval('public.quote_number_seq'), quote_sent_at = now()
    where id = b.id;
    -- le devis apparaît dans la discussion avec le client ; le montant est celui qu'il règle
    insert into public.booking_messages (booking_id, sender_id, from_admin, kind, body, amount_cents)
    values (b.id, auth.uid(), true, 'quote', left(coalesce(v_details, 'Devis') || v_note, 1000), p_total_cents - v_discount);
  elsif p_action = 'confirm' then
    if b.status <> 'pending' or b.total_cents is null then raise exception 'invalid_action'; end if;
    perform public.assert_quote_accepted(b);
    if b.kind = 'rental' then
      perform public.reserve_check(b.machines, b.options, b.date, b.id);
    end if;
    update public.bookings set status = 'confirmed', hold_expires_at = null where id = b.id;
  elsif p_action = 'pickup' then
    if b.kind <> 'rental' or b.status <> 'confirmed' then raise exception 'invalid_action'; end if;
    update public.bookings set status = 'picked_up', picked_up_at = now(), hold_expires_at = null where id = b.id;
  elsif p_action = 'undo_pickup' then
    if b.status <> 'picked_up' then raise exception 'invalid_action'; end if;
    update public.bookings set status = 'confirmed', picked_up_at = null where id = b.id;
  elsif p_action = 'complete' then
    -- location : retour de la machine ; prestation : réalisée
    if b.status <> (case when b.kind = 'rental' then 'picked_up' else 'confirmed' end) then
      raise exception 'invalid_action';
    end if;
    update public.bookings set status = 'completed', completed_at = now(), hold_expires_at = null where id = b.id;
  elsif p_action = 'cancel' then
    if b.status not in ('pending', 'confirmed') then raise exception 'invalid_action'; end if;
    update public.bookings set status = 'cancelled', hold_expires_at = null where id = b.id;
  elsif p_action = 'cash_paid' then
    if b.payment_status <> 'unpaid' or b.total_cents is null or b.status = 'cancelled' then
      raise exception 'invalid_action';
    end if;
    perform public.assert_quote_accepted(b);
    if b.kind = 'rental' and b.status = 'pending' and b.hold_expires_at <= now() and b.date >= public.today_local() then
      perform public.reserve_check(b.machines, b.options, b.date, b.id);
    end if;
    update public.bookings set payment_status = 'paid', payment_method = 'cash', paid_at = now(), hold_expires_at = null
    where id = b.id;
  else
    raise exception 'invalid_action';
  end if;
end $$;

-- ---------------------------------------------------------------- calendrier
create function public.day_state(p_scope text, p_item text, p_date date, p_stock integer, p_free integer) returns text
language sql stable set search_path = '' as $$
  select case
    when public.is_blocked('all', '', p_date) then 'closed'
    when public.is_blocked(p_scope, p_item, p_date) then 'blocked'
    when p_stock = 0 then 'out'
    when p_free = 0 then 'booked'
    else 'ok'
  end;
$$;

-- Ce que voit le calendrier : une ligne par jour, avec pour chaque machine et chaque option proposée
-- {"free": exemplaires restants, "state": closed > blocked > out > booked > ok}.
-- Une ligne par jour, et non par jour et par article : l'API ne renvoie que 1000 lignes, et les derniers
-- jours du calendrier s'affichaient complets au-delà.
drop function public.calendar_availability(date, date);
-- Le calendrier donne aussi les options : la gestion n'a plus besoin de les demander à part.
drop function public.option_availability(date);
create function public.calendar_availability(p_from date, p_to date)
returns table (day date, machines jsonb, options jsonb)
language sql stable security definer set search_path = '' as $$
  -- Raccourci : seules une fermeture ou une location réduisent le stock, un jour sans elles n'a rien à calculer.
  -- Toute autre cause d'indisponibilité ajoutée à machine_free ou option_free doit être comptée ici aussi.
  with days as (
    select d::date as day,
      exists (select 1 from public.day_blocks k where k.date = d::date)
      or exists (select 1 from public.occupying(d::date)) as busy
    from generate_series(p_from, least(p_to, p_from + 200), interval '1 day') d
  )
  select days.day,
    (select coalesce(jsonb_object_agg(m.id, jsonb_build_object('free', f.free, 'state',
         case when days.busy then public.day_state('machine', m.id, days.day, m.stock, f.free) when m.stock = 0 then 'out' else 'ok' end)), '{}'::jsonb)
       from public.machines m
       cross join lateral (select case when days.busy then public.machine_free(m.id, days.day) else m.stock end as free) f
       where m.active),
    (select coalesce(jsonb_object_agg(o.id, jsonb_build_object('free', f.free, 'state',
         case when days.busy then public.day_state('option', o.id, days.day, o.stock, f.free) when o.stock = 0 then 'out' else 'ok' end)), '{}'::jsonb)
       from public.options o
       cross join lateral (select case when days.busy then public.option_free(o.id, days.day) else o.stock end as free) f
       where o.active)
  from days
  order by 1;
$$;

-- ---------------------------------------------------------------- qui peut appeler quoi
revoke all on function
  public.keep_booked_machine(),
  public.line_qty(jsonb, text),
  public.occupying(date, uuid),
  public.cart_lines(jsonb),
  public.reserve_check(jsonb, jsonb, date, uuid),
  public.day_state(text, text, date, integer, integer)
  from public, anon, authenticated;

revoke all on function
  public.create_rental(jsonb, date, jsonb, text, text, text, text, text),
  public.admin_create_rental(uuid, jsonb, date, jsonb, text, text, text, text),
  public.calendar_availability(date, date)
  from public, anon, authenticated;
grant execute on function
  public.create_rental(jsonb, date, jsonb, text, text, text, text, text),
  public.admin_create_rental(uuid, jsonb, date, jsonb, text, text, text, text)
  to authenticated;
grant execute on function public.calendar_availability(date, date) to anon, authenticated;
