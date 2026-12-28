import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Shell from "@/components/app/Shell";
import AddressField from "@/components/app/AddressField";
import BookingCard from "@/components/app/BookingCard";
import Loyalty, { LoyaltyHero } from "@/components/app/Loyalty";
import { InstallSection } from "@/components/app/InstallHint";
import Notifications from "@/components/app/Notifications";
import Pager from "@/components/app/Pager";
import PhoneField from "@/components/app/PhoneField";
import DeleteAccount from "@/components/app/DeleteAccount";
import SignOut from "@/components/app/SignOut";
import Submit from "@/components/app/Submit";
import { cancelBooking, deleteAlert, payBooking, updateProfile } from "@/app/actions/bookings";
import { requireUser } from "@/lib/auth";
import { tooMany } from "@/lib/ratelimit";
import { loadLoyalty } from "@/lib/loyalty-data";
import { HOURS, PHONE, pickupPoint } from "@/lib/data";
import { done, message } from "@/lib/errors";
import { day, euros, todayLocal } from "@/lib/format";
import { pageCount, pageNumber } from "@/lib/pagination";
import { cardEnabled, syncCheckout } from "@/lib/stripe";
import type { Booking, StockAlert } from "@/lib/types";
import Alert from "@/components/app/Alert";
import LinkLoader from "@/components/app/LinkLoader";

const PAGE_SIZE = 10;

export const metadata: Metadata = { title: "Mon compte", robots: { index: false } };

