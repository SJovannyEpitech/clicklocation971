import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  booking: null as Record<string, unknown> | null,
  profile: null as Record<string, unknown> | null,
  notifyUser: vi.fn(),
}));

vi.mock("@/lib/push", () => ({ notifyAdmins: vi.fn(), notifyUser: m.notifyUser }));
vi.mock("@/lib/supabase/admin", () => ({
  adminClient: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === "profiles" ? m.profile : m.booking, error: null }) }) }),
    }),
  }),
}));

import { mailCustomer } from "@/lib/booking-mails";
import { PLACEHOLDER_DOMAIN } from "@/lib/clients";
import { paymentAbandoned } from "@/lib/stripe";
import type { Booking } from "@/lib/types";
import type Stripe from "stripe";

const booking = (over: Record<string, unknown> = {}) =>
  ({
    id: "b1",
    user_id: "u1",
    status: "pending",
    date: "2099-01-10",
    contact_phone: "+590690000000",
    machines: [{ id: "puzzi", name: "Puzzi", price_cents: 4500, qty: 1 }],
    options: [],
    pickup_point: "vito",
    total_cents: 4500,
    payment_method: "card",
    payment_status: "unpaid",
    hold_expires_at: "2099-01-01T00:00:00Z",
    stripe_session_id: "cs_1",
    ...over,
  }) as unknown as Booking;

const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}", { status: 201 }));
const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init.body)));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("BREVO_API_KEY", "key");
  vi.stubEnv("MAIL_FROM", "contact@example.test");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
  m.profile = { full_name: "Marie", email: "marie@example.test" };
  m.booking = booking() as unknown as Record<string, unknown>;
});

describe("e-mails de réservation", () => {
  it("écrit au seul client, avec le retrait la veille", async () => {
    await mailCustomer(booking(), "new");
    expect(sent().map((mail) => mail.to[0].email)).toEqual(["marie@example.test"]);
    expect(sent()[0].textContent).toContain("Retrait : ven. 9 janvier");
    expect(sent()[0].textContent).toContain("Station Vito de Calvaire");
  });

  it("n'écrit pas à une fiche client sans adresse", async () => {
    m.profile = { full_name: "Paul", email: null };
    await mailCustomer(booking(), "reminder");
    m.profile = { full_name: "Paul", email: `client-1@${PLACEHOLDER_DOMAIN}` };
    await mailCustomer(booking(), "reminder");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("n'envoie rien sans clé", async () => {
    vi.stubEnv("BREVO_API_KEY", "");
    await mailCustomer(booking(), "new");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("neutralise le HTML venu de la base", async () => {
    await mailCustomer(booking({ machines: [{ id: "x", name: '<a href="https://pirate.test">ici</a>', price_cents: 100, qty: 1 }] }), "new");
    expect(sent()[0].htmlContent).not.toContain('<a href="https://pirate.test">');
  });

  it("un envoi en échec ne fait rien échouer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockRejectedValueOnce(new Error("réseau"));
    await expect(mailCustomer(booking(), "paid")).resolves.toBeUndefined();
  });
});

describe("paiement non terminé", () => {
  const session = (over: Record<string, unknown> = {}) =>
    ({ id: "cs_1", metadata: { booking_id: "b1" }, payment_status: "unpaid", expires_at: Math.floor(Date.now() / 1000) - 5, ...over }) as unknown as Stripe.Checkout.Session;

  it("page expirée : le client est invité à reprendre", async () => {
    await paymentAbandoned(session());
    expect(sent()[0].subject).toBe("Votre paiement n’est pas terminé");
    expect(m.notifyUser).toHaveBeenCalledOnce();
  });

  it.each([
    ["payée", {}, { payment_status: "paid" }],
    ["annulée", {}, { status: "cancelled" }],
    ["remplacée par une autre page", {}, { stripe_session_id: "cs_2" }],
    ["au jour passé", {}, { date: "2000-01-01" }],
    ["fermée par nous avant son échéance", { expires_at: Math.floor(Date.now() / 1000) + 600 }, {}],
  ])("ne relance pas une réservation %s", async (_name, sessionOver, bookingOver) => {
    m.booking = booking(bookingOver) as unknown as Record<string, unknown>;
    await paymentAbandoned(session(sessionOver));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(m.notifyUser).not.toHaveBeenCalled();
  });
});
