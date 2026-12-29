// La commande en cours (identifiant d'un article → nombre d'exemplaires) et les règles du formulaire de réservation.
// Calculs purs, partagés avec le serveur. La base refait tous les contrôles à l'envoi (reserve_check).
import { optionFits } from "@/lib/data";
import type { Availability, CalendarRow, DayState, Machine, Option } from "@/lib/types";

export type Cart = Record<string, number>;
export type Kind = "machines" | "options";

/** Au-delà, la base refuse la ligne (voir cart_lines). */
export const MAX_QTY = 99;

// Un morceau de « puzzi:2,se » : [identifiant, exemplaires], ou null s'il est illisible.
function piece(part: string): [string, number] | null {
  const [, id, qty = "1"] = /^\s*([a-z0-9-]+)(?::(\d+))?\s*$/i.exec(part) ?? [];
  return id && Number(qty) >= 1 && Number(qty) <= MAX_QTY ? [id, Number(qty)] : null;
}

/** Lecture stricte d'une commande envoyée : null dès qu'un morceau est illisible, on ne réserve jamais une commande amputée. */
export function readCart(text: string): Cart | null {
  const cart = new Map<string, number>();
  for (const part of text ? text.split(",") : []) {
    const read = piece(part);
    if (!read) return null;
    const qty = (cart.get(read[0]) ?? 0) + read[1];
    if (qty > MAX_QTY) return null;
    cart.set(read[0], qty);
  }
  return Object.fromEntries(cart);
}

/** Lecture tolérante, pour l'adresse de la page seulement : ce qui est illisible est ignoré. */
export const parseCart = (text: string): Cart => readCart(text.split(",").filter(piece).join(",")) ?? {};

export const formatCart = (cart: Cart) => Object.entries(cart).map(([id, qty]) => (qty > 1 ? `${id}:${qty}` : id)).join(",");

/** La forme attendue par create_rental. */
export const cartLines = (cart: Cart) => Object.entries(cart).map(([id, qty]) => ({ id, qty }));

/** La commande d'un formulaire envoyé, pour create_rental ; null si elle n'est pas lisible en entier. */
export function readOrder(machines: string, options: string) {
  const m = readCart(machines);
  const o = readCart(options);
  return m && o ? { p_machines: cartLines(m), p_options: cartLines(o) } : null;
}

/** Coche l'article en un exemplaire, ou le retire. */
export function toggle(cart: Cart, id: string): Cart {
  const { [id]: had, ...rest } = cart;
  return had ? rest : { ...rest, [id]: 1 };
}

const asCart = (list: { id: string; qty: number }[]): Cart => Object.fromEntries(list.map((l) => [l.id, l.qty]));

/** Ce qui est réellement commandé, dans l'ordre du catalogue et sans dépasser le stock. */
export function selection(machines: Machine[], options: Option[], cart: Cart, extras: Cart) {
  const cap = (qty: number, stock: number) => Math.min(qty, stock, MAX_QTY);
  // Une machine épuisée reste cochée, pour demander à être prévenu de son retour.
  const chosen = machines.filter((m) => cart[m.id]).map((m) => ({ ...m, kind: "machines" as const, qty: cap(cart[m.id], Math.max(m.stock, 1)) }));
  // Les accessoires qui se louent seuls sont toujours proposés ; les autres avec la machine qui les utilise.
  const offered = options.filter((o) => o.standalone || chosen.some((m) => optionFits(o.id, m.id)));
  // Une option épuisée (stock à 0) n'est ni comptée ni envoyée.
  const extra = offered.filter((o) => extras[o.id] && o.stock > 0).map((o) => ({ ...o, kind: "options" as const, qty: cap(extras[o.id], o.stock) }));
  const picked = [...chosen, ...extra];
  return {
    machines: chosen,
    offered,
    picked,
    wantedMachines: asCart(chosen),
    wantedOptions: asCart(extra),
    subtotal: picked.reduce((sum, l) => sum + l.price_cents * l.qty, 0),
    soldOut: chosen.some((m) => m.stock === 0),
  };
}

