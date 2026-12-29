// Calculs de la page Stats : purs (aucun accès base), donc testables et partagés par la page et l'export.

import type { Line } from "@/lib/types";

export type StatLine = Pick<Line, "name" | "price_cents" | "qty">;
export type StatBooking = {
  month: string; // AAAA-MM de la date de réservation
  cancelled: boolean;
  machines: StatLine[];
  options: StatLine[];
  total: number;
  method: "card" | "cash";
  unpaid: boolean;
  user: string;
  who: string;
};
export type StatPayment = { month: string; method: "card" | "cash"; cents: number };

export type Range = "3" | "6" | "12";
export type Filters = { range: Range; method: "all" | "card" | "cash" };

export const DEFAULT_FILTERS: Filters = { range: "6", method: "all" };

const pick = <T extends string>(value: string | string[] | undefined, allowed: readonly T[], fallback: T): T =>
  allowed.find((a) => a === value) ?? fallback;

/** Lit les filtres de l'adresse ; toute valeur inconnue retombe sur la valeur par défaut. */
export function parseFilters(params: Record<string, string | string[] | undefined>): Filters {
  return {
    range: pick(params.range, ["3", "6", "12"], DEFAULT_FILTERS.range),
    method: pick(params.method, ["all", "card", "cash"], DEFAULT_FILTERS.method),
  };
}

export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

/** Les `count` derniers mois, du plus ancien au mois `now` compris, avec un décalage optionnel vers le passé. */
export const monthsBack = (now: string, count: number, skip = 0) =>
  Array.from({ length: count }, (_, i) => shiftMonth(now, -(skip + count - 1 - i)));

export type Kpis = {
  revenue: number;
  card: number;
  cash: number;
  due: number;
  rentals: number;
  cancelled: number;
  newClients: number;
  /** Encaissement moyen par paiement (centimes), 0 sans paiement. */
  avgBasket: number;
  /** Part des réservations annulées, de 0 à 1. */
  cancelRate: number;
  /** Part de l'encaissé réglée par carte, de 0 à 1. */
  cardShare: number;
  /** Clients ayant au moins deux réservations non annulées sur la période, et leur part (0 à 1) parmi les clients actifs. */
  repeatClients: number;
  activeClients: number;
  repeatRate: number;
  /** Encaissé de la période précédente, de même durée (null si l'historique ne la couvre pas). */
  previousRevenue: number | null;
  /** Évolution de l'encaissé par rapport à la période précédente, en rapport (0,1 = +10 %). Null si non calculable. */
  revenueTrend: number | null;
  topMachine: { name: string; count: number } | null;
};

const matches = (f: Filters, method: "card" | "cash") => f.method === "all" || f.method === method;

/**
 * KPI de la période. `history` = nombre de mois réellement chargés : la comparaison avec la période précédente
 * n'est donnée que si elle est entièrement couverte.
 */
export function computeKpis(
  now: string,
  data: { bookings: StatBooking[]; payments: StatPayment[]; newClients: Record<string, number> },
  filters: Filters,
  history: number,
): Kpis {
  const count = Number(filters.range);
  const months = new Set(monthsBack(now, count));
  const before = new Set(monthsBack(now, count, count));

  const bk = data.bookings.filter((b) => months.has(b.month) && matches(filters, b.method));
  const kept = bk.filter((b) => !b.cancelled);
  const pay = data.payments.filter((p) => months.has(p.month) && matches(filters, p.method));
  const sum = (list: StatPayment[]) => list.reduce((s, p) => s + p.cents, 0);

  const revenue = sum(pay);
  const card = sum(pay.filter((p) => p.method === "card"));
  const perClient = new Map<string, number>();
  for (const b of kept) perClient.set(b.user, (perClient.get(b.user) ?? 0) + 1);
  const repeatClients = [...perClient.values()].filter((n) => n >= 2).length;

  const byMachine = new Map<string, number>();
  for (const b of kept) for (const m of b.machines) byMachine.set(m.name, (byMachine.get(m.name) ?? 0) + m.qty);
  const top = [...byMachine].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))[0];

  const previousRevenue = history >= count * 2
    ? sum(data.payments.filter((p) => before.has(p.month) && matches(filters, p.method)))
    : null;

  return {
    revenue, card, cash: revenue - card,
    due: kept.filter((b) => b.unpaid).reduce((s, b) => s + b.total, 0),
    rentals: kept.length,
    cancelled: bk.length - kept.length,
    newClients: [...months].reduce((s, m) => s + (data.newClients[m] ?? 0), 0),
    avgBasket: pay.length ? Math.round(revenue / pay.length) : 0,
    cancelRate: bk.length ? (bk.length - kept.length) / bk.length : 0,
    cardShare: revenue ? card / revenue : 0,
    repeatClients,
    activeClients: perClient.size,
    repeatRate: perClient.size ? repeatClients / perClient.size : 0,
    previousRevenue,
    revenueTrend: previousRevenue ? (revenue - previousRevenue) / previousRevenue : null,
    topMachine: top ? { name: top[0], count: top[1] } : null,
  };
}

/**
 * Ligne CSV. Séparateur « ; » (l'Excel français n'ouvre pas bien la virgule). Les cellules qui commenceraient par
 * = + - @ sont préfixées d'une apostrophe : sinon un nom de client saisi à l'inscription serait exécuté comme formule.
 */
export function csvRow(cells: (string | number | null | undefined)[]) {
  return cells.map((c) => {
    let s = c === null || c === undefined ? "" : String(c);
    // Un nombre déjà formaté (« -12,5 », « 8,0 % ») reste lisible comme tel ; tout autre texte à risque est neutralisé.
    if (typeof c === "string" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?( %)?$/.test(s)) s = `'${s}`;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(";");
}

/** Fichier CSV complet : BOM pour qu'Excel lise l'UTF-8, fins de ligne Windows. */
export const csv = (rows: (string | number | null | undefined)[][]) => `﻿${rows.map(csvRow).join("\r\n")}\r\n`;

/** Montant en euros pour un tableur : « 12,50 », sans symbole ni espace insécable. */
export const csvEuros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
export const csvPercent = (ratio: number) => `${(ratio * 100).toFixed(1).replace(".", ",")} %`;

/**
 * Répartit le montant d'une réservation (remise déduite) entre ses lignes, au prorata de leur prix. Les arrondis se font
 * sur le cumul : la somme des parts est exactement le montant, et aucune part n'est négative.
 */
export function shares(total: number, lines: StatLine[]): number[] {
  const listed = lines.reduce((sum, l) => sum + l.price_cents * l.qty, 0);
  let seen = 0;
  let given = 0;
  return lines.map((l) => {
    seen += l.price_cents * l.qty;
    const upTo = listed ? Math.round((total * seen) / listed) : 0;
    const share = upTo - given;
    given = upTo;
    return share;
  });
}

/** Une entrée par article loué : ses exemplaires et sa part du montant de la réservation. */
export const lineEntries = (bookings: StatBooking[]) =>
  bookings.flatMap((b) => {
    const all = [...b.machines.map((l) => ({ ...l, kind: "machines" as const })), ...b.options.map((l) => ({ ...l, kind: "options" as const }))];
    const cents = shares(b.total, all);
    return all.map((l, i) => ({ kind: l.kind, name: l.name, count: l.qty, cents: cents[i], method: b.method }));
  });
