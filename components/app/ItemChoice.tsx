/* eslint-disable @next/next/no-img-element */
import ProductInfo from "@/components/app/ProductInfo";
import { MAX_QTY, type Kind } from "@/lib/cart";
import { euros } from "@/lib/format";

type Props = {
  kind: Kind;
  item: { name: string; price_cents: number; stock: number; image: string | null };
  /** Exemplaires commandés ; absent quand l'article n'est pas coché. */
  qty?: number;
  disabled?: boolean;
  /** Ce que la carte dit du jour choisi (voir itemNote). */
  note: { ok: boolean; text: string } | null;
  description?: string | null;
  onToggle: () => void;
  onQty: (qty: number) => void;
};

/** La carte d'une machine ou d'une option à cocher, avec sa quantité et ses détails. */
export default function ItemChoice({ kind, item, qty, disabled, note, description, onToggle, onQty }: Props) {
  const machine = kind === "machines";
  const size = machine ? 64 : 48;
  const max = Math.min(item.stock, MAX_QTY);
  return (
    <div className="choice-wrap">
      <label className={`choice choice--${machine ? "machine" : "option"}`}>
        <input type="checkbox" checked={Boolean(qty)} disabled={disabled} onChange={onToggle} />
        {item.image ? <img src={item.image} alt="" width={size} height={size} /> : null}
        <span>
          <b>{item.name}</b>
          {note && <small className={note.ok ? "choice__on" : "choice__off"}>{note.text}</small>}
        </span>
        <strong>{machine ? "" : "+ "}{euros(item.price_cents)}</strong>
      </label>
      {qty && max > 1 ? (
        <div className="choice__qty" role="group" aria-label={`Quantité : ${item.name}`}>
          <button type="button" onClick={() => onQty(qty - 1)} disabled={qty <= 1} aria-label={`Un de moins : ${item.name}`}>−</button>
          <output aria-live="polite">{qty}</output>
          <button type="button" onClick={() => onQty(qty + 1)} disabled={qty >= max} aria-label={`Un de plus : ${item.name}`}>+</button>
        </div>
      ) : null}
      {description && (
        <ProductInfo name={item.name} price_cents={item.price_cents} image={item.image}>
          <p>{description}</p>
        </ProductInfo>
      )}
    </div>
  );
}
