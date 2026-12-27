-- Noms précisés par le client (shampouineuses, pression en bars). Un nom déjà changé dans la gestion est gardé.
update public.machines set name = 'Shampouineuse Kärcher Puzzi 8/1' where id = 'puzzi' and name = 'Kärcher Puzzi 8/1';
update public.machines set name = 'Shampouineuse Kärcher SE' where id = 'se' and name = 'Kärcher SE';
update public.machines set name = 'Nettoyeur haute pression thermique 280 bars' where id = 'hp-thermique' and name = 'Nettoyeur haute pression thermique';
update public.machines set name = 'Nettoyeur haute pression électrique 195 bars' where id = 'hp-electrique' and name = 'Nettoyeur haute pression électrique 150 bars';

-- Deux aspirateurs à 30 € la journée.
insert into public.machines (id, name, price_cents, stock, active, position, image)
select v.id, v.name, 3000, 1, true, (select coalesce(max(position), 0) from public.machines) + v.rang, '/machines/' || v.id || '.webp'
from (values ('wd3', 'Aspirateur Kärcher WD3', 1), ('vacuumtech', 'Aspirateur Vacuumtech', 2)) as v (id, name, rang)
on conflict (id) do nothing;
