import { describe, expect, it } from "vitest";
import { bookingBlocker, cartLines, cartState, dayCheck, formatCart, itemNote, parseCart, readCart, readOrder, selection } from "@/lib/cart";
import { message } from "@/lib/errors";
import { optionsLabel, title } from "@/lib/format";
import type { Booking, CalendarRow, Machine, Option } from "@/lib/types";

describe("commande écrite dans l'adresse ou le formulaire", () => {
  it("lit les articles et leurs quantités", () => {
    expect(parseCart("puzzi:2,se")).toEqual({ puzzi: 2, se: 1 });
    expect(cartLines(parseCart("perche"))).toEqual([{ id: "perche", qty: 1 }]);
  });
  it("additionne les doublons et ignore ce qui est illisible", () => {
    expect(parseCart("se,se:2,,puzzi:0,<x>,sc4:abc")).toEqual({ se: 3 });
    expect(parseCart("constructor")).toEqual({ constructor: 1 });
  });
  it("se réécrit à l'identique", () => {
    expect(formatCart(parseCart("puzzi:2,se"))).toBe("puzzi:2,se");
    expect(formatCart({})).toBe("");
  });
});

describe("état d'un jour pour toute la commande", () => {
  const row: CalendarRow = {
    day: "2027-01-05",
    machines: { puzzi: { free: 1, state: "ok" }, se: { free: 0, state: "booked" }, sc4: { free: 0, state: "blocked" } },
    options: { perche: { free: 0, state: "booked" }, detachant: { free: 5, state: "ok" } },
  };

  it("n'est libre que si chaque article l'est, dans la quantité voulue", () => {
    expect(cartState(row, { puzzi: 1 }, { detachant: 5 })).toBe("ok");
    expect(cartState(row, { puzzi: 2 }, {})).toBe("booked");
    expect(cartState(row, { puzzi: 1 }, { perche: 1 })).toBe("booked");
    expect(cartState(row, { puzzi: 1, se: 1 }, {})).toBe("booked");
  });
  it("dit la raison la plus forte", () => {
    expect(cartState(row, { se: 1, sc4: 1 }, {})).toBe("blocked");
  });
  it("sans commande, reste ouvert tant qu'il reste quelque chose ; un article ou un jour inconnu ne l'est pas", () => {
    expect(cartState(row, {}, {})).toBe("ok");
    expect(cartState(row, { fusee: 1 }, {})).toBe("booked");
    expect(cartState(undefined, { puzzi: 1 }, {})).toBe("booked");
  });
});

describe("libellés d'une réservation à plusieurs articles", () => {
  const line = (name: string, qty = 1) => ({ id: name, name, price_cents: 100, qty });

  it("met les machines dans le titre et les options à la suite", () => {
    const b = { machines: [line("Puzzi", 2), line("SE")], options: [line("Perche"), line("Détachant", 3)] } as Booking;
    expect(title(b)).toBe("Location 2 × Puzzi + SE");
    expect(optionsLabel(b)).toBe("Perche, 3 × Détachant");
  });
  it("sans machine, les accessoires sont le titre", () => {
    const b = { machines: [], options: [line("Perche"), line("Visseuse")] } as unknown as Booking;
    expect(title(b)).toBe("Location Perche + Visseuse");
    expect(optionsLabel(b)).toBe("");
  });
});

it("un message d'erreur nomme l'article quand la base le donne", () => {
  expect(message("option_unavailable", "Perche 8 m")).toContain("« Perche 8 m »");
  expect(message("unavailable")).toContain("déjà réservée");
});

describe("lecture d’une commande envoyée", () => {
  it("lit la commande entière, ou rien", () => {
    expect(readCart("puzzi:2,se")).toEqual({ puzzi: 2, se: 1 });
    expect(readCart("")).toEqual({});
    for (const text of ["perche,puzzi:100", "puzzi:0", "se,<x>", "se,,puzzi", "se:99,se"]) expect(readCart(text), text).toBeNull();
  });
  it("un seul article illisible refuse toute la commande", () => {
    expect(readOrder("puzzi", "perche,detachant:100")).toBeNull();
    expect(readOrder("", "perche")).toEqual({ p_machines: [], p_options: [{ id: "perche", qty: 1 }] });
  });
});

