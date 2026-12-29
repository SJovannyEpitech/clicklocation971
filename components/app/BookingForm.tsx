"use client";
import Link from "next/link";
import { useActionState, useMemo, useState, startTransition } from "react";
import { createBooking, type BookingState } from "@/app/actions/bookings";
import { createBookingForClient } from "@/app/actions/clients";
import Calendar, { type DayInfo } from "@/components/app/Calendar";
import CouponField, { type AppliedCoupon } from "@/components/app/CouponField";
import ItemChoice from "@/components/app/ItemChoice";
import { useCalendar } from "@/components/app/useCalendar";
import { machineDescription, optionDescription } from "@/lib/products";
import StockAlert from "@/components/app/StockAlert";
import { bookingBlocker, cartState, dayCheck, formatCart, itemNote, parseCart, selection, toggle, type Cart, type Kind } from "@/lib/cart";
import { message } from "@/lib/errors";
import { HOURS, PICKUP_POINTS, pickupPoint } from "@/lib/data";
import { day as longDay, euros, lineLabel, shortDay } from "@/lib/format";
import type { AvailableCoupon, CalendarRow, DayState, Machine, Option } from "@/lib/types";
import Alert from "@/components/app/Alert";
import LinkLoader from "@/components/app/LinkLoader";
import Spinner from "@/components/app/Spinner";

type Props = {
  machines: Machine[];
  options: Option[];
  signedIn: boolean;
  /** Le client a déjà une réservation en cours : il ne peut pas en faire une autre. */
  hasOpenBooking: boolean;
  /** Bons personnels du client (échanges de points, N-ième réservation). */
  coupons: AvailableCoupon[];
  phone: string;
  cardEnabled: boolean;
  today: string;
  /** Premier jour qu'on peut louer en ligne : le retrait se fait la veille (voir firstRentalDay). */
  firstRental: string;
  last: string;
  // Disponibilités des 180 prochains jours, lues par le serveur ; le navigateur les relit après chaque erreur.
  calendar: CalendarRow[];
  closed: string[];
  /** `machines` et `options` : « puzzi:2,se » (voir parseCart). */
  initial: { machines: string; date: string; options: string; pickup: string };
  /** Réservation saisie par l'administrateur au nom de ce client : paiement sur place, bons du client, pas d'alerte de stock. */
  forClient?: { id: string; name: string };
};

