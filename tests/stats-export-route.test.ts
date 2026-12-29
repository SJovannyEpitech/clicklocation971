import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  const paid = [{ paid_at: "2026-12-10T15:00:00Z", payment_method: "card", machines: [{ name: "M1", qty: 2 }], total_cents: 5000, profiles: null }];
  // La requête des encaissements : chaque étape renvoie la même chaîne, puis les lignes.
  const query: Record<string, unknown> = {};
  for (const step of ["from", "select", "eq", "gte", "lt"]) query[step] = () => query;
  query.returns = async () => ({ data: paid, error: null });
  return { denied: false, failed: false, query };
});

vi.mock("@/lib/auth", () => ({
  requireAdmin: async () => {
    if (m.denied) throw new Error("NEXT_REDIRECT");
    return { supabase: m.query };
  },
}));
// Seule la date du jour est figée : les libellés sont ceux du site.
vi.mock("@/lib/format", async (original) => ({ ...(await original<typeof import("@/lib/format")>()), todayLocal: () => "2026-12-17" }));
vi.mock("@/lib/stats-data", () => ({
  HISTORY: 24,
  monthOf: (iso: string) => iso.slice(0, 7),
  startOf: (month: string) => `${month}-01`,
  loadStats: async () => ({
    failed: m.failed,
    bookings: [{ month: "2026-12", cancelled: false, machines: [{ name: "M1", price_cents: 5000, qty: 1 }], options: [], total: 5000, method: "card", unpaid: false, user: "u1", who: "A" }],
    payments: [{ month: "2026-12", method: "card", cents: 5000 }],
    newClients: {},
    rows: [{
      date: "2026-12-10", status: "completed", contact_phone: "0696", machines: [{ name: "M1", qty: 2 }], options: [{ name: "Brosse", qty: 1 }],
      total_cents: 5000, payment_method: "card", payment_status: "paid", paid_at: "2026-12-10T15:00:00Z",
      profiles: { full_name: "=CMD()", email: "a@b.fr" },
    }],
  }),
}));

import { GET } from "@/app/api/stats/export/route";

const get = (qs: string) => GET(new Request(`http://x/api/stats/export?${qs}`));

describe("GET /api/stats/export", () => {
  beforeEach(() => { m.denied = false; m.failed = false; });

  it("refuse un type inconnu", async () => {
    expect((await get("type=x")).status).toBe(400);
  });

  it("n'exporte rien sans être administrateur", async () => {
    m.denied = true;
    await expect(get("type=kpi")).rejects.toThrow("NEXT_REDIRECT");
  });

  it("signale un chargement impossible", async () => {
    m.failed = true;
    expect((await get("type=kpi")).status).toBe(500);
  });

  it("renvoie les indicateurs en CSV téléchargeable", async () => {
    const res = await get("type=kpi&range=3");
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain("clicklocation971-kpi-2026-12.csv");
    const text = await res.text();
    expect(text).toContain("Encaissé (€);50,00");
    expect(text).toContain("Locations;1");
  });

  it("neutralise une formule dans le nom d'un client", async () => {
    const text = await (await get("type=reservations&range=3")).text();
    expect(text).toContain("'=CMD()");
    expect(text).toContain("Brosse");
  });

  it("écrit les quantités dans les exports de réservations et d’encaissements", async () => {
    for (const type of ["reservations", "encaissements"]) {
      const text = await (await get(`type=${type}&range=3`)).text();
      expect(text, type).toContain("Machines");
      expect(text, type).toContain("2 × M1");
    }
  });
});
