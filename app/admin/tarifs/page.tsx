import type { Metadata } from "next";
import Shell from "@/components/app/Shell";
import AdminNav from "@/components/app/AdminNav";
import ChangePhoto from "@/components/app/ChangePhoto";
import NewProduct from "@/components/app/NewProduct";
import Submit from "@/components/app/Submit";
import { SheetButton } from "@/components/app/Sheet";
import { deleteProduct, updateMachine, updateOption } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import type { Machine, Option } from "@/lib/types";
import { DESCRIPTION_MAX, machineDescription, optionDescription } from "@/lib/products";
import Alert from "@/components/app/Alert";

/* eslint-disable @next/next/no-img-element */
export const metadata: Metadata = { title: "Tarifs et stock", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; erreur?: string }> }) {
  const { ok, erreur } = await searchParams;
  const { supabase } = await requireAdmin();
  const [machines, options] = await Promise.all([
    supabase.from("machines").select("*").order("position").returns<Machine[]>(),
    supabase.from("options").select("*").order("position").returns<Option[]>(),
  ]);

  const row = (kind: "machine" | "option", item: Machine | Option, action: (form: FormData) => Promise<void>, stock?: number) => {
    const text = kind === "machine" ? machineDescription(item) : optionDescription(item);
    return (
    <SheetButton
      key={item.id}
      title={item.name}
      className={`rate rate--card${item.active ? "" : " rate--off"}`}
      closeOnNavigate
      label={
        <>
          {item.image ? <img className="rate__img" src={item.image} alt="" /> : <span className="rate__img rate__img--empty" aria-hidden="true" />}
          <span className="rate__name">{item.name}</span>
          {!item.active && <span className="sr-only">(non proposé à la réservation)</span>}
        </>
      }
    >
    <form action={action} className="sheet__form">
      <input type="hidden" name="id" value={item.id} />
      <ChangePhoto kind={kind} id={item.id} image={item.image} />
      <label className="afield">
        <span>Description</span>
        <textarea name="description" rows={3} maxLength={DESCRIPTION_MAX} defaultValue={text} />
        <input type="hidden" name="description_initiale" value={text} />
      </label>
      <label className="afield">
        <span>Prix (€)</span>
        <input name="price" type="number" min="0" step="0.01" required defaultValue={item.price_cents / 100} />
      </label>
      {stock !== undefined && (
        <label className="afield">
          <span>Exemplaires</span>
          <input name="stock" type="number" min="0" step="1" required defaultValue={stock} />
        </label>
      )}
      <label className="check"><input type="checkbox" name="active" defaultChecked={item.active} /> Proposé à la réservation</label>
      {"standalone" in item && (
        <label className="check">
          <input type="checkbox" name="standalone" defaultChecked={item.standalone} /> Louable sans machine
          <input type="hidden" name="standalone_initiale" value={String(item.standalone)} />
        </label>
      )}
      <Submit className="btn btn--primary btn--sm">Enregistrer</Submit>
      <Submit
        className="btn btn--secondary btn--sm btn--danger"
        formAction={deleteProduct}
        formNoValidate
        danger
        confirm={`Supprimer « ${item.name} » ? Cette action est définitive.`}
      >
        Supprimer
      </Submit>
      <input type="hidden" name="kind" value={kind} />
    </form>
    </SheetButton>
    );
  };

  return (
    <Shell wide lagon>
      <h1>Tarifs et stock</h1>
      <AdminNav />
      {ok && <Alert tone="success">{ok === "supprime" ? "Produit supprimé." : "Enregistré."}</Alert>}
      {erreur && (
        <Alert tone="error">
          {erreur === "description" ? "Prix et stock enregistrés, mais pas la description." : erreur === "lie" ? "Cette machine a déjà été réservée : elle ne peut pas être supprimée. Décochez « Proposé à la réservation » pour la retirer." : "Modification refusée."}
        </Alert>
      )}
      <Alert>Un produit ajouté ici n’apparaît que sur la page de réservation. Pour le matériel déjà présenté sur la page d’accueil, vos changements s’y affichent aussi.</Alert>
      <h2>Ajouter un produit</h2>
      <NewProduct />
      <h2>Machines</h2>
      <div className="list list--grid">{machines.data?.map((m) => row("machine", m, updateMachine, m.stock))}</div>
      <h2>Options</h2>
      <div className="list list--grid">{options.data?.map((o) => row("option", o, updateOption, o.stock))}</div>
    </Shell>
  );
}