export default function BookingForm({ machines, options, signedIn, hasOpenBooking, coupons, phone: knownPhone, cardEnabled, today, firstRental, last, calendar: firstCalendar, closed: firstClosed, initial, forClient }: Props) {
  const [state, action, pending] = useActionState<BookingState, FormData>(forClient ? createBookingForClient : createBooking, {});
  // La commande : identifiant → exemplaires. Rien n'est coché d'office.
  const [cart, setCart] = useState<Cart>(() => parseCart(initial.machines));
  const [extras, setExtras] = useState<Cart>(() => parseCart(initial.options));
  const [date, setDate] = useState(initial.date);
  const [phone, setPhone] = useState(knownPhone);
  const [details, setDetails] = useState("");
  const [payment, setPayment] = useState<"card" | "cash">("cash");
  const [pickup, setPickup] = useState<string>(pickupPoint(initial.pickup)?.id ?? "");
  const [promo, setPromo] = useState<AppliedCoupon>(null);

  // Le paiement par carte exige Stripe.
  const cardOff = !cardEnabled;
  const method = forClient || cardOff ? "cash" : payment;

  const { calendar, closed } = useCalendar(firstCalendar, firstClosed, today, last, state);
  const closedDays = useMemo(() => new Set(closed), [closed]);
  const rows = useMemo(() => new Map(calendar.map((r) => [r.day, r])), [calendar]);

  // Les règles (quantités, options proposées, jours libres) sont dans lib/cart.ts.
  const order = selection(machines, options, cart, extras);
  const { wantedMachines, wantedOptions, picked, subtotal, soldOut } = order;
  // Aperçu : la base recalcule la remise à l'envoi (elle laisse toujours au moins 0,50 € à encaisser).
  const discount = promo ? Math.min(promo.discountCents, Math.max(subtotal - 50, 0)) : 0;
  const total = subtotal - discount;

  // Le retrait se fait la veille : l'administrateur, lui, peut accepter une location de dernière minute.
  const from = forClient ? today : firstRental;
  const tooSoon = date !== "" && date < from;
  const check = date ? dayCheck(order, machines, rows.get(date), closedDays.has(date)) : null;
  // Machine épuisée : tous les jours sont indisponibles, sauf ceux où l'atelier est fermé.
  const info = (d: string): DayInfo => {
    const state: DayState = closedDays.has(d) ? "closed" : soldOut ? "out" : cartState(rows.get(d), wantedMachines, wantedOptions);
    return { state };
  };
  const note = (kind: Kind, item: { id: string; stock: number }, qty = 1) =>
    itemNote(kind, item.stock, qty, { date, closed: closedDays.has(date), there: rows.get(date)?.[kind][item.id] });

  // Seuls les articles du catalogue repartent dans l'adresse ; les options cochées sont gardées même masquées.
  const back = new URLSearchParams();
  if (formatCart(wantedMachines)) back.set("machine", formatCart(wantedMachines));
  if (date) back.set("date", date);
  if (pickup) back.set("retrait", pickup);
  if (formatCart(extras)) back.set("options", formatCart(extras));
  const login = `/connexion?next=${encodeURIComponent(`/reserver?${back}`)}`;

  const blocker = bookingBlocker({ hasOpenBooking, picked: picked.length, soldOut, date, tooSoon, state: check?.state });

  return (
    <form
      className="aform"
      // onSubmit plutôt que action : React ne vide pas les champs après une erreur.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      {forClient && <input type="hidden" name="client" value={forClient.id} />}
      <input type="hidden" name="machines" value={formatCart(wantedMachines)} />
      <input type="hidden" name="options" value={formatCart(wantedOptions)} />
      <fieldset className="choices">
        <legend>Machines</legend>
        <p className="choices__hint">Cochez tout ce qu’il vous faut pour la même journée.</p>
        {machines.map((m) => (
          <ItemChoice
            key={m.id}
            kind="machines"
            item={m}
            qty={wantedMachines[m.id]}
            note={note("machines", m, wantedMachines[m.id])}
            description={machineDescription(m)}
            onToggle={() => setCart(toggle(cart, m.id))}
            onQty={(n) => setCart({ ...cart, [m.id]: n })}
          />
        ))}
      </fieldset>

      {!forClient && order.machines.filter((m) => m.stock === 0).map((m) => (
        <StockAlert
          key={`${m.id}-stock`}
          signedIn={signedIn}
          machine={m.id}
          date={null}
          text={`${m.name} est épuisée pour le moment : elle ne peut pas être réservée.`}
          button="Me prévenir de son retour"
          login={login}
        />
      ))}
      <fieldset className="afield">
        <legend>Jour de location</legend>
        <Calendar value={date} onChange={setDate} info={info} today={today} first={from} last={last} />
        <input type="hidden" name="date" value={date} />
        {date && <p className="bcal__picked">{longDay(date)}</p>}
        {date && !tooSoon && (
          <dl className="slot">
            <div><dt>Retrait la veille</dt><dd>{shortDay(date, -1)}, {HOURS.pickup}</dd></div>
            <div><dt>Retour</dt><dd>{shortDay(date)}, avant {HOURS.back}</dd></div>
          </dl>
        )}
        {!date && <small>Vous retirez le matériel la veille, de {HOURS.pickup}, et le rendez le jour choisi avant {HOURS.back}.</small>}
        {tooSoon && <Alert tone="warning">{message("too_late")}</Alert>}
      </fieldset>

      {!forClient && check && check.missing.length > 0 && (check.anyFree ? (
        check.missing.map((m) => (
          <StockAlert
            key={`${m.id}-${date}`}
            signedIn={signedIn}
            machine={m.id}
            date={date}
            text={`${m.name} n’est pas disponible le ${longDay(date)}.${check.otherFree ? " Une autre machine est libre ce jour-là, ou vous pouvez attendre celle-ci." : ""}`}
            button={`Me prévenir si ${m.name} se libère`}
            login={login}
          />
        ))
      ) : (
        <StockAlert
          key={date}
          signedIn={signedIn}
          machine={null}
          date={date}
          text={`Aucune machine n’est libre le ${longDay(date)}.`}
          button="Me prévenir si une machine se libère"
          login={login}
        />
      ))}

      <fieldset className="choices">
        <legend>Options et accessoires</legend>
        {order.machines.length === 0 && (
          <p className="choices__hint">Ces accessoires se louent aussi sans machine. Cochez une machine pour voir ses autres options.</p>
        )}
        {order.offered.map((o) => (
          <ItemChoice
            key={o.id}
            kind="options"
            item={o}
            qty={wantedOptions[o.id]}
            // Une option cochée qui n'est plus libre ce jour-là reste décochable.
            disabled={!wantedOptions[o.id] && (o.stock === 0 || rows.get(date)?.options[o.id]?.free === 0)}
            note={note("options", o, wantedOptions[o.id])}
            description={optionDescription(o)}
            onToggle={() => setExtras(toggle(extras, o.id))}
            onQty={(n) => setExtras({ ...extras, [o.id]: n })}
          />
        ))}
      </fieldset>
      <fieldset className="choices">
        <legend>Point de retrait</legend>
        {PICKUP_POINTS.map((p) => (
          <label className="choice" key={p.id}>
            <input type="radio" name="pickup" value={p.id} required={signedIn} checked={pickup === p.id} onChange={() => setPickup(p.id)} />
            <span><b>{p.name}</b><small>{p.address}</small></span>
          </label>
        ))}
      </fieldset>

      <label className="afield">
        <span>Téléphone</span>
        <input type="tel" name="phone" autoComplete="tel" required={signedIn} maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <label className="afield">
        <span>Un message (facultatif)</span>
        <textarea name="details" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
      </label>

      {forClient ? (
        <p className="booking__details">Paiement sur place : vous enregistrerez l’encaissement sur la réservation, le client gagnera ses points à ce moment-là.</p>
      ) : (
      <fieldset className="choices">
        <legend>Paiement</legend>
        <label className="choice">
          <input type="radio" name="payment" value="cash" checked={method === "cash"} onChange={() => setPayment("cash")} />
          <span><b>Paiement sur place</b><small>Au retrait du matériel</small></span>
        </label>
        <label className="choice">
          <input type="radio" name="payment" value="card" checked={method === "card"} disabled={cardOff} onChange={() => setPayment("card")} />
          <span>
            <b>Carte bancaire en ligne</b>
            <small>{cardOff ? "Bientôt disponible" : "Paiement sécurisé, réservation confirmée aussitôt"}</small>
          </span>
        </label>
      </fieldset>
      )}

      {signedIn && <CouponField coupons={coupons} subtotalCents={subtotal} onChange={setPromo} clientId={forClient?.id} />}

      {discount > 0 && promo && (
        <p className="total__promo">
          {euros(subtotal)} - code {promo.code} : -{euros(discount)}
        </p>
      )}
      {picked.length > 0 && (
        <ul className="cart" aria-label="Votre sélection">
          {picked.map((l) => (
            <li key={`${l.kind}-${l.id}`}><span>{lineLabel(l)}</span><span>{euros(l.price_cents * l.qty)}</span></li>
          ))}
        </ul>
      )}
      <div className="total">
        <span>Total</span>
        <strong>{euros(total)}</strong>
      </div>

      {hasOpenBooking && (
        <Alert tone="warning">
          {message("booking_in_progress")} <Link href="/compte">Voir mon compte</Link>
        </Alert>
      )}
      {check && check.lacking.length > 0 && (
        <Alert tone="warning">
          Pas assez d’exemplaires libres le {longDay(date)} : {check.lacking.map((l) => l.name).join(", ")}. Changez de jour ou modifiez votre sélection.
        </Alert>
      )}
      {state.error && <Alert tone="error">{state.error}</Alert>}

      {signedIn ? (
        <button type="submit" className="btn btn--primary btn--block" disabled={pending || blocker !== null} aria-busy={pending}>
          {pending && <Spinner />}
          {blocker ?? (forClient ? "Enregistrer la réservation" : method === "card" ? `Payer ${euros(total)}` : "Réserver")}
        </button>
      ) : (
        <Link className="btn btn--primary btn--block" href={login}>
          Se connecter pour continuer
          <LinkLoader />
        </Link>
      )}
    </form>
  );
}