/** Un article un jour donné, pour le nombre d'exemplaires voulu. */
export const lineState = (there: Availability | undefined, qty: number): DayState =>
  !there ? "booked" : there.state !== "ok" ? there.state : there.free < qty ? "booked" : "ok";

const RANK: Record<DayState, number> = { ok: 0, booked: 1, out: 2, blocked: 3, closed: 4 };

/** L'état d'un jour pour toute la commande : celui de son article le moins disponible. Commande vide : reste-t-il quelque chose ? */
export function cartState(row: CalendarRow | undefined, machines: Cart, options: Cart): DayState {
  if (!row) return "booked";
  const wanted = [
    ...Object.entries(machines).map(([id, qty]) => lineState(row.machines[id], qty)),
    ...Object.entries(options).map(([id, qty]) => lineState(row.options[id], qty)),
  ];
  if (!wanted.length) {
    return [...Object.values(row.machines), ...Object.values(row.options)].some((a) => a.state === "ok") ? "ok" : "booked";
  }
  return wanted.reduce<DayState>((worst, s) => (RANK[s] > RANK[worst] ? s : worst), "ok");
}

/** Ce que le jour choisi permet : son état, les articles qui manquent, les machines qu'on peut guetter. */
export function dayCheck(order: ReturnType<typeof selection>, machines: Machine[], row: CalendarRow | undefined, closed: boolean) {
  const open = (m: Machine) => row?.machines[m.id]?.state === "ok";
  return {
    state: closed ? ("closed" as const) : cartState(row, order.wantedMachines, order.wantedOptions),
    lacking: closed || order.soldOut ? [] : order.picked.filter((l) => lineState(row?.[l.kind][l.id], l.qty) !== "ok"),
    // Machines cochées sans un seul exemplaire ce jour-là.
    missing: closed ? [] : order.machines.filter((m) => m.stock > 0 && row?.machines[m.id]?.free === 0),
    anyFree: machines.some(open),
    // « Une autre machine » : pas une de celles déjà cochées.
    otherFree: machines.some((m) => !order.wantedMachines[m.id] && open(m)),
  };
}

/** Pourquoi on ne peut pas encore réserver (dit sur le bouton), ou null. */
export function bookingBlocker(b: { hasOpenBooking: boolean; picked: number; soldOut: boolean; date: string; tooSoon: boolean; state?: DayState }) {
  if (b.hasOpenBooking) return "Réservation en cours";
  if (!b.picked) return "Choisissez une machine ou une option";
  if (b.soldOut) return "Machine épuisée";
  if (!b.date || b.tooSoon) return "Choisissez un jour";
  if (b.state === "closed") return "Atelier fermé ce jour";
  return b.state === "ok" ? null : "Indisponible ce jour";
}

/** Ce que la carte d'un article dit du jour choisi. */
export function itemNote(kind: Kind, stock: number, qty: number, day: { date: string; closed: boolean; there?: Availability }): { ok: boolean; text: string } | null {
  const no = (text: string) => ({ ok: false, text });
  const yes = (text: string) => ({ ok: true, text });
  const machine = kind === "machines";
  if (stock === 0) return no("Épuisée pour le moment");
  if (!day.date) return null;
  if (day.closed) return machine ? no("Atelier fermé ce jour") : null;
  const { there } = day;
  if (!there) return null;
  if (there.state === "blocked") return no("Indisponible ce jour");
  if (there.free === 0) return no(machine ? "Déjà réservée ce jour" : "Indisponible ce jour");
  if (there.free < qty) return no(`Plus que ${there.free} ce jour`);
  if (stock > 1) return yes(`${there.free} disponible${there.free > 1 ? "s" : ""} ce jour`);
  return machine ? yes("Disponible ce jour") : null;
}