type Search = Promise<{ [key: string]: string | undefined }>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const { supabase, user, profile } = await requireUser("/compte");

  // Retour de Stripe : on relit le paiement tout de suite, sans attendre le webhook.
  if (params.paiement === "retour" && params.session_id) {
    // Chaque passage interroge Stripe : au-delà de la limite, on n'interroge plus et le webhook prend le relais.
    const slowDown = await tooMany("paymentReturn", user.id);
    const paid = !slowDown && (await syncCheckout(params.session_id).catch(() => false));
    redirect(`/compte?paiement=${paid ? "ok" : "attente"}`);
  }

  // .eq explicite : un administrateur voit tout par RLS, mais ici seulement ses propres réservations.
  const { data, error } = await supabase
    .from("bookings").select("*, is_late").eq("user_id", user.id).order("date", { ascending: false }).returns<Booking[]>();
  const alerts = (
    await supabase
      .from("stock_alerts").select("*, machines(name)").eq("user_id", user.id).order("created_at", { ascending: false })
      .returns<(StockAlert & { machines: { name: string } | null })[]>()
  ).data ?? [];
  const all = data ?? [];
  const loyalty = await loadLoyalty(supabase, user.id);
  const today = todayLocal();
  const active = (b: Booking) =>
    b.status === "picked_up" || (b.date >= today && (b.status === "pending" || b.status === "confirmed"));
  const upcoming = all.filter(active).reverse();
  const past = all.filter((b) => !active(b));
  const pages = pageCount(past.length, PAGE_SIZE);
  const page = Math.min(pageNumber(params.page), pages);
  const pastPage = past.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const spent = all.filter((b) => b.payment_status === "paid").reduce((sum, b) => sum + (b.total_cents ?? 0), 0);

  const notice =
    params.paiement === "ok" ? "Paiement reçu. Votre réservation est enregistrée. Votre facture est à télécharger sur la réservation."
    : params.paiement === "attente" ? "Paiement en cours de vérification. Il s’affichera ici dans un instant."
    : params.paiement === "annule" ? "Paiement interrompu. Vous pouvez le reprendre ci-dessous."
    : params.nouvelle === "location" ? "Réservation envoyée. Nous la confirmons rapidement."
    : params.profil === "ok" ? "Profil enregistré."
    : params.ok ? done(params.ok) ?? null
    : null;

  return (
    <Shell wide="xl" lagon>
      <div className="title-row">
        <h1>Bonjour{profile?.full_name ? ` ${profile.full_name.split(" ")[0]}` : ""}</h1>
        <Link href="/reserver" className="btn btn--primary">Réserver<LinkLoader /></Link>
      </div>
      {notice && <Alert tone={params.paiement === "attente" || params.paiement === "annule" ? "warning" : "success"}>{notice}</Alert>}
      {params.erreur && <Alert tone="error">{message(params.erreur)}</Alert>}
      {error && <Alert tone="error">Vos réservations ne peuvent pas être chargées pour le moment.</Alert>}
      <Notifications />
      {loyalty && <LoyaltyHero balance={profile?.loyalty_points_balance ?? 0} data={loyalty} />}

      <div className="account">
      <div className="account__main">
      <section aria-labelledby="avenir">
        <h2 id="avenir">À venir</h2>
        {upcoming.length === 0 && <p className="empty">Rien de prévu pour le moment.</p>}
        <div className="list">
          {upcoming.map((b) => (
            <BookingCard booking={b} key={b.id}>
              {b.payment_status === "unpaid" && b.total_cents !== null && cardEnabled() && (
                <form action={payBooking}>
                  <input type="hidden" name="id" value={b.id} />
                  <Submit className="btn btn--primary btn--sm">Payer {euros(b.total_cents)} par carte</Submit>
                </form>
              )}
              {b.status === "picked_up" ? (
                <p>À rapporter avant {HOURS.back}{pickupPoint(b.pickup_point) ? ` : ${pickupPoint(b.pickup_point)?.name}` : ""}.</p>
              ) : b.payment_status === "unpaid" ? (
                <form action={cancelBooking}>
                  <input type="hidden" name="id" value={b.id} />
                  <Submit className="btn btn--secondary btn--sm" confirm="Annuler cette réservation ?" danger>Annuler</Submit>
                </form>
              ) : (
                <p>Pour modifier une réservation payée, appelez le {PHONE}.</p>
              )}
            </BookingCard>
          ))}
        </div>
      </section>

      {alerts.length > 0 && (
        <section aria-labelledby="alertes">
          <h2 id="alertes">Mes alertes</h2>
          <div className="list">
            {alerts.map((a) => {
              const what = a.machines?.name ?? "Une machine";
              const query = new URLSearchParams();
              if (a.machine_id) query.set("machine", a.machine_id);
              if (a.date) query.set("date", a.date);
              return (
                <article className="booking" key={a.id}>
                  <p>
                    <strong>{what}</strong>
                    {a.date ? ` · ${day(a.date)}` : " · retour en stock"}
                  </p>
                  <p className="booking__tags">
                    {a.notified_at ? <span className="tag tag--confirmed">Disponible</span> : <span className="tag tag--pending">On vous prévient</span>}
                  </p>
                  <div className="booking__actions">
                    {a.notified_at && <Link href={`/reserver?${query}`} className="btn btn--primary btn--sm">Réserver<LinkLoader /></Link>}
                    <form action={deleteAlert}>
                      <input type="hidden" name="id" value={a.id} />
                      <Submit className="btn btn--secondary btn--sm">{a.notified_at ? "Supprimer" : "Ne plus m’alerter"}</Submit>
                    </form>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="historique">
        <h2 id="historique">Historique</h2>
        {past.length === 0 ? (
          <p className="empty">Vos locations passées apparaîtront ici.</p>
        ) : (
          <p>Total réglé : <strong>{euros(spent)}</strong></p>
        )}
        <div className="list">{pastPage.map((b) => <BookingCard booking={b} key={b.id} fold />)}</div>
        <Pager page={page} pages={pages} href={(p) => `/compte?page=${p}#historique`} />
      </section>
      </div>

      <div className="account__side">
      {loyalty && <Loyalty balance={profile?.loyalty_points_balance ?? 0} data={loyalty} />}

      <section aria-labelledby="profil">
        <h2 id="profil">Mon profil</h2>
        <form action={updateProfile} className="aform">
          <label className="afield">
            <span>Prénom et nom</span>
            <input name="full_name" autoComplete="name" maxLength={120} defaultValue={profile?.full_name ?? ""} />
          </label>
          <PhoneField defaultValue={profile?.phone ?? ""} />
          {/* Colonne absente tant que la migration « adresse » n'est pas appliquée. */}
          {profile && profile.address !== undefined && (
            <AddressField
              defaultValue={profile.address ?? ""}
              defaultCoords={profile.address_lat != null && profile.address_lon != null ? { lat: profile.address_lat, lon: profile.address_lon } : null}
            />
          )}
          <p>{user.email}</p>
          <div className="booking__actions">
            <Submit className="btn btn--primary btn--sm">Enregistrer</Submit>
            <SignOut />
          </div>
        </form>
        <DeleteAccount />
      </section>

      <InstallSection />
      </div>
      </div>
    </Shell>
  );
}
