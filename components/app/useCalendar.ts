import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CalendarRow } from "@/lib/types";

/**
 * Le calendrier et les jours de fermeture lus par le serveur. Ils suivent les relectures de la page (AutoRefresh) et
 * sont relus quand `answer` change : après un envoi refusé, quelqu'un a pu prendre le dernier exemplaire.
 */
export function useCalendar(first: CalendarRow[], firstClosed: string[], from: string, to: string, answer: unknown) {
  const [calendar, setCalendar] = useState(first);
  const [closed, setClosed] = useState(firstClosed);

  useEffect(() => setCalendar(first), [first]);
  useEffect(() => setClosed(firstClosed), [firstClosed]);

  useEffect(() => {
    let current = true;
    const supabase = createClient();
    Promise.all([
      supabase.rpc("calendar_availability", { p_from: from, p_to: to }),
      supabase.from("day_blocks").select("date").eq("scope", "all").gte("date", from),
    ]).then(([rows, blocks]) => {
      if (!current) return;
      if (rows.data) setCalendar(rows.data as CalendarRow[]);
      if (blocks.data) setClosed(blocks.data.map((b) => b.date as string));
    });
    return () => {
      current = false;
    };
  }, [from, to, answer]);

  return { calendar, closed };
}
