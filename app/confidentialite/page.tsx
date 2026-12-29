import type { Metadata } from "next";
import LegalPage from "@/components/app/LegalPage";
import { LEGAL, LEGAL_UPDATED } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Confidentialité",
  description: "Les données que Click Location 971 collecte pour vos réservations, pourquoi, combien de temps, et comment exercer vos droits.",
  alternates: { canonical: "/confidentialite" },
};

export default function Page() {
  const contact = LEGAL.email ? `à ${LEGAL.email}` : `par téléphone au ${LEGAL.phone}`;
  return (
    <LegalPage title="Politique de confidentialité" updated={LEGAL_UPDATED["/confidentialite"]}>
      <p>
        {LEGAL.brand} est responsable des données collectées sur ce site et pour vos locations. Nous n’en demandons que le
        nécessaire pour les gérer.
      </p>

      <h2>Ce que nous collectons</h2>
      <ul>
        <li><b>Votre compte</b> : nom, adresse e-mail, téléphone, adresse postale si vous l’indiquez (avec sa position géographique), et mot de passe (conservé chiffré par notre prestataire, jamais lisible). Le nom, l’e-mail et le téléphone sont nécessaires pour réserver en ligne, l’adresse est facultative. Si vous vous connectez avec Google, nous recevons votre nom, votre e-mail et le lien vers votre photo de profil.</li>
        <li><b>Vos réservations</b> : matériel, jour, point de retrait, téléphone, précisions que vous ajoutez, montant, code promo, moyen et état du paiement. Si vous demandez une livraison, l’adresse où livrer.</li>
        <li><b>Sans compte</b> : si nous réservons pour vous (par téléphone ou sur place), nous créons une fiche avec votre nom, votre téléphone et, si vous la donnez, votre adresse e-mail.</li>
        <li><b>Fidélité et alertes</b> : vos points, leur historique et vos bons ; la machine ou le jour pour lesquels vous demandez à être prévenu.</li>
        <li><b>Les notifications</b> : si vous les activez, l’identifiant technique de votre appareil.</li>
        <li><b>Données techniques</b> : votre adresse IP et les journaux du serveur, pour faire fonctionner le site et le protéger.</li>
      </ul>

      <h2>Pourquoi, et sur quelle base</h2>
      <ul>
        <li>Enregistrer votre réservation, la faire payer, la rembourser et vous écrire à son sujet (confirmation, annulation, paiement reçu ou non terminé, rappel du retrait), gérer vos codes promo et vos points : c’est l’exécution du contrat.</li>
        <li>Vous prévenir quand une machine se libère et vous envoyer des notifications : c’est votre consentement, retiré quand vous le souhaitez.</li>
        <li>Limiter les tentatives répétées de connexion ou de réservation et corriger les pannes : c’est notre intérêt légitime à protéger le site.</li>
        <li>Respecter nos obligations comptables : les justificatifs de paiement sont conservés dix ans.</li>
      </ul>

      <h2>Qui y a accès</h2>
      <p>
        Les personnes qui gèrent les locations chez {LEGAL.brand}, et nos prestataires, uniquement pour faire fonctionner le
        service. Nous ne vendons pas vos données.
      </p>
      <ul>
        <li>Supabase : base de données et connexion.</li>
        <li>Vercel : hébergement du site.</li>
        <li>Upstash : limitation des tentatives répétées. Il reçoit l’adresse IP, l’adresse e-mail saisie ou l’identifiant du compte.</li>
        <li>Brevo : envoi des e-mails. Il peut enregistrer leur remise, leur ouverture et les clics sur leurs liens.</li>
        <li>Stripe : paiement par carte et factures. Vos numéros de carte ne passent jamais par nos serveurs.</li>
        <li>Géoplateforme (IGN, service public) : propose les adresses pendant la saisie. Elle reçoit le texte tapé dans le champ « Adresse ».</li>
        <li>Google : seulement si vous choisissez de vous connecter avec Google.</li>
        <li>Le service de notification de votre appareil (Apple, Google, Mozilla ou Microsoft) : seulement si vous activez les notifications.</li>
      </ul>
      <p>Certains de ces prestataires sont situés hors de l’Union européenne.</p>

      <h2>Combien de temps</h2>
      <ul>
        <li>Votre compte et vos réservations : tant que votre compte existe.</li>
        <li>Quand vous le supprimez, votre profil, vos points, vos bons, vos alertes, vos appareils et vos réservations non réglées sont effacés. Les réservations payées ou remboursées sont gardées dix ans comme justificatifs, détachées de votre nom et de votre e-mail.</li>
        <li>Les compteurs de tentatives répétées : quelques heures au plus.</li>
      </ul>

      <h2>Cookies et stockage sur votre appareil</h2>
      <p>
        Le site n’utilise que les cookies nécessaires à la connexion. Votre navigateur retient aussi que vous avez fermé
        l’invitation à installer l’application, et garde une page de secours pour les coupures de réseau. Nous n’avons ni
        publicité ni mesure d’audience sur le site, donc aucun bandeau à valider. La page de paiement, chez Stripe, suit sa
        propre politique.
      </p>

      <h2>Vos droits</h2>
      <p>
        Vous pouvez accéder à vos données, les corriger, demander leur suppression ou la limitation de leur usage, vous
        opposer à cet usage, les récupérer et retirer un consentement. Vous pouvez supprimer votre compte vous-même depuis la
        page « Mon compte », dès qu’aucune réservation n’est en cours. Pour tout le reste, ou si vous n’avez pas de compte,
        écrivez-nous {contact}. Vous pouvez aussi saisir la CNIL (cnil.fr) si vous estimez que vos droits ne
        sont pas respectés.
      </p>
    </LegalPage>
  );
}
