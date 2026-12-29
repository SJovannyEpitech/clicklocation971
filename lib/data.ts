// Toutes les infos du site vivent ici : contacts, horaires, points de retrait, matériel, questions.
// Sources : informations données par Click Location 971 et clicklocation971.bookinbeautiful.fr (décembre 2026).
// Les prix et les stocks affichés viennent de la base ; ceux d'ici ne servent que si elle ne répond pas.

export const BOOKING = "/reserver";
export const CTA = "Réserver";
export const PHONE = "0690 81 74 72";
export const TEL = "tel:+590690817472";
export const WHATSAPP = "https://wa.me/590690817472";
export const EMAIL = "am.wash.guadeloupe@gmail.com";
export const INSTAGRAM = "https://www.instagram.com/click_location_971";
export const FACEBOOK = "https://www.facebook.com/CLICKLOCATION971";
export const REVIEWS = "https://search.google.com/local/reviews?placeid=ChIJb70Ps-tDE4wRxkpTwuklNV8";

// Le rythme d'une location. Les mêmes heures sont utilisées par la base : 19h30 dans first_rental_day, 18h dans is_late.
export const HOURS = { pickup: "17h à 19h30", day: "6h30 à 18h", back: "18h" } as const;

export type PickupId = "pepinieres" | "vito";
const map = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
export const PICKUP_POINTS: { id: PickupId; name: string; address: string; map: string }[] = [
  { id: "pepinieres", name: "Résidence Les Pépinières", address: "Route de Destrellan, 97122 Baie-Mahault", map: map("Résidence Les Pépinières, Route de Destrellan, 97122 Baie-Mahault, Guadeloupe") },
  { id: "vito", name: "Station Vito de Calvaire", address: "Calvaire, 97122 Baie-Mahault", map: map("Station Vito Calvaire, 97122 Baie-Mahault, Guadeloupe") },
];
export const pickupPoint = (id: string | null | undefined) => PICKUP_POINTS.find((p) => p.id === id);

/** La famille d'une machine dit avec quels accessoires elle se loue. */
export type FamilyId = "textile" | "exterieur" | "energie" | "vapeur" | "aspiration" | "bois" | "autre";

/**
 * Sur l'accueil, les familles sont regroupées par besoin : c'est la question que se pose le client.
 * L'accueil ne montre que le matériel listé ici ; ce que l'administrateur ajoute n'apparaît que sur la page de réservation.
 */
export type UniverseId = "interieur" | "exterieur" | "menuiserie";
export const UNIVERSES: { id: UniverseId; title: string; examples: string; text: string; families: FamilyId[] }[] = [
  { id: "interieur", title: "Intérieur", examples: "Canapés, matelas, tapis, sièges auto et sols", text: "La shampouineuse lave le tissu et reprend l’eau sale, la vapeur décrasse les joints, l’aspirateur ramasse le reste.", families: ["textile", "vapeur", "aspiration"] },
  { id: "exterieur", title: "Extérieur", examples: "Terrasses, façades, murs et carrosserie", text: "Mousse sur la terrasse, façade noircie, voiture pleine de boue : la pression décolle ce que le balai laisse.", families: ["exterieur", "energie"] },
  { id: "menuiserie", title: "Menuiserie", examples: "Rainures, moulures et bords arrondis", text: "Un chant à arrondir, une rainure à creuser.", families: ["bois"] },
];

export type KnownMachine = { id: string; name: string; price: number; family: FamilyId; use: string; img: string | null; alt: string };
export const MACHINES: KnownMachine[] = [
  { id: "puzzi", name: "Shampouineuse Kärcher Puzzi 8/1", price: 50, family: "textile", use: "La shampouineuse professionnelle, pour les taches tenaces et les grandes surfaces.", img: "/machines/puzzi.webp", alt: "Shampouineuse professionnelle grise Kärcher Puzzi 8/1 avec son flexible et son suceur" },
  { id: "se", name: "Shampouineuse Kärcher SE", price: 35, family: "textile", use: "La shampouineuse pour l’entretien régulier du canapé, du tapis ou de la voiture.", img: "/machines/se.webp", alt: "Shampouineuse jaune Kärcher SE avec son tube et son suceur" },
  { id: "karcher-se-3-18", name: "Kärcher SE 3-18", price: 30, family: "textile", use: "La shampouineuse sans fil, pour les textiles loin d’une prise.", img: null, alt: "Shampouineuse sans fil jaune et noire Kärcher SE 3-18 avec son flexible et ses suceurs" },
  { id: "hp-thermique", name: "Nettoyeur haute pression thermique 280 bars", price: 50, family: "exterieur", use: "Moteur à essence : il se passe de prise électrique.", img: "/machines/hp-thermique.webp", alt: "Nettoyeur haute pression à moteur thermique sur deux roues" },
  { id: "hp-electrique", name: "Nettoyeur haute pression électrique 195 bars", price: 40, family: "exterieur", use: "À brancher sur une prise.", img: "/machines/hp-electrique.webp", alt: "Nettoyeur haute pression électrique gris avec sa lance" },
  { id: "sc4", name: "Nettoyeur vapeur Kärcher SC4", price: 30, family: "vapeur", use: "Pour les sols, les joints, la cuisine et la salle de bains.", img: "/machines/sc4.webp", alt: "Nettoyeur vapeur jaune Kärcher SC4 avec son balai" },
  { id: "defonceuse", name: "Défonceuse", price: 40, family: "bois", use: "Rainures, moulures et bords arrondis.", img: "/machines/defonceuse.webp", alt: "Défonceuse Bosch POF 1200 AE verte avec sa base plongeante et son guide" },
  { id: "wd3", name: "Aspirateur Kärcher WD3", price: 30, family: "aspiration", use: "Il aspire la poussière comme l’eau : voiture, garage, après des travaux.", img: "/machines/wd3.webp", alt: "Aspirateur jaune Kärcher WD3 avec son tube et ses suceurs" },
  { id: "vacuumtech", name: "Aspirateur Vacuumtech", price: 30, family: "aspiration", use: "Aspirateur traîneau avec brosse de sol, pour les sols de la maison.", img: "/machines/vacuumtech.webp", alt: "Aspirateur traîneau Vacuumtech blanc et gris avec son tube et sa brosse" },
  // Famille « energie » : affiché avec l'extérieur, mais sans les accessoires de la haute pression. Sa photo vient de la base.
  { id: "groupe-electrogene-3000w", name: "Groupe électrogène 3000W", price: 60, family: "energie", use: "Du courant pour vos outils, ou en secours.", img: null, alt: "Groupe électrogène jaune et noir DEFITEC sur roues" },
];

