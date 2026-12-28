import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { releaseAlerts } from "@/lib/alerts";
import { mailCustomer } from "@/lib/booking-mails";
import { notifyUser } from "@/lib/push";
import { HOURS, pickupPoint } from "@/lib/data";
import { title, todayLocal } from "@/lib/format";
import type { Booking } from "@/lib/types";

// Chaque jour (vercel.json) : rappel aux clients attendus le lendemain, alertes de disponibilité à envoyer.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Refusé" }, { status: 401 });
  }
  const db = adminClient();
  if (!db) return NextResponse.json({ error: "Non configuré" }, { status: 503 });
  const { data, error } = await db
    .from("bookings")
    .update({ reminded_at: new Date().toISOString() })
    .eq("date", todayLocal(1))
    .eq("status", "confirmed")
    .is("reminded_at", null)
    .select("*")
    .returns<Booking[]>();
  if (error) return NextResponse.json({ error: "Échec" }, { status: 500 });
  for (const b of data ?? []) {
    await notifyUser(b.user_id, {
      title: "Retrait ce soir",
      body: `${title(b)} : retrait aujourd’hui de ${HOURS.pickup}${pickupPoint(b.pickup_point) ? `, ${pickupPoint(b.pickup_point)?.name}` : ""}.`,
      url: "/compte",
      tag: `reminder-${b.id}`,
    });
    await mailCustomer(b, "reminder");
  }
  // Filet de sécurité : une réservation carte non payée libère sa machine sans qu'aucune action ne l'annonce.
  const released = await releaseAlerts();
  return NextResponse.json({ sent: data?.length ?? 0, alerts: released });
}
