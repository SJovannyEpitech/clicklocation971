import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  session: {} as Record<string, unknown>,
  booking: null as Record<string, unknown> | null,
  updates: [] as Record<string, unknown>[],
  updated: [{ id: "b1" }] as { id: string }[],
  notifyAdmins: vi.fn(),
  notifyUser: vi.fn(),
}));

vi.mock("stripe", () => ({
  default: class {
    static errors = { StripeError: class extends Error {} };
    checkout = { sessions: { retrieve: async () => m.session } };
  },
}));
vi.mock("@/lib/push", () => ({ notifyAdmins: m.notifyAdmins, notifyUser: m.notifyUser }));
vi.mock("@/lib/supabase/admin", () => ({
  adminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: m.booking, error: null }) }) }),
      update: (values: Record<string, unknown>) => {
        m.updates.push(values);
        return { eq: () => ({ eq: () => ({ select: async () => ({ data: m.updated, error: null }) }) }) };
      },
    }),
  }),
}));

import { syncCheckout } from "@/lib/stripe";

const session = (over: Record<string, unknown> = {}) => ({
  id: "cs_1",
  metadata: { booking_id: "b1" },
  payment_status: "paid",
  currency: "eur",
  amount_total: 12000,
  payment_intent: "pi_1",
  ...over,
});

const booking = (over: Record<string, unknown> = {}) => ({
  id: "b1",
  user_id: "u1",
  status: "pending",
  date: "2026-12-20",
  machines: [{ id: "se", name: "Kärcher SE", price_cents: 12000, qty: 1 }],
  options: [],
  total_cents: 12000,
  payment_status: "unpaid",
  ...over,
});

describe("syncCheckout : paiement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    m.session = session();
    m.booking = booking();
    m.updates = [];
    m.updated = [{ id: "b1" }];
  });

  it("payée au bon montant : la location est confirmée", async () => {
    expect(await syncCheckout("cs_1")).toBe(true);
    expect(m.updates[0]).toMatchObject({ payment_status: "paid", payment_method: "card", status: "confirmed", stripe_payment_intent: "pi_1" });
    expect(m.notifyAdmins).toHaveBeenCalledWith(expect.objectContaining({ title: "Paiement reçu" }));
  });

  it("montant différent : l'argent est noté, sans confirmation, et l'admin est alerté", async () => {
    m.session = session({ amount_total: 9000 });
    await syncCheckout("cs_1");
    expect(m.updates[0]).toMatchObject({ payment_status: "paid" });
    expect(m.updates[0]).not.toHaveProperty("status");
    expect(m.notifyAdmins).toHaveBeenCalledWith(expect.objectContaining({ title: "Paiement à vérifier" }));
  });

  it("location annulée entre-temps : pas de confirmation", async () => {
    m.booking = booking({ status: "cancelled" });
    await syncCheckout("cs_1");
    expect(m.updates[0]).not.toHaveProperty("status");
  });

  it("déjà payée : rien n'est réécrit", async () => {
    m.booking = booking({ payment_status: "paid" });
    expect(await syncCheckout("cs_1")).toBe(true);
    expect(m.updates).toHaveLength(0);
  });

  it("page de paiement non payée : rien n'est écrit", async () => {
    m.session = session({ payment_status: "unpaid" });
    expect(await syncCheckout("cs_1")).toBe(false);
    expect(m.updates).toHaveLength(0);
  });

  it("une autre requête a déjà enregistré le paiement : pas de seconde notification", async () => {
    m.updated = [];
    expect(await syncCheckout("cs_1")).toBe(true);
    expect(m.notifyAdmins).not.toHaveBeenCalled();
    expect(m.notifyUser).not.toHaveBeenCalled();
  });
});