/** `families` : les machines avec lesquelles l'accessoire est proposé ; `only` : une seule machine. */
export type KnownOption = { id: string; name: string; price: number; standalone: boolean; families: FamilyId[]; only?: string; text: string; img: string | null };
export const OPTIONS: KnownOption[] = [
  { id: "manche-puzzi", name: "Manche pour Puzzi 8/1", price: 30, standalone: false, families: ["textile"], only: "puzzi", text: "Se monte sur la Puzzi 8/1.", img: null },
  { id: "perche", name: "Perche 8 m", price: 40, standalone: true, families: ["exterieur"], text: "Pour laver une façade ou un mur haut depuis le sol.", img: "/machines/perche.webp" },
  { id: "rallonge-hp", name: "Rallonge haute pression 16 m", price: 25, standalone: true, families: ["exterieur"], text: "16 m de tuyau en plus entre la machine et la lance.", img: null },
  { id: "visseuse", name: "Visseuse et brosses", price: 12, standalone: true, families: ["textile", "vapeur"], text: "Les brosses frottent à votre place les taches et les joints incrustés.", img: "/machines/visseuse.webp" },
  { id: "produit-shampouineuse", name: "Produit shampouineuse supplémentaire", price: 3.5, standalone: false, families: ["textile"], text: "", img: null },
  { id: "detachant", name: "Produit détachant", price: 4.5, standalone: false, families: ["textile"], text: "", img: null },
  { id: "desodorisant", name: "Désodorisant", price: 6, standalone: false, families: ["textile"], text: "", img: null },
  { id: "produit-hp", name: "Produit nettoyant haute pression", price: 10, standalone: false, families: ["exterieur"], text: "", img: null },
];

export const familyOf = (machineId: string): FamilyId => MACHINES.find((m) => m.id === machineId)?.family ?? "autre";

/** Un accessoire inconnu du site (ajouté depuis « Tarifs et stock ») est proposé avec toutes les machines. */
export function optionFits(optionId: string, machineId: string) {
  const option = OPTIONS.find((o) => o.id === optionId);
  if (!option) return true;
  return option.only ? option.only === machineId : option.families.includes(familyOf(machineId)) || familyOf(machineId) === "autre";
}

export const STEPS = [
  { name: "Réservation en ligne", value: "7j/7", text: "Vous choisissez la machine, le jour et le point de retrait." },
  { name: "Retrait la veille", value: HOURS.pickup, text: "Au point de retrait choisi, sans supplément." },
  { name: "Jour de location", value: HOURS.day, text: "La machine est à vous toute la journée." },
  { name: "Retour", value: `avant ${HOURS.back}`, text: "Au même endroit, le jour de la location." },
];

// Prestations à domicile : présentées dans « Contactez-nous » sur l'accueil, demandées uniquement par téléphone.
export const PRESTATIONS = ["Canapés", "Fauteuils et chaises", "Matelas", "Tapis", "Sièges auto"];

export const FAQ = [
  ["Quand est-ce que je retire la machine ?", `La veille du jour loué, entre ${HOURS.pickup.replace(" à ", " et ")}. La soirée ne vous est pas facturée.`],
  ["Quand est-ce que je la rends ?", `Le jour de la location, avant ${HOURS.back}, au point où vous l’avez retirée.`],
  ["Puis-je louer pour aujourd’hui ?", `Pas en ligne, puisque le retrait se fait la veille. Appelez le ${PHONE} : si une machine est libre, nous vous le dirons.`],
  ["Où se fait le retrait ?", `À la ${PICKUP_POINTS[0].name}, route de Destrellan, ou à la ${PICKUP_POINTS[1].name}, à Baie-Mahault. Vous choisissez en réservant.`],
  ["Quelle shampouineuse choisir ?", "La Kärcher SE pour l’entretien régulier. La Puzzi 8/1, professionnelle, pour les taches tenaces et les grandes surfaces."],
  ["Êtes-vous ouverts le week-end et les jours fériés ?", "Oui, tous les jours, week-ends et jours fériés compris."],
  ["Pouvez-vous me livrer ?", `C’est possible. Appelez le ${PHONE} ou écrivez-nous sur WhatsApp avant de réserver.`],
];
