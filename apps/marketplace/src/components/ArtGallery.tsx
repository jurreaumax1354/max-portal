import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { presentationFor } from "../world/commerce/presentation";
import { isSlug } from "../world/commerce/catalog";
import { price, request, type Item } from "../api";

/** Loads the public art and asset catalog from the marketplace Worker. */
export function ArtGallery() {
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  const [page, setPage] = useState({ cursor: 0, retries: 0 });
  const [next, setNext] = useState<number | null>(null);
  const [collection, setCollection] = useState("");
  const group = (item: Item) =>
    presentationFor(item.id)?.collection ||
    (item.type === "art" ? "Artwork" : "Creative assets");
  const visible = items.filter(
    (item) => !collection || group(item) === collection,
  );
  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    request<{ items: Item[]; nextCursor?: number }>(
      `/api/art?limit=24&cursor=${page.cursor}`,
      { signal: controller.signal },
    )
      .then(({ items: artItems, nextCursor }) => {
        if (controller.signal.aborted) return;
        const releases = artItems.filter(
          (item) =>
            !item.previewOnly &&
            isSlug(item.slug) &&
            ["art", "asset"].includes(item.type) &&
            /^[A-Z]{3}$/.test(item.currency) &&
            Number.isSafeInteger(item.priceMinor),
        );
        setItems((previous) => [
          ...new Map(
            [...previous, ...releases].map((item) => [item.id, item]),
          ).values(),
        ]);
        setNext(
          typeof nextCursor === "number" &&
            Number.isSafeInteger(nextCursor) &&
            nextCursor > page.cursor
            ? nextCursor
            : null,
        );
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        setStatus("error");
      });
    return () => controller.abort();
  }, [page]);

  return (
    <section aria-labelledby="art-gallery-title">
      <div className="section-heading">
        <div className="eyebrow">MAX-ART · CREATOR SHOWCASE</div>
        <h2 id="art-gallery-title">Art &amp; assets</h2>
      </div>
      <p>JURREAUISM · Founder: MAX LASSITER</p>
      {items.length > 0 && (
        <label>
          Collection
          <select
            value={collection}
            onChange={(e) => setCollection(e.target.value)}
          >
            <option value="">All works</option>
            {[...new Set(items.map(group))].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      )}
      {status === "loading" && (
        <p className="notice" role="status">
          Loading the art catalog…
        </p>
      )}
      {status === "error" && (
        <p className="notice error" role="alert">
          The art catalog is temporarily unavailable.{" "}
          <button
            onClick={() => setPage({ ...page, retries: page.retries + 1 })}
          >
            Retry
          </button>
        </p>
      )}
      {items.length ? (
        <div className="products-grid">
          {visible.map((item) => {
            const media = presentationFor(item.id);
            return (
              <Link
                className={`product-card ${item.type}`}
                key={item.id}
                to={`/product/${item.slug}`}
              >
                {item.mediaId ? <img style={{width:"100%"}} src={"/api/marketplace/media/"+item.mediaId} alt={item.title}/> : media?.image ? (
                  <img
                    style={{ width: "100%" }}
                    src={media.image.src}
                    alt={media.image.alt}
                  />
                ) : (
                  <div className="product-art" aria-hidden="true">
                    <span>{item.title.slice(0, 1)}</span>
                    <small>{item.type}</small>
                  </div>
                )}
                <div className="product-copy">
                  <span className="creator">{item.creatorName}</span>
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                  {media?.provenance && <p>{media.provenance}</p>}
                  <strong>{price(item)}</strong>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        status === "ready" && (
          <div className="empty">
            <h3>No art releases yet</h3>
            <p>Published art and assets will appear here.</p>
          </div>
        )
      )}
      {status === "ready" && next !== null && (
        <button onClick={() => setPage({ cursor: next, retries: 0 })}>
          Load more works
        </button>
      )}
    </section>
  );
}
