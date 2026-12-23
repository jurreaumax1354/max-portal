import { useCallback, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../../../pages/src/hooks/useApi";
import { useTabDraft } from "../../../pages/src/hooks/useTabDraft";
import { request, price, type Item } from "../api";
import { isSlug } from "../world/commerce/catalog";

// Store only public references. Prices, review tokens and payment state never come from storage.
type Line = Pick<Item, "slug" | "id">;
const limit = 12;
function valid(value: unknown): value is Line[] {
  return Array.isArray(value) && value.length <= limit &&
    value.every(line => line && isSlug(line.slug) && typeof line.id === "string" && line.id.length > 0) &&
    new Set(value.map(line => line.id)).size === value.length;
}

function CartLine({ line, remove, purchase }: {
  line: Line; remove: () => void; purchase: (id: string) => ReactNode;
}) {
  const load = useCallback((signal: AbortSignal) =>
    request<Item>("/api/products/" + line.slug, { signal }), [line.slug]);
  const { data, loading, error, reload } = useApi(load);
  return <article className="panel">
    {loading ? <p role="status">Checking availability…</p> :
      error || !data ? <p>Could not load {line.slug}. <button onClick={reload}>Retry</button></p> :
      data.id !== line.id || data.slug !== line.slug || data.revision != null || data.previewOnly ?
        <p>{line.slug} is no longer available for checkout.</p> : <>
          <h2><Link to={"/product/" + line.slug}>{data.title}</Link></h2>
          <p>{data.creatorName} · Catalogue price: {price(data)}</p>
          {purchase(line.id)}
        </>}
    <button onClick={remove} aria-label={"Remove " + line.slug}>Remove</button>
  </article>;
}

export function Cart({ customer, product, purchase }: {
  customer: string; product?: Item; purchase: (id: string, accepted: () => void) => ReactNode;
}) {
  const [lines, save, failed] = useTabDraft<Line[]>("customer:" + customer, "cart", [], valid);
  const [confirmed, setConfirmed] = useState(false);
  const remove = (id: string) => save(previous => previous.filter(line => line.id !== id));
  const notice = failed && <p role="alert">Cart storage unavailable. Changes may be lost when you leave.</p>;
  if (product) {
    const { id, slug } = product;
    const added = lines.some(line => line.id === id);
    return <>
      {purchase(id, () => remove(id))}
      {notice}
      {isSlug(slug) && <p>{added ? "In cart" : lines.length >= limit ? "Cart full" :
        <button onClick={() => save(previous => [...previous, { id, slug }])}>Add to cart</button>}
        {" · "}<Link to="/cart">View cart ({lines.length})</Link></p>}
    </>;
  }
  return <>
    {notice}
    {confirmed && <p role="status">Order confirmed. Open your library to access the release.</p>}
    {lines.length ? <p>Saved in this tab. Review current terms and check out one release at a time.</p> :
      <p>Your cart is empty. <Link to="/">Browse releases</Link></p>}
    {lines.map(line => <CartLine key={line.id} line={line} remove={() => remove(line.id)}
      purchase={id => purchase(id, () => { setConfirmed(true); remove(id); })} />)}
    <p><Link to="/account">View orders</Link> · <Link to="/library">Open library</Link></p>
  </>;
}
