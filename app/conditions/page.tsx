import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/app/LegalPage";
import { HOURS } from "@/lib/data";
import { LEGAL, LEGAL_UPDATED } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Conditions de réservation",
  description: "Location à la journée, paiement, annulation et remboursement chez Click Location 971.",
  alternates: { canonical: "/conditions" },
};

export default function Page() {
  return (
    <LegalPage title="Conditions de réservation" updated={LEGAL_UPDATED["/conditions"]}>
      <h2>1. Objet</h2>
      <p>
        Ces conditions s’appliquent à la location de matériel à la journée auprès de {LEGAL.brand}, que la réservation soit
        faite sur ce site ou enregistrée par nous pour vous (par téléphone ou sur place). Réserver suppose de les avoir lues
        et acceptées.
      </p>

      <h2>2. Réservation</h2>
      <ul>
        <li>Pour réserver en ligne, il faut un compte, avec votre nom, votre adresse e-mail et votre téléphone.</li>
        <li>Une réservation porte sur un jour et un point de retrait. Elle peut réunir plusieurs machines et accessoires, en un ou plusieurs exemplaires, dans la limite du stock. Certains accessoires se louent seuls, les autres avec une machine.</li>
        <li>Le retrait se faisant la veille, on ne réserve pas en ligne pour le jour même, ni pour le lendemain une fois l’heure de fin des retraits passée (19h30). On peut réserver jusqu’à 180 jours à l’avance.</li>
        <li>Une seule réservation à la fois : vous en faites une nouvelle quand la précédente est terminée (matériel rendu) et réglée, ou annulée.</li>
        <li>Les prix sont ceux affichés au moment de la réservation, en euros. Les accessoires choisis sont comptés dans le total.</li>
        <li>Avec un paiement sur place, le matériel est retenu pour vous dès l’enregistrement de la réservation. Avec un paiement par carte, il est retenu 35 minutes, le temps de payer, puis gardé une fois le paiement reçu.</li>
      </ul>

      <h2>3. Retrait, utilisation et retour</h2>
      <ul>
        <li>Le matériel se retire la veille du jour loué, de {HOURS.pickup}, au point de retrait choisi à la réservation. La soirée de la veille n’est pas facturée.</li>
        <li>Il se rend au même endroit le jour loué, avant {HOURS.back}.</li>
        <li>La livraison est possible sur demande, assurée par {LEGAL.brand} : appelez le {LEGAL.phone} avant de réserver.</li>
        <li>Vous l’utilisez selon sa notice et vous le rendez complet à l’heure convenue. Un matériel non rendu reste indisponible pour les autres clients.</li>
      </ul>

      <h2>4. Paiement</h2>
      <p>
        Vous payez par carte en ligne (via Stripe) ou sur place, le jour de la récupération. Une réservation à régler sur
        place est confirmée par nos soins ; une réservation payée par carte est confirmée au paiement, et sa facture est
        disponible dans <Link href="/compte">votre compte</Link>.
      </p>

      <h2>5. Codes promo et fidélité</h2>
      <ul>
        <li>Une réservation accepte un seul code promo ou bon de réduction. Chacun a ses conditions (dates, montant minimum, nombre d’utilisations), contrôlées à la réservation. La remise laisse toujours au moins 0,50 € à régler.</li>
        <li>Quand le programme de fidélité est actif, les sommes réglées rapportent des points, à échanger contre des bons personnels à usage unique. Le barème et les récompenses en vigueur sont affichés dans votre compte.</li>
        <li>Les points et les bons ne sont pas échangeables contre de l’argent. Un remboursement retire les points que la réservation avait rapportés, et le code utilisé sur cette réservation n’est pas rendu.</li>
      </ul>

      <h2>6. Annulation et remboursement</h2>
      <ul>
        <li>Vous annulez en ligne, depuis <Link href="/compte">votre compte</Link>, tant que rien n’a été payé.</li>
        <li>Une fois payée, une réservation s’annule en nous appelant au {LEGAL.phone}. Si l’annulation est acceptée, le remboursement est fait par le même moyen que le paiement : sur la carte, ou sur place. Le délai pour le voir sur votre relevé dépend de votre banque.</li>
        <li>Si nous devons annuler (panne, fermeture, indisponibilité), vous êtes remboursé intégralement ou vous choisissez une autre date.</li>
      </ul>

      <h2>7. Droit de rétractation</h2>
      <p>
        Le Code de la consommation prévoit un droit de rétractation pour les achats à distance, avec des exceptions,
        notamment pour une prestation fixée à une date précise ou déjà exécutée à votre demande. Pour savoir ce qui
        s’applique à votre réservation, contactez-nous avant la date prévue : nous cherchons toujours une solution.
      </p>

      <h2>8. Réclamations{LEGAL.mediator && " et médiation"}</h2>
      <p>
        Pour toute réclamation, écrivez-nous ou appelez-nous : {LEGAL.phone}
        {LEGAL.email ? `, ${LEGAL.email}` : ""}.
        {LEGAL.mediator && ` Si le désaccord persiste, vous pouvez saisir gratuitement un médiateur de la consommation : ${LEGAL.mediator}.`}
      </p>

      <h2>9. Données personnelles</h2>
      <p>
        L’usage de vos données est expliqué dans la <Link href="/confidentialite">politique de confidentialité</Link>.
      </p>

      <h2>10. Droit applicable</h2>
      <p>Ces conditions sont soumises au droit français.</p>
    </LegalPage>
  );
}
