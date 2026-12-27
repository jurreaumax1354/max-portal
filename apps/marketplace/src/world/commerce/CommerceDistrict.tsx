import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { ChessListing, chessProduct, matchesChess } from "../../chess/ChessProduct";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useApi } from "../../../../pages/src/hooks/useApi";
import { price, type Item } from "../../api";
import type { DistrictProps } from "../districts";
import SceneBoundary from "../SceneBoundary";
import { browseQuery, catalogItem, catalogPage, catalogSearch, collections, readBrowse, type CommercePath } from "./catalog";
import { presentationFor } from "./presentation";
import "./commerce.css";

const ShowroomScene = lazy(() => import("./ShowroomScene"));

function ProductImage({ item }: { item: Item }) {
  const image = item.mediaId ? {src:"/api/marketplace/media/"+item.mediaId,alt:item.title} : presentationFor(item.id)?.image;
  const [failed, setFailed] = useState(false);
  return image && !failed
    ? <img className="commerce-preview" src={image.src} alt={image.alt} onError={() => setFailed(true)} />
    : <p className="commerce-no-media">{failed ? "Product image unavailable." : "No product preview image provided."}</p>;
}

function Inspection({ slug, returnTo, previewOnly, close, previous, next }: {
  slug: string; returnTo: string; previewOnly: boolean; close(): void;
  previous?: () => void; next?: () => void;
}) {
  const load = useCallback((signal: AbortSignal) => catalogItem(slug, signal), [slug]);
  const detail = useApi(load);
  const heading = useRef<HTMLHeadingElement>(null);
  const [showModel, setShowModel] = useState(false);
  useEffect(() => { heading.current?.focus(); }, []);
  const item = detail.error ? undefined : detail.data;
  const model = item && presentationFor(item.id)?.model;
  return <section className="commerce-inspection" aria-labelledby="inspection-title" onKeyDown={e => {
    if (e.key === "Escape") { e.stopPropagation(); close(); }
  }}>
    <h2 id="inspection-title" tabIndex={-1} ref={heading}>Product inspection</h2>
    <div className="commerce-actions">
      <button type="button" onClick={close}>Back to products</button>
      {previous && <button type="button" onClick={previous}>Previous product</button>}
      {next && <button type="button" onClick={next}>Next product</button>}
    </div>
    {detail.loading && <p role="status">Loading product details…</p>}
    {detail.error && <p role="alert">Product details are unavailable. <button type="button" onClick={detail.reload}>Retry product details</button></p>}
    {item && <>
      <h3>{item.title}</h3>
      <p>By {item.creatorName} · {price(item)}</p>
      {!item.revision && !item.previewOnly && !previewOnly && <Link to={`/creators/${item.creatorSlug}`}
        state={{ inspectionOrigin: { creator: item.creatorSlug, product: item.slug, returnTo } }}>
        Explore releases by {item.creatorName}
      </Link>}
      <p>{item.summary}</p>
      <ProductImage key={item.id} item={item} />
      {model && <>
        <button type="button" aria-pressed={showModel} onClick={() => setShowModel(value => !value)}>
          {showModel ? "Hide 3D product preview" : "Show 3D product preview"}
        </button>
        {showModel && <SceneBoundary message="The 3D preview could not load. Product information is still available.">
          <Suspense fallback={<p role="status">Loading 3D preview…</p>}><ShowroomScene model={model} /></Suspense>
        </SceneBoundary>}
      </>}
      {item.previewOnly || previewOnly ? <p>Sample preview only; purchasing is unavailable.</p> :
        <Link className="button" to={`/product/${encodeURIComponent(item.slug)}`} state={{ worldReturn: returnTo }}>
          Continue to Marketplace product
        </Link>}
    </>}
  </section>;
}

