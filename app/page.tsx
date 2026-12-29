/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import JsonLd from "@/components/JsonLd";
import HeroVideo from "@/components/HeroVideo";
import Reveal from "@/components/Reveal";
import Ring from "@/components/Ring";
import TopBar from "@/components/TopBar";
import { businessJsonLd, catalogJsonLd, websiteJsonLd } from "@/lib/business";
import { homeMachines, homeOptions, type HomeMachine, type HomeOption } from "@/lib/catalog";
import {
  BOOKING, CTA, EMAIL, FACEBOOK, HOURS, INSTAGRAM, OPTIONS, PHONE, PICKUP_POINTS, PRESTATIONS, REVIEWS, TEL, UNIVERSES, WHATSAPP,
} from "@/lib/data";
import { firstRentalDay, shortDay } from "@/lib/format";
import { LEGAL_LINKS } from "@/lib/legal";
import "@/app/home.css";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const NAV = [
  ["#machines", "Machines"],
  ["#veille", "Retrait la veille"],
  ["#retrait", "Où retirer"],
  ["#contact", "Contactez-nous"],
];

/** Un nombre reste sur la même ligne que son unité : « 150 bars », « 16 m ». */
const glue = (name: string) => name.replace(/(\d) (m|bars)\b/g, "$1\u00a0$2");

/** L'indice d'un élément dans son groupe : il décale son apparition de celle de ses voisins. */
const at = (i: number) => ({ "--i": i }) as CSSProperties;

type Universe = (typeof UNIVERSES)[number] & { machines: HomeMachine[]; options: HomeOption[] };

/** Les accessoires du besoin ; ceux que le site ne connaît pas (ajoutés par l'administrateur) restent sur la page de réservation. */
const extrasOf = (universe: (typeof UNIVERSES)[number], options: HomeOption[]) =>
  options.filter((o) => {
    const known = OPTIONS.find((k) => k.id === o.id);
    return !!known && universe.families.includes(known.families[0]);
  });

function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const PLUS = "M12 4v16M4 12h16";
const DOWN = "M12 5v14M6 13l6 6 6-6";
const CHECK = "M5 12.5l4.5 4.5L19 7.5";
const RIGHT = "M5 12h14M13 6l6 6-6 6";
const CALL = "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2";

