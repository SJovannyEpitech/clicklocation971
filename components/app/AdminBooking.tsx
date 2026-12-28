import Link from "next/link";
import BookingCard from "@/components/app/BookingCard";
import Submit from "@/components/app/Submit";
import { pickupPoint } from "@/lib/data";
import { SheetButton } from "@/components/app/Sheet";
import { day, euros, statusLabel, title, shortDay } from "@/lib/format";
import { refundBooking, updateBooking } from "@/app/actions/admin";
import type { Booking, Profile } from "@/lib/types";
import LinkLoader from "@/components/app/LinkLoader";

export type AdminRow = Booking & { profiles: Pick<Profile, "id" | "full_name" | "email"> | null };

export default function AdminBooking({ booking: b, back }: { booking: AdminRow; back: string }) {
  const open = b.status === "pending" || b.status === "confirmed";
  const Action = ({ action, label, primary, confirm }: { action: string; label: string; primary?: boolean; confirm?: string }) => (
    <form action={updateBooking}>
      <input type="hidden" name="id" value={b.id} />
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="back" value={back} />
      <Submit className={`btn btn--sm ${primary ? "btn--primary" : "btn--secondary"}`} confirm={confirm} danger={action === "cancel"}>{label}</Submit>
    </form>
  );
  return (
    <BookingCard
      booking={b}
      who={
        <p>
          <Link href={`/admin/clients/${b.user_id}`}>{b.profiles?.full_name || b.profiles?.email || "Client"}<LinkLoader /></Link>
          {" · "}
          <a href={`tel:${b.contact_phone.replace(/\s/g, "")}`}>{b.contact_phone}</a>
        </p>
      }
    >
      {b.status === "pending" && <Action action="confirm" label="Confirmer" primary />}
      {b.status === "confirmed" && (
        <Action action="pickup" label="Machine récupérée" primary confirm="Le client a récupéré la machine ?" />
      )}
      {b.status === "picked_up" && (
        <>
          <Action action="complete" label="Machine rendue" primary confirm="La machine est bien revenue ?" />
          <Action action="undo_pickup" label="Pas encore récupérée" />
        </>
      )}
      {b.payment_status === "unpaid" && b.total_cents !== null && b.status !== "cancelled" && (
        <Action action="cash_paid" label="Encaissé sur place" confirm="Confirmer l’encaissement sur place ?" />
      )}
      {b.payment_status === "paid" && (
        <form action={refundBooking}>
          <input type="hidden" name="id" value={b.id} />
          <input type="hidden" name="back" value={back} />
          <Submit
            className="btn btn--sm btn--secondary"
            danger
            confirm={
              b.payment_method === "card"
                ? `Rembourser ${euros(b.total_cents)} sur la carte du client ? C’est définitif.`
                : `Confirmer que vous avez rendu ${euros(b.total_cents)} sur place au client ?`
            }
          >
            {b.payment_method === "card" ? "Rembourser" : "Remboursé sur place"}
          </Submit>
        </form>
      )}
      {open && (
        <Action
          action="cancel"
          label="Annuler"
          confirm={b.payment_status === "paid" ? "Réservation déjà payée : l’annulation ne rembourse pas, utilisez le bouton Rembourser. Annuler ?" : "Annuler cette réservation ?"}
        />
      )}
    </BookingCard>
  );
}

/** Ligne compacte à toucher : le détail et les actions s'ouvrent en modale. */
export function AdminBookingRow({ booking: b, back }: { booking: AdminRow; back: string }) {
  const who = b.profiles?.full_name || b.profiles?.email || "Client";
  return (
    <SheetButton
      className="brow"
      title="Réservation"
      label={
        <>
          <span className="brow__main">
            <b>{title(b)}</b>
            <small>{who}</small>
            <small className="booking__date">{day(b.date)}</small>
            {b.status === "confirmed" && (
              <small>Retrait {shortDay(b.date, -1)}{b.pickup_point ? `, ${pickupPoint(b.pickup_point)?.name}` : ""}</small>
            )}
          </span>
          <span className="brow__side">
            <b>{euros(b.total_cents)}</b>
            <span className={`tag tag--${b.status}`}>{statusLabel(b)}</span>
            {b.is_late && <span className="tag tag--cancelled">En retard</span>}
          </span>
        </>
      }
    >
      <AdminBooking booking={b} back={back} />
    </SheetButton>
  );
}
