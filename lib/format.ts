import type { Booking } from "@/lib/types";

const TZ = "America/Guadeloupe";

export const euros = (cents: number | null) =>
  cents === null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);

// La date est un jour civil (AAAA-MM-JJ) : on la formate en UTC pour qu'elle ne glisse pas.
export const day = (date: string) =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${date}T00:00:00Z`));

export const todayLocal = (offset = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offset * 86_400_000));

/** « lun. 21 décembre » ; `offset` : -1 pour la veille. */
export const shortDay = (date: string, offset = 0) =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(Date.parse(`${date}T00:00:00Z`) + offset * 86_400_000));

/**
 * Premier jour qu'on peut louer en ligne : le retrait se fait la veille avant 19h30. Passé 19h30, on compte à partir du lendemain
 * (19h30 + 4h30 = minuit). Même calcul dans la base : first_rental_day.
 */
export const firstRentalDay = (now = Date.now()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(now + 4.5 * 3_600_000 + 86_400_000));

export const STATUS: Record<Booking["status"], string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  picked_up: "Machine récupérée",
  completed: "Terminée",
  cancelled: "Annulée",
};

export const statusLabel = (b: Booking) =>
  b.status === "completed" ? "Machine rendue" : STATUS[b.status];

export const moment = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));

/** « Détachant », ou « 3 × Détachant ». */
export const lineLabel = (l: { name: string; qty: number }) => (l.qty > 1 ? `${l.qty} × ${l.name}` : l.name);

/** Ce qui est loué : les machines, ou les accessoires quand il n'y a pas de machine. */
export const material = (b: Booking) => (b.machines.length ? b.machines : b.options).map(lineLabel);

export const title = (b: Booking) => `Location ${material(b).join(" + ")}`;

// Sans machine, les accessoires loués sont déjà dans le titre.
export const optionsLabel = (b: Booking) => (b.machines.length ? b.options.map(lineLabel).join(", ") : "");

export function paymentLabel(b: Booking) {
  if (b.payment_status === "paid") return b.payment_method === "card" ? "Payée par carte" : "Payée sur place";
  if (b.payment_status === "refunded") return "Remboursée";
  if (b.status === "cancelled") return "Non payée";
  if (b.payment_method === "cash") return "À régler sur place";
  return "Paiement par carte à faire";
}
