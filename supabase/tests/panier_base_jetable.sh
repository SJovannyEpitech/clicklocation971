#!/bin/sh
# Ce que panier.sql ne peut pas vérifier sur la base de développement, rejoué dans une base jetable du même serveur :
#   1. la reprise des anciennes réservations, par la vraie migration, appliquée à l'ancien schéma ;
#   2. deux clients qui réservent le dernier exemplaire en même temps (deux connexions qui valident : rien à annuler).
# La base de développement n'est pas touchée. Depuis la racine du projet :
#   sh supabase/tests/panier_base_jetable.sh
set -eu

CONTAINER=supabase_db_clicklocation971-local
DB=panier_jetable
MIGRATION=supabase/migrations/202612290001_panier.sql

sql() { user=$1; shift; docker exec -i "$CONTAINER" psql -q -At -U "$user" -d "$DB" -v ON_ERROR_STOP=1 "$@"; }
drop() { docker exec "$CONTAINER" dropdb -U supabase_admin --if-exists --force "$DB"; }

drop 2>/dev/null
trap drop EXIT
docker exec "$CONTAINER" createdb -U supabase_admin -O postgres -T template0 "$DB"

# Les schémas fournis par Supabase, dont les migrations dépendent. Les déclencheurs et les règles que le projet y a
# ajoutés ne passent pas ou sont retirés : ce sont les migrations qui les recréent.
docker exec "$CONTAINER" pg_dump -U supabase_admin -s -n auth -n storage -n extensions postgres \
  | docker exec -i "$CONTAINER" psql -q -U supabase_admin -d "$DB" >/dev/null 2>&1
sql supabase_admin <<'SQL'
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'storage' loop
    execute format('drop policy %I on storage.%I', r.policyname, r.tablename);
  end loop;
  for r in select t.tgname, t.tgrelid::regclass as relation from pg_trigger t join pg_class c on c.oid = t.tgrelid
           where c.relnamespace = 'auth'::regnamespace and not t.tgisinternal loop
    execute format('drop trigger %I on %s', r.tgname, r.relation);
  end loop;
end $$;
grant usage on schema auth, storage, extensions to postgres, anon, authenticated, service_role;
SQL

for file in supabase/migrations/*.sql; do
  [ "$file" = "$MIGRATION" ] && break
  sql postgres < "$file" >/dev/null
done

# ---------------------------------------------------------------- 1. reprise des anciennes réservations
sql postgres >/dev/null <<'SQL'
insert into auth.users (id, email, instance_id, aud, role)
select ('00000000-0000-0000-0000-0000000000' || n)::uuid, n || '@t.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'
from unnest(array['c1', 'c2', 'c3', 'c4']) n;

insert into public.bookings (user_id, kind, date, contact_phone, machine_id, machine_name, options, subtotal_cents, discount_cents, total_cents, payment_method) values
  -- machine, option et remise : le prix de la machine vient du sous-total
  ('00000000-0000-0000-0000-0000000000c1', 'rental', current_date + 10, '0690000001', 'puzzi', 'Puzzi',
   '[{"id":"detachant","name":"Détachant","price_cents":450}]', 5450, 1000, 4450, 'cash'),
  -- d'avant les codes promo : pas de sous-total, le prix vient du total
  ('00000000-0000-0000-0000-0000000000c1', 'rental', current_date - 10, '0690000001', 'se', 'SE',
   '[{"id":"perche","name":"Perche","price_cents":4000}]', null, 0, 7500, 'cash'),
  -- accessoire loué seul
  ('00000000-0000-0000-0000-0000000000c2', 'rental', current_date + 11, '0690000002', null, null,
   '[{"id":"perche","name":"Perche","price_cents":4000}]', 4000, 0, 4000, 'cash');
SQL

sql postgres < "$MIGRATION" >/dev/null

sql postgres >/dev/null <<'SQL'
create function pg_temp.lines(p jsonb) returns text language sql as $$
  select coalesce(string_agg((l ->> 'id') || ' x' || (l ->> 'qty') || ' à ' || (l ->> 'price_cents'), ', '), '-') from jsonb_array_elements(p) l;
$$;
do $$
declare
  v_got text;
  v_want text := '4000 : - / perche x1 à 4000 ; 4450 : puzzi x1 à 5000 / detachant x1 à 450 ; 7500 : se x1 à 3500 / perche x1 à 4000';
begin
  select string_agg(total_cents || ' : ' || pg_temp.lines(machines) || ' / ' || pg_temp.lines(options), ' ; ' order by total_cents)
    into v_got from public.bookings;
  if v_got is distinct from v_want then raise exception 'reprise : attendu « % », obtenu « % »', v_want, v_got; end if;
  -- les locations reprises occupent toujours le stock
  if public.machine_free('puzzi', current_date + 10) <> (select stock - 1 from public.machines where id = 'puzzi') then
    raise exception 'reprise : la location reprise ne retient plus la machine';
  end if;
end $$;
SQL
echo "Reprise des anciennes réservations : OK"

# ---------------------------------------------------------------- 2. deux clients, un seul exemplaire
sql postgres -c "update public.machines set stock = 1, active = true where id = 'se'" >/dev/null

book() {
  cat <<SQL
begin;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000$1","role":"authenticated"}', true);
select public.create_rental('[{"id":"se"}]', current_date + 60, '[]', '0690000001', 'cash');
select pg_sleep($2);
commit;
SQL
}

# Le premier réserve et tarde à valider ; le second arrive pendant ce temps et doit attendre, puis être refusé.
book c3 3 | sql postgres >/dev/null &
first=$!
sleep 1
if second=$(book c4 0 | sql postgres 2>&1); then second="accepté"; fi
wait "$first"

case $second in
  *unavailable*) ;;
  *) echo "concurrence : le second client devait être refusé, obtenu : $second" >&2; exit 1 ;;
esac
count=$(sql postgres -c "select count(*) from public.bookings where date = current_date + 60")
[ "$count" = 1 ] || { echo "concurrence : une seule réservation attendue, obtenu $count" >&2; exit 1; }
echo "Deux clients sur le dernier exemplaire : OK"
