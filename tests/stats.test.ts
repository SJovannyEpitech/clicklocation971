import { describe, expect, it } from "vitest";
import { computeKpis, csv, csvRow, lineEntries, monthsBack, parseFilters, shares, type StatBooking, type StatPayment } from "@/lib/stats";

const machine = (name: string) => [{ name, price_cents: 5000, qty: 1 }];
const b = (o: Partial<StatBooking>): StatBooking => ({
  month: "2026-12", cancelled: false, machines: machine("M1"), options: [], total: 5000, method: "card", unpaid: false, user: "u1", who: "A", ...o,
});
const p = (o: Partial<StatPayment>): StatPayment => ({ month: "2026-12", method: "card", cents: 5000, ...o });
const F = { range: "3", method: "all" } as const;

describe("filtres et mois", () => {
  it("retombe sur les valeurs par défaut pour une valeur inconnue", () => {
    expect(parseFilters({ range: "99", method: "cash" })).toEqual({ range: "6", method: "cash" });
  });
  it("liste les mois et saute une période", () => {
    expect(monthsBack("2026-12", 3)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(monthsBack("2026-02", 3, 3)).toEqual(["2025-09", "2025-10", "2025-11"]);
  });
});

describe("computeKpis", () => {
  const data = {
    bookings: [
      b({ user: "u1" }), b({ user: "u1", month: "2026-11", machines: machine("M2") }), b({ user: "u2", cancelled: true }),
      b({ user: "u3", machines: [], method: "cash", unpaid: true, total: 8000 }),
      b({ user: "u1", month: "2026-05" }),
    ],
    payments: [p({}), p({ method: "cash", cents: 3000 }), p({ month: "2026-08", cents: 4000 })],
    newClients: { "2026-12": 2, "2026-10": 1, "2026-01": 9 },
  };

  it("calcule les indicateurs sur la période filtrée", () => {
    const k = computeKpis("2026-12", data, F, 24);
    expect(k).toMatchObject({ revenue: 8000, card: 5000, cash: 3000, due: 8000, rentals: 3, cancelled: 1, newClients: 3 });
    expect(k.avgBasket).toBe(4000);
    expect(k.cancelRate).toBeCloseTo(0.25);
    expect(k.cardShare).toBeCloseTo(0.625);
    expect(k).toMatchObject({ activeClients: 2, repeatClients: 1, repeatRate: 0.5 });
    expect(k.topMachine).toEqual({ name: "M1", count: 1 });
  });

  it("compare à la période précédente seulement si l'historique la couvre", () => {
    const k = computeKpis("2026-12", data, F, 24);
    expect(k.previousRevenue).toBe(4000);
    expect(k.revenueTrend).toBe(1);
    expect(computeKpis("2026-12", data, F, 3).revenueTrend).toBeNull();
  });

  it("respecte le filtre de paiement, et ne divise pas par zéro", () => {
    expect(computeKpis("2026-12", data, { ...F, method: "cash" }, 24)).toMatchObject({ revenue: 3000, card: 0, cardShare: 0 });
    const empty = computeKpis("2026-12", { bookings: [], payments: [], newClients: {} }, F, 24);
    expect(empty).toMatchObject({ avgBasket: 0, cancelRate: 0, repeatRate: 0, revenueTrend: null, topMachine: null });
  });
});

describe("CSV", () => {
  it("échappe les séparateurs, guillemets et sauts de ligne", () => {
    expect(csvRow(["a;b", 'dit "oui"', "l1\nl2", 3, null])).toBe('"a;b";"dit ""oui""";"l1\nl2";3;');
  });
  it("neutralise les formules mais garde les nombres lisibles", () => {
    expect(csvRow(["=HYPERLINK(1)", "+1", "@x", "-12,5", "8,0 %"])).toBe("'=HYPERLINK(1);'+1;'@x;-12,5;8,0 %");
  });
  it("commence par un BOM et finit les lignes en CRLF", () => {
    expect(csv([["a"], ["b"]])).toBe("﻿a\r\nb\r\n");
  });
});

describe("plusieurs articles par réservation", () => {
  const line = (name: string, price_cents: number, qty = 1) => ({ name, price_cents, qty });

  it("classe les machines au nombre d’exemplaires loués, pas au nombre de réservations", () => {
    const bookings = [b({ machines: [line("M2", 5000, 3)] }), b({ machines: machine("M1") }), b({ machines: machine("M1") })];
    expect(computeKpis("2026-12", { bookings, payments: [], newClients: {} }, F, 24).topMachine).toEqual({ name: "M2", count: 3 });
  });
  it("répartit la remise sur toutes les lignes, au centime près et jamais en négatif", () => {
    expect(shares(500, [line("SE", 3500), line("Perche", 4000)])).toEqual([233, 267]);
    expect(shares(100, [line("A", 1000), line("B", 1000), line("C", 1000)])).toEqual([33, 34, 33]);
    expect(shares(0, [line("A", 1000)])).toEqual([0]);
    expect(shares(500, [line("Gratuit", 0)])).toEqual([0]);
  });
  it("donne une entrée par article, avec ses exemplaires et sa part", () => {
    const entries = lineEntries([b({ total: 9000, machines: [line("Puzzi", 5000, 2)], options: [line("Perche", 4000)] })]);
    expect(entries.map((e) => [e.kind, e.name, e.count, e.cents])).toEqual([["machines", "Puzzi", 2, 6429], ["options", "Perche", 1, 2571]]);
  });
});
