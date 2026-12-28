import "server-only";
import { HOURS, pickupPoint } from "@/lib/data";
import { day, euros, lines, shortDay, title } from "@/lib/format";
import { LEGAL } from "@/lib/legal";
import { mailEnabled, sendMail } from "@/lib/mail";
import { adminClient } from "@/lib/supabase/admin";
import type { Booking, Profile } from "@/lib/types";

// Les e-mails d'une réservation, au client seulement : l'entreprise suit tout dans son tableau de bord (voir lib/push.ts).
export type CustomerMail = "new" | "confirmed" | "cancelled" | "paid" | "reminder" | "unfinished";

async function findClient(userId: string) {
  const db = adminClient();
  if (!db) return null;
  const { data } = await db.from("profiles").select("full_name, email").eq("id", userId).maybeSingle<Pick<Profile, "full_name" | "email">>();
  return data;
}

function details(b: Booking): [string, string][] {
  const options = lines(b);
  const point = pickupPoint(b.pickup_point);
  return [
    // Sans machine, les accessoires loués tiennent lieu de matériel.
    ["Matériel", b.machine_name ?? (b.options ?? []).map((o) => o.name).join(" + ")],
    ["Jour de location", day(b.date)],
    ...(options ? [["Options", options] as [string, string]] : []),
    ["Retrait", `${shortDay(b.date, -1)}, de ${HOURS.pickup}`],
    ...(point ? [["Point de retrait", `${point.name}, ${point.address}`] as [string, string]] : []),
    ["Montant", euros(b.total_cents)],
  ];
}

function content(b: Booking, kind: CustomerMail): { subject: string; text: string[] } {
  switch (kind) {
    case "new":
      if (b.status === "confirmed") return { subject: "Votre location est confirmée", text: ["Votre réservation est enregistrée et confirmée."] };
      return {
        subject: "Votre réservation est enregistrée",
        text: [b.payment_method === "card" ? "Elle sera confirmée dès que votre paiement par carte sera validé." : "Nous vous la confirmerons très vite. Le règlement se fait sur place."],
      };
    case "confirmed":
      return { subject: "Réservation confirmée", text: ["Votre réservation est confirmée."] };
    case "cancelled":
      return { subject: "Réservation annulée", text: ["Votre réservation a été annulée."] };
    case "paid":
      return { subject: "Paiement reçu", text: ["Merci, votre paiement est enregistré. La facture est disponible dans votre compte."] };
    case "reminder":
      // Envoyé le matin de la veille (/api/cron/rappels) : le retrait a lieu le soir même.
      return {
        subject: "Rappel : votre retrait est ce soir",
        text: [
          `Votre matériel vous attend aujourd’hui de ${HOURS.pickup}. Il se rend demain avant ${HOURS.back}, au même endroit.`,
          ...(b.payment_status === "unpaid" ? ["Le règlement reste à faire."] : []),
          `Un empêchement ? Appelez-nous au ${LEGAL.phone}.`,
        ],
      };
    case "unfinished":
      return {
        subject: "Votre paiement n’est pas terminé",
        text: [
          "Vous avez commencé à payer votre réservation sans aller jusqu’au bout. Aucun montant n’a été débité.",
          b.hold_expires_at ? "Le matériel n’est plus retenu pour vous : reprenez vite le paiement depuis votre compte, tant qu’il est libre." : "Vous pouvez reprendre le paiement à tout moment depuis votre compte.",
        ],
      };
  }
}

// Comme sendMail : au mieux, jamais d'exception vers la réservation ou le paiement qui appelle.
export async function mailCustomer(b: Booking, kind: CustomerMail) {
  if (!mailEnabled()) return;
  try {
    const client = await findClient(b.user_id);
    if (!client?.email) return;
    await sendMail({ to: client.email, ...content(b, kind), rows: details(b), link: { label: "Voir mon compte", path: "/compte" } });
  } catch (error) {
    console.error("E-mail de réservation", error instanceof Error ? error.message : error);
  }
}
