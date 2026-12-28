-- Chez Click Location 971, les prestations à domicile se demandent uniquement par téléphone : ni demande ni devis en ligne.
-- Plus aucune demande ne peut être créée, ni par un client (le navigateur appelle aussi la base directement avec
-- la clé publique), ni par l'administrateur.
-- Les tables et les fonctions restent, avec la même structure que SY Wash : pour rouvrir le service, il suffit
-- de rendre ces deux droits et la politique de dépôt des photos.
revoke execute on function public.create_service(date, text[], text, text, text, text, text[], text) from authenticated;
revoke execute on function public.admin_create_service(uuid, date, text[], text, text, text, text[], text) from authenticated;

-- Les photos ne servaient qu'aux demandes de devis : plus aucun dépôt.
drop policy "prestations : dépôt dans son dossier" on storage.objects;
