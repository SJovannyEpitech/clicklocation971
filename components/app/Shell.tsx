import Link from "next/link";
import Brand from "@/components/Brand";
import { getSession } from "@/lib/auth";
import { LEGAL_LINKS } from "@/lib/legal";
import AutoRefresh from "@/components/app/AutoRefresh";
import RegisterSW from "@/components/app/RegisterSW";
import TabBar from "@/components/app/TabBar";
import "@/app/app.css";

// Habillage commun aux pages de l'application : en-tête, et barre d'onglets sur téléphone.
// wide : colonne large de l'administration ; "xl" : page à deux colonnes (compte) qui prend la largeur de l'écran.
// lagon : page du client ou de la gestion, sur le bleu de l'accueil (fin de app/app.css). Les pages légales restent noires.
export default async function Shell({ children, wide = false, lagon = false }: { children: React.ReactNode; wide?: boolean | "xl"; lagon?: boolean }) {
  const { user, profile } = await getSession();
  const links = [
    { href: "/reserver", label: "Réserver" },
    user ? { href: "/compte", label: "Mon compte" } : { href: "/connexion", label: "Connexion" },
    ...(profile?.role === "admin" ? [{ href: "/admin/reservations", label: "Gestion", section: "/admin" }] : []),
  ];
  return (
    <div className={lagon ? "app app--lagon" : "app"}>
      <header className="app-head">
        <Brand href="/" />
        <TabBar links={links} />
      </header>
      <main className={wide === "xl" ? "app-main app-main--xl" : wide ? "app-main app-main--wide" : "app-main"}>{children}</main>
      <nav className="legal-links" aria-label="Informations légales">
        {LEGAL_LINKS.map(({ href, label }) => (
          <Link key={href} href={href}>{label}</Link>
        ))}
      </nav>
      <RegisterSW admin={profile?.role === "admin"} />
      {user && <AutoRefresh />}
    </div>
  );
}
