"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import LinkLoader from "@/components/app/LinkLoader";

// section : l'onglet reste actif sur toutes les pages de ce dossier, pas seulement sous sa destination.
export default function TabBar({ links }: { links: { href: string; label: string; section?: string }[] }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  // Si la barre défile, l'onglet actif est centré (seulement le défilement horizontal de la barre).
  useEffect(() => {
    const bar = nav.current;
    const active = bar?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!bar || !active) return;
    bar.scrollTo({ left: active.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2 });
  }, [path]);
  return (
    <nav className="app-tabs" aria-label="Application" ref={nav}>
      {links.map(({ href, label, section = href }) => (
        <Link key={href} href={href} aria-current={path === section || path.startsWith(`${section}/`) ? "page" : undefined}>
          {label}
          <LinkLoader />
        </Link>
      ))}
    </nav>
  );
}