export function CatalogDistrict({ show3D, enable3D, showroom = false }: DistrictProps & { showroom?: boolean }) {
  const [params, setParams] = useSearchParams();
  const { collection, cursor, slug, q } = readBrowse(params);
  const load = useCallback((signal: AbortSignal) => catalogPage(collection, cursor, q, signal), [collection, cursor, q]);
  const page = useApi(load);
  const path: CommercePath = showroom ? "/world/showroom" : "/world/commerce";
  const items = page.error ? [] : page.data?.items.filter(item => item.slug !== chessProduct.slug) ?? [];
  const showChess = matchesChess(collection, q, cursor);
  const index = items.findIndex(item => item.slug === slug);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<string | null>(null);
  useEffect(() => {
    if (slug) {
      returnFocus.current = slug;
    } else if (returnFocus.current) {
      (document.getElementById(`showroom-product-${returnFocus.current}`) ?? listHeading.current)?.focus();
      returnFocus.current = null;
    }
  }, [slug]);

  function change(nextCollection: typeof collection, nextCursor = 0, nextSlug?: string, query = q) {
    setParams(browseQuery(nextCollection, nextCursor, nextSlug, query));
  }
  function inspect(nextSlug: string) { change(collection, cursor, nextSlug); }
  function close() {
    returnFocus.current = slug;
    change(collection, cursor);
  }

  if (slug === chessProduct.slug) return <Navigate replace to={chessProduct.detail} />;

  const catalogParams = new URLSearchParams();
  if (q) catalogParams.set("q", q);
  if (cursor) catalogParams.set("cursor", String(cursor));
  const conventionalPath = collection === "products" ? "/" : `/${collection}`;

  return <section className="commerce-district" aria-label={showroom ? "Product showroom" : "Commerce discovery"}>
    <p>{showroom ? "Explore display areas and inspect available product information." : "Explore collections, inspect products, and continue to the Marketplace when ready."}</p>
    {showroom && <p>The current catalog does not expose physical inventory or fashion variants.</p>}
    <div className="commerce-actions">
      <Link to={showroom ? "/world/commerce" : "/world/showroom"}>{showroom ? "Visit MAX-COMMERCE" : "Visit Product Showroom"}</Link>
      <Link to={conventionalPath + (catalogParams.size ? `?${catalogParams}` : "") + "#catalog"}>Switch to classic catalog</Link>
      <Link to="/art/gallery">Explore MAX-ART gallery</Link>
      {!show3D && !slug && <button type="button" onClick={enable3D}>Explore 3D displays</button>}
    </div>
    {!slug && show3D && items.length > 0 && <SceneBoundary message="3D displays could not load. Browse the product list below.">
      <Suspense fallback={<p role="status">Loading displays…</p>}>
        <ShowroomScene displays={items.slice(0, 6)} onInspect={inspect} />
      </Suspense>
    </SceneBoundary>}
    <nav className="commerce-controls" aria-label="Product collections">
      {collections.map(([key, label]) => <button key={key} type="button" aria-pressed={collection === key}
        onClick={() => change(key)}>{label}</button>)}
    </nav>
    {!slug && <form className="commerce-controls" role="search" onSubmit={event => {
      event.preventDefault();
      const value = new FormData(event.currentTarget).get("q");
      change(collection, 0, undefined, catalogSearch(typeof value === "string" ? value : null));
    }}>
      <label htmlFor="commerce-search">Search products</label>
      <input key={q} id="commerce-search" name="q" type="search" maxLength={100} defaultValue={q} />
      <button type="submit">Search</button>
      {q && <button type="button" onClick={() => change(collection, 0, undefined, "")}>Clear search</button>}
    </form>}
    {slug ? <Inspection key={slug} slug={slug} returnTo={path + browseQuery(collection, cursor, slug, q)}
      previewOnly={items[index]?.previewOnly === true} close={close}
      previous={index > 0 ? () => inspect(items[index - 1]!.slug) : undefined}
      next={index >= 0 && index + 1 < items.length ? () => inspect(items[index + 1]!.slug) : undefined} /> : <>
      {showChess && <ChessListing />}
      <h2 tabIndex={-1} ref={listHeading}>{showChess ? "Other products" : "Products"}</h2>
      {page.data && !page.error && !page.loading && <p role="status">
        {items.length} {items.length === 1 ? "product" : "products"} on this page{q && <> matching “{q}”</>}.
      </p>}
      {page.loading && <p role="status">Loading products…</p>}
      {page.error && <p role="alert">The Marketplace catalog is unavailable. <button type="button" onClick={page.reload}>Retry catalog</button></p>}
      {page.data && !page.error && !items.length && <p>No products to display on this page.</p>}
      <ul className="commerce-products">
        {items.map(item => <li key={item.slug}>
          <button type="button" id={`showroom-product-${item.slug}`} onClick={() => inspect(item.slug)}>Inspect {item.title}</button>
          <p>{item.creatorName} · {price(item)}</p>
          {item.previewOnly && <small>Sample preview</small>}
        </li>)}
      </ul>
      <div className="commerce-actions">
        {cursor > 0 && <button type="button" onClick={() => change(collection)}>First page</button>}
        {!page.error && page.data?.nextCursor != null && <button type="button" onClick={() => change(collection, page.data!.nextCursor!)}>More products</button>}
      </div>
    </>}
  </section>;
}

export default function CommerceDistrict(props: DistrictProps) { return <CatalogDistrict {...props} />; }