function UniverseSection({ id, title, text, machines, options }: Universe) {
  // Un accessoire qui ne se loue pas seul part avec la première machine qui l'accepte.
  const link = (o: HomeOption) => {
    const known = OPTIONS.find((k) => k.id === o.id);
    const machine = known?.only ?? (machines.find((m) => known?.families.includes(m.family)) ?? machines[0])?.id;
    const first = o.standalone || !machine ? "" : `machine=${machine}&`;
    return `${BOOKING}?${first}options=${o.id}`;
  };
  // La perche a sa photo en situation : elle sort de la liste des accessoires.
  const pole = options.find((o) => o.id === "perche");
  // Le matériel qui se loue aussi seul passe avant les produits.
  const shown = options.filter((o) => o !== pole).sort((a, b) => Number(b.standalone) - Number(a.standalone));
  return (
    <section className={`uni uni--${id}`} id={id} aria-labelledby={`${id}-h`}>
      <div className="wrap">
        <div className="head">
          <h2 id={`${id}-h`}>{title}</h2>
          {text && <p>{text}</p>}
        </div>
        <ul className="cards" data-count={machines.length}>
          {machines.map((m, i) => (
            <li className="card" key={m.id} data-big={m.family === "textile" || undefined} data-reveal style={at(i % 3)}>
              <a href={`${BOOKING}?machine=${m.id}`}>
                {m.img && <div className="card__shot"><img src={m.img} alt={m.alt} loading="lazy" /></div>}
                <div className="card__body">
                  <h3>{glue(m.name)}</h3>
                  {m.use && <p>{m.use}</p>}
                  <span className="card__go"><Icon d={RIGHT} /></span>
                </div>
              </a>
            </li>
          ))}
        </ul>
        {pole && (
          <a className="reach" href={link(pole)} data-reveal>
            <img src="/images/perche.jpg" alt="Une personne lave un haut mur blanc depuis le sol avec une perche" width={713} height={454} loading="lazy" />
            <div>
              <h3>{glue(pole.name)}</h3>
              <p>{pole.text} {pole.standalone && "Se loue aussi seule."}</p>
              <span className="btn btn--primary btn--sm">Réserver la perche</span>
            </div>
          </a>
        )}
        {shown.length > 0 && (
          <div className="adds" data-reveal>
            <h3>À ajouter à votre machine</h3>
            <ul>
              {shown.map((o) => (
                <li key={o.id}>
                  <a href={link(o)}>
                    {o.image ? <img src={o.image} alt="" loading="lazy" /> : <span className="adds__plus"><Icon d={PLUS} size={18} /></span>}
                    <span>
                      {glue(o.name)}
                      {o.standalone && <small>Se loue aussi seul</small>}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

function WhatsAppIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 20.5 4.8 16A8.6 8.6 0 1 1 8 19.2Z" />
      <path d="M9 8.6c0 3.4 3 6.4 6.4 6.4.7 0 1.3-.6 1.3-1.3l-2-1-1 1c-1.300-.5-2.400-1.600-2.900-2.900l1-1-1-2C9.600 7.300 9 7.900 9 8.600Z" />
    </svg>
  );
}

export default async function Home() {
  const [machines, options] = await Promise.all([homeMachines(), homeOptions()]);
  const next = firstRentalDay();
  // Dans une section, les machines d'une même famille restent côte à côte ; à famille égale, l'ordre de la base.
  const machinesOf = ({ families }: (typeof UNIVERSES)[number]) =>
    machines.filter((m) => families.includes(m.family)).sort((a, b) => families.indexOf(a.family) - families.indexOf(b.family));
  const universes = UNIVERSES
    .map((u) => ({ ...u, machines: machinesOf(u), options: extrasOf(u, options) }))
    .filter((u) => u.machines.length || u.options.length);
  const prices = machines.map((m) => m.price).filter((p) => p > 0);
  const from = prices.length ? Math.min(...prices).toLocaleString("fr-FR") : null;

  return (
    <div className="home">
      <a className="skip" href="#contenu">Aller au contenu</a>
      <TopBar nav={NAV} booking={BOOKING} cta={CTA} />

      <main id="contenu">
        <section className="hero" aria-labelledby="hero-h">
          <HeroVideo />
          <div className="wrap hero__grid">
            <div className="hero__text">
              <h1 id="hero-h">Louez votre matériel de nettoyage en&nbsp;<span>Guadeloupe</span></h1>
              <p className="hero__lead">Réservez en ligne, retirez à <span>Baie-Mahault</span>.</p>
              <div className="hero__btns">
                <a className="btn btn--primary" href={BOOKING}>Réserver une machine</a>
                <a className="btn btn--secondary" href={WHATSAPP}><WhatsAppIcon />{PHONE}</a>
              </div>
              <ul className="hero__facts">
                {from && <li><Icon d={CHECK} size={18} />Dès {from}&nbsp;€ la journée</li>}
                <li><Icon d={CHECK} size={18} />Retrait la veille</li>
                <li><Icon d={CHECK} size={18} />7 jours sur 7</li>
              </ul>
            </div>
          </div>
        </section>

        <div id="machines">
          <section className="need" aria-labelledby="need-h">
            <div className="wrap">
              <h2 id="need-h">Quel est votre besoin ?</h2>
              <ul className="need__list">
                {universes.filter((u) => u.machines.length).map((u, i) => (
                  <li key={u.id} style={at(i)}>
                    <a href={`#${u.id}`}>
                      <div className="need__shot">
                        <Ring part="circle" />
                        <img src={u.machines.find((m) => m.img)?.img ?? "/logo.png"} alt="" />
                        <Ring part="wave" />
                      </div>
                      <div className="need__text">
                        <h3>{u.title}</h3>
                        <p>{u.examples}</p>
                        <span className="need__go"><Icon d={DOWN} /></span>
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </section>
          {universes.map((u) => <UniverseSection key={u.id} {...u} />)}
        </div>

        <section className="eve" id="veille" aria-labelledby="veille-h">
          <div className="wrap">
            <h2 id="veille-h">Une journée payée, la machine chez vous dès la veille au soir</h2>
            <ol className="axis">
              <li className="axis__pickup"><b>Retrait</b><span>{shortDay(next, -1)}</span><span>{HOURS.pickup}</span></li>
              <li className="axis__night"><b>La nuit est offerte</b><span>Installez-vous, lisez la notice, préparez la pièce.</span></li>
              <li className="axis__day"><b>Votre jour de location</b><span>{shortDay(next)}</span><span>{HOURS.day}</span></li>
              <li className="axis__back"><b>Retour</b><span>avant {HOURS.back}</span></li>
            </ol>
            <div className="eve__foot">
              <p>Premier jour réservable en ligne : {shortDay(next)}.</p>
              <a className="btn eve__btn" href={`${BOOKING}?date=${next}`}>Réserver ce jour</a>
            </div>
          </div>
        </section>

        <section className="places" id="retrait" aria-labelledby="retrait-h">
          <div className="wrap">
            <div className="head">
              <h2 id="retrait-h">Deux points de retrait à Baie-Mahault</h2>
              <p>Vous choisissez en réservant. Ouvert tous les jours de {HOURS.day}, week-ends et jours fériés compris.</p>
            </div>
            <ul className="places__list">
              {PICKUP_POINTS.map((p) => (
                <li key={p.id}>
                  <h3>{p.name}</h3>
                  <p>{p.address}</p>
                  <div className="places__links">
                    <a className="btn btn--secondary btn--sm" href={`${BOOKING}?retrait=${p.id}`}>Réserver avec ce retrait</a>
                    <a className="text-link" href={p.map} target="_blank" rel="noopener">Voir sur la carte</a>
                  </div>
                </li>
              ))}
            </ul>
            <p className="places__more">Vous ne pouvez pas vous déplacer ? La livraison est possible : <a className="text-link" href={TEL}>appelez-nous</a> avant de réserver.</p>
          </div>
        </section>

        <section className="contact" id="contact" aria-labelledby="contact-h">
          <div className="wrap contact__grid">
            <div>
              <h2 id="contact-h">Contactez-nous</h2>
              <p>Pas envie de frotter ? Nous proposons aussi des prestations : nous venons nettoyer chez vous.</p>
              <p className="contact__only">Les prestations se demandent uniquement par téléphone.</p>
              <a className="btn btn--primary" href={TEL}><Icon d={CALL} />Appeler le {PHONE}</a>
            </div>
            <div>
              <h3>Ce que nous nettoyons</h3>
              <ul className="contact__items">
                {PRESTATIONS.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap foot__grid">
          <div className="foot__brand">
            <img src="/logo.png" alt="Click Location 971" width={132} height={132} loading="lazy" />
            <p>Location de matériel de nettoyage en Guadeloupe.</p>
          </div>
          <div>
            <h2>Nous joindre</h2>
            <ul>
              <li><a href={TEL}>{PHONE}</a></li>
              <li><a href={WHATSAPP}>WhatsApp</a></li>
              <li><a href={`mailto:${EMAIL}`}>E-mail</a></li>
              <li><a href={INSTAGRAM}>Instagram</a></li>
              <li><a href={FACEBOOK}>Facebook</a></li>
            </ul>
          </div>
          <div>
            <h2>Horaires</h2>
            <ul>
              <li>Tous les jours, {HOURS.day}</li>
              <li>Retrait la veille, {HOURS.pickup}</li>
            </ul>
          </div>
          <div>
            <h2>Le site</h2>
            <ul>
              <li><a href={BOOKING}>{CTA}</a></li>
              <li><a href="/compte">Mon compte</a></li>
              <li><a href="/questions">Questions</a></li>
              <li><a href={REVIEWS}>Avis Google</a></li>
            </ul>
          </div>
        </div>
        <p className="wrap foot__legal">
          <span>© 2026 Click Location 971</span>
          {LEGAL_LINKS.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
          <a href="https://jovanny-simon.vercel.app/fr/pro" target="_blank" rel="noopener noreferrer">Besoin d&apos;un site ?</a>
        </p>
      </footer>

      <nav className="dock" aria-label="Réservation">
        <a className="btn btn--primary" href={BOOKING}>Réserver une machine</a>
        <a className="btn btn--secondary dock__wa" href={WHATSAPP} aria-label="Écrire sur WhatsApp"><WhatsAppIcon /></a>
      </nav>

      <Reveal />
      <JsonLd data={websiteJsonLd()} />
      <JsonLd data={businessJsonLd(machines)} />
      <JsonLd data={catalogJsonLd(machines, options)} />
    </div>
  );
}