describe("sélection du formulaire", () => {
  const item = (id: string, price_cents: number, stock: number, standalone = false) => ({ id, name: id, price_cents, stock, standalone, active: true, image: null });
  const machines: Machine[] = [item("puzzi", 5000, 2), item("se", 3500, 1), item("sc4", 3000, 0)];
  const options: Option[] = [item("perche", 4000, 1, true), item("manche-puzzi", 3000, 3), item("detachant", 450, 200), item("rallonge-hp", 2500, 0, true)];
  const ids = (list: { id: string }[]) => list.map((l) => l.id);

  it("propose toujours les accessoires qui se louent seuls, les autres avec leur machine", () => {
    expect(ids(selection(machines, options, {}, {}).offered)).toEqual(["perche", "rallonge-hp"]);
    expect(ids(selection(machines, options, { se: 1 }, {}).offered)).toEqual(["perche", "detachant", "rallonge-hp"]);
    expect(ids(selection(machines, options, { puzzi: 1 }, {}).offered)).toContain("manche-puzzi");
  });
  it("ne dépasse ni le stock ni 99, et compte les exemplaires", () => {
    const order = selection(machines, options, { puzzi: 9 }, { detachant: 150 });
    expect(order.wantedMachines).toEqual({ puzzi: 2 });
    expect(order.wantedOptions).toEqual({ detachant: 99 });
    expect(order.subtotal).toBe(2 * 5000 + 99 * 450);
  });
  it("garde une machine épuisée, pas une option épuisée, et oublie ce qui n’est pas au catalogue", () => {
    const order = selection(machines, options, { sc4: 1, aucune: 1 }, { "rallonge-hp": 1, "manche-puzzi": 1 });
    expect(order.wantedMachines).toEqual({ sc4: 1 });
    expect(order.wantedOptions).toEqual({});
    expect(order.soldOut).toBe(true);
  });

  const row = (free: Record<string, number>): CalendarRow => {
    const cells = (list: Machine[]) => Object.fromEntries(list.map((i) => [i.id, { free: free[i.id] ?? i.stock, state: (free[i.id] ?? i.stock) > 0 ? ("ok" as const) : ("booked" as const) }]));
    return { day: "2027-01-05", machines: cells(machines), options: cells(options) };
  };

  it("nomme ce qui manque, y compris une option restée cochée", () => {
    const order = selection(machines, options, { puzzi: 2 }, { perche: 1 });
    const check = dayCheck(order, machines, row({ puzzi: 1, perche: 0 }), false);
    expect(check.state).toBe("booked");
    expect(ids(check.lacking)).toEqual(["puzzi", "perche"]);
    expect(check.missing).toEqual([]);
    expect(dayCheck(order, machines, row({}), true)).toMatchObject({ state: "closed", lacking: [], missing: [] });
  });
  it("« une autre machine » ne désigne pas une machine déjà cochée", () => {
    const order = selection(machines, options, { puzzi: 1, se: 1 }, {});
    const check = dayCheck(order, machines, row({ puzzi: 0 }), false);
    expect(ids(check.missing)).toEqual(["puzzi"]);
    expect(check).toMatchObject({ anyFree: true, otherFree: false });
    expect(dayCheck(selection(machines, options, { puzzi: 1 }, {}), machines, row({ puzzi: 0 }), false).otherFree).toBe(true);
  });
  it("dit sur le bouton pourquoi on ne peut pas réserver", () => {
    const ready = { hasOpenBooking: false, picked: 1, soldOut: false, date: "2027-01-05", tooSoon: false, state: "ok" as const };
    expect(bookingBlocker(ready)).toBeNull();
    expect(bookingBlocker({ ...ready, hasOpenBooking: true })).toBe("Réservation en cours");
    expect(bookingBlocker({ ...ready, picked: 0 })).toBe("Choisissez une machine ou une option");
    expect(bookingBlocker({ ...ready, soldOut: true })).toBe("Machine épuisée");
    expect(bookingBlocker({ ...ready, date: "" })).toBe("Choisissez un jour");
    expect(bookingBlocker({ ...ready, tooSoon: true })).toBe("Choisissez un jour");
    expect(bookingBlocker({ ...ready, state: "closed" })).toBe("Atelier fermé ce jour");
    expect(bookingBlocker({ ...ready, state: "booked" })).toBe("Indisponible ce jour");
  });
  it("écrit sur la carte ce qui reste le jour choisi", () => {
    const day = { date: "2027-01-05", closed: false };
    expect(itemNote("machines", 2, 2, { ...day, there: { free: 1, state: "ok" } })).toEqual({ ok: false, text: "Plus que 1 ce jour" });
    expect(itemNote("machines", 2, 1, { ...day, there: { free: 2, state: "ok" } })).toEqual({ ok: true, text: "2 disponibles ce jour" });
    expect(itemNote("machines", 1, 1, { ...day, there: { free: 0, state: "booked" } })).toEqual({ ok: false, text: "Déjà réservée ce jour" });
    expect(itemNote("options", 1, 1, { ...day, there: { free: 1, state: "ok" } })).toBeNull();
    expect(itemNote("options", 0, 1, { date: "", closed: false })).toEqual({ ok: false, text: "Épuisée pour le moment" });
    expect(itemNote("machines", 1, 1, { ...day, closed: true })).toEqual({ ok: false, text: "Atelier fermé ce jour" });
  });
});
