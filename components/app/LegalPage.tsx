import Shell from "@/components/app/Shell";

/** Page de texte légal : titre, date du texte si elle est donnée (AAAA-MM-JJ, voir LEGAL_UPDATED), puis sections. */
export default function LegalPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <Shell lagon>
      <article className="legal">
        <h1>{title}</h1>
        {updated && (
          <p className="legal__date">
            Mise à jour le <time dateTime={updated}>{new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(updated))}</time>
          </p>
        )}
        {children}
      </article>
    </Shell>
  );
}

/** Une ligne « libellé : valeur », omise si la valeur est vide. */
export function Fact({ label, value }: { label: string; value: string }) {
  return value ? (
    <li>
      <b>{label} :</b> {value}
    </li>
  ) : null;
}
