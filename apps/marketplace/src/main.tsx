import { Cart } from "./components/Cart";
import SportsReports from "./components/SportsReports";
import { browseQuery, catalogSearch, collections, commerceReturn, isSlug, readBrowse } from "./world/commerce/catalog";
import { lazy, Suspense, StrictMode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useMatch,
  useLocation,
  useParams,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useApi } from "../../pages/src/hooks/useApi";
import { ApiError, request, post, price, type Item } from "./api";
import { SandboxBuyer,sandboxHandoff } from "./components/SandboxBuyer";
import { orderId, parseReview, parseOrder, parseCheckout, type Review } from "./reviewed-offer";
import { UnifiedHUD } from "./components/UnifiedHUD";
import { SellerSubmissions } from "./components/SellerSubmissions";
import { ArtStudio } from "./components/ArtStudio";
import { ListingInterest, InterestHistory } from "./components/ListingInterest";
import { ArtGallery } from "./components/ArtGallery";

import "./style.css";
import "./components/marketplace-world.css";
import { isString, useTabDraft } from "../../pages/src/hooks/useTabDraft";

const MaxChess = lazy(() => import("./chess/MaxChess"));
const MarketplaceWorld = lazy(() => import("./components/MarketplaceWorld").then(module => ({ default: module.MarketplaceWorld })));
const WorldExperience = lazy(() => import("./world/WorldExperience"));

const categories = [
  ["games", "Games", "Play something extraordinary", "◈"],
  ["apps", "Apps", "Make more possible", "⌘"],
  ["art", "Art", "Create without limits", "✳"],
  ["media", "Media", "Find a new perspective", "◉"],
  ["sports", "Sports", "Follow the action", "⚽"],
  ["institute", "Institute", "Keep your curiosity moving", "↗"],
];

type CatalogOrigin = { category: string; query: string; cursor: number; slug: string };

function productCatalogOrigin(value: unknown, slug: string | undefined): CatalogOrigin | null {
  if (typeof value !== "object" || value === null || !isSlug(slug)) return null;
  const { category, query, cursor, slug: sourceSlug } = value as Partial<CatalogOrigin>;
  if (sourceSlug !== slug || typeof category !== "string" ||
    (category !== "products" && !categories.some(([key]) => key === category)) ||
    typeof query !== "string" || typeof cursor !== "number" ||
    !Number.isInteger(cursor) || cursor < 0 || cursor > 1_000_000) return null;
  return { category, query: catalogSearch(query), cursor, slug };
}

function catalogReturnPath({ category, query, cursor }: CatalogBrowse) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (cursor) params.set("cursor", String(cursor));
  return `${category === "products" ? "/" : `/${category}`}${params.size ? `?${params}` : ""}#catalog`;
}

type CatalogBrowse = Omit<CatalogOrigin, "slug"> & { slug?: string };
type SignInReturn = { to: string; focus?: string };

function signInReturn(value: unknown): SignInReturn | null {
  if (!value || typeof value !== "object") return null;
  const { to, focus } = value as Partial<SignInReturn>;
  if (typeof to !== "string" || to.length > 1300) return null;
  if (/^\/product\/[A-Za-z0-9_-]+$/.test(to)) return { to };
  const match = /^\/([a-z]*)(\?[^#]*)?#catalog$/.exec(to);
  if (!match || (match[1] && !categories.some(([key]) => key === match[1]))) return null;
  const { q: query, cursor } = readBrowse(new URLSearchParams(match[2]));
  return { to: catalogReturnPath({ category: match[1] || "products", query, cursor }),
    focus: isSlug(focus) ? focus : undefined };
}

const signInStorage = "marketplace-signin-return";
function readSignInAttempt(authState: string) {
  try {
    const raw = sessionStorage.getItem(signInStorage);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (saved?.state !== authState) return null;
    sessionStorage.removeItem(signInStorage);
    return { destination: signInReturn(saved.destination),
      fresh: Number.isFinite(saved.expiresAt) && saved.expiresAt > Date.now() };
  } catch { return null; }
}

function Status({ loading, error }: { loading?: boolean; error?: string }) {
  return error ? (
    <p className="notice error" role="alert">
      {error}
    </p>
  ) : loading ? (
    <p className="notice" role="status">
      Loading…
    </p>
  ) : null;
}

type InspectionOrigin = { creator: string; product: string; returnTo: string };
function inspectionOrigin(value: unknown, creator: string | undefined): InspectionOrigin | null {
  if (!value || typeof value !== "object" || !isSlug(creator)) return null;
  const candidate = value as Partial<InspectionOrigin>;
  if (candidate.creator !== creator || !isSlug(candidate.product)) return null;
  const returnTo = commerceReturn(candidate.returnTo, candidate.product);
  return returnTo ? { creator, product: candidate.product, returnTo } : null;
}

function Card({ item, origin, creatorInspection }: {
  item: Item; origin?: Omit<CatalogOrigin, "slug">;
  creatorInspection?: InspectionOrigin | null;
}) {
  return (
    <Link className={`product-card ${item.type}`} to={`/product/${item.slug}`}
      data-catalog-slug={origin || creatorInspection !== undefined ? item.slug : undefined}
      state={origin ? { catalogOrigin: { ...origin, slug: item.slug } }
        : creatorInspection !== undefined ? { creatorOrigin: { creator: item.creatorSlug, product: item.slug, inspection: creatorInspection } }
        : undefined}>
      {item.mediaId ? <img width="100%" src={"/api/marketplace/media/"+item.mediaId} alt={item.title}/> : <div className="product-art">
        <span>{item.title.slice(0, 1)}</span>
        <small>{item.type}</small>
      </div>}
      <div className="product-copy">
        <span className="creator">{item.creatorName}</span>
        <h3>{item.title}</h3>
        <p>{item.summary}</p>
        <strong>{price(item)}</strong>
        <span className="card-arrow">↗</span>
      </div>
    </Link>
  );
}

const sportsPreview = import.meta.env.DEV && import.meta.env.VITE_MARKETPLACE_PREVIEW === "true";

// Discovery only: MAX-MUSIC has no published release, price or checkout.
const music = {
  slug: "max-music",
  title: "MAX-MUSIC",
  category: "Music and Professional Creative Production",
  capability: "Professional music production and Pro Studio",
  status: "PARTIAL",
};

const musicSearch = (value: string) => value.toLowerCase().replace(/max[- ]music/g, "maxmusic");
const musicTerms = [music.title, music.category, music.capability].map(musicSearch);

function MaxMusic() {
  const location = useLocation();
  const origin = productCatalogOrigin(location.state?.catalogOrigin, music.slug);
  return (
    <section className="panel">
      <div className="eyebrow">{music.category}</div>
      <h1>{music.title}</h1>
      <h2>{music.capability}</h2>
      <p>Qualification: <strong>{music.status}</strong>. Professional release: <strong>NO-GO</strong> pending qualification.</p>
      <p>The MAX-MUSIC team reports draft recovery in the development version of Pro Studio. It checks for conflicts
        and lets you choose whether to restore a draft or retry recovery.</p>
      <p>Physical recording, a 64-track benchmark and independent acceptance are still outstanding.
        MAX-MUSIC is unavailable for purchase or download.</p>
      <Link to={origin ? catalogReturnPath(origin) : "/#catalog"}
        state={{ catalogFocus: music.slug }}>Return to catalog results</Link>
    </section>
  );
}

function Catalog({ category = "products" }: { category?: string }) {
  const [params, setParams] = useSearchParams();
  const { q: query, cursor } = readBrowse(params);
  const location = useLocation();
  const catalogSection = useRef<HTMLElement>(null);
  const catalogHeading = useRef<HTMLHeadingElement>(null);
  const focusedReturn = useRef<string | null>(null);
  const returnSlug: unknown = location.state?.catalogFocus;
  const load = useCallback(
    (signal: AbortSignal) =>
      request<{ items: Item[]; nextCursor: number | null }>(
        `/api/${category}?q=${encodeURIComponent(query)}&cursor=${encodeURIComponent(cursor)}`,
        { signal },
      ),
    [category, query, cursor],
  );
  const state = useApi(load);
  useEffect(() => {
    if (!isSlug(returnSlug) || state.loading || focusedReturn.current === location.key) return;
    focusedReturn.current = location.key;
    const card = Array.from(catalogSection.current?.querySelectorAll<HTMLAnchorElement>("[data-catalog-slug]") ?? [])
      .find(link => link.dataset.catalogSlug === returnSlug);
    if (document.activeElement === document.body) (card ?? catalogHeading.current)?.focus();
  }, [returnSlug, state.loading, location.key]);
  const showMusic = cursor === 0 && ["products", "apps", "media"].includes(category) &&
    musicTerms.some(term => term.includes(musicSearch(query)));
  const current = categories.find((c) => c[0] === category);
  const immersiveCollection = collections.find(([key]) => key === category)?.[0];
  const immersivePath = immersiveCollection && "/world/commerce" +
    browseQuery(immersiveCollection, cursor, undefined, query);

  return (
    <>
      {category === "products" ? (
        <section className="hero">
          <div className="eyebrow">THE MAX ECOSYSTEM</div>
          <h1>
            Discover your <em>next.</em>
          </h1>
          <p>
            New worlds to explore. Tools to make your own.
            <br />
            Games, apps, art, media, sports and learning — all in one place.
          </p>
          <a className="button light" href="#catalog">
            Explore the marketplace <span>↗</span>
          </a>
          <div className="hero-orbit" aria-hidden="true">
            <div>
              MAX<span>CREATE · PLAY · DISCOVER</span>
            </div>
          </div>
        </section>
      ) : (
        <section className={`category-heading ${category}`}>
          <div className="eyebrow">EXPLORE MAX</div>
          <h1>{current?.[1]}</h1>
          <p>{current?.[2]}.</p>
          {category === "sports" && sportsPreview && (
            <p><Link className="button primary" to="/sports/reports">Explore intelligence reports ↗</Link></p>
          )}
          {category === "art" && <p>
            <Link className="button primary" to="/art/studio">Open MAX-ART Studio ↗</Link>{" "}
            <Link className="button" to="/art/gallery">Browse the art gallery</Link>
          </p>}
        </section>
      )}

      <nav className="category-grid" aria-label="Discover categories">
        {categories.map(([slug, title, description, symbol]) => (
          <Link to={`/${slug}`} className={`category ${slug}`} key={slug}>
            <span>{symbol}</span>
            <div>
              <strong>{title}</strong>
              <small>{description}</small>
            </div>
            <b>↗</b>
          </Link>
        ))}
      </nav>

      {(category === "products" || category === "games") && (
        <Link className="chess-feature" to="/max-chess">
          <div><span>FEATURED EXPERIENCE / MAX-GAMES</span><h2>MAX-CHESS</h2><p>A new perspective on the game. Step onto the board.</p><strong>Explore MAX-CHESS ↗</strong></div>
          <span className="chess-feature-piece" aria-hidden="true">♞</span>
        </Link>
      )}

      <section id="catalog" ref={catalogSection}>
        <div className="section-heading">
          <div className="eyebrow">MADE FOR WHAT COMES NEXT</div>
          <h2 ref={catalogHeading} tabIndex={-1}>
            {current
              ? `Explore ${current[1].toLowerCase()}`
              : "Explore the marketplace"}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = catalogSearch(String(new FormData(e.currentTarget).get("q") ?? ""));
              setParams(q ? { q } : {});
            }}
          >
            <label className="sr-only" htmlFor="search">
              Search products
            </label>
            <input
              key={query}
              id="search"
              name="q"
              type="search"
              maxLength={100}
              placeholder="Find your next favourite…"
              defaultValue={query}
            />
            <button>Search</button>
          </form>
        </div>

        {immersivePath && <p><Link to={immersivePath}>Browse this collection in MAX World</Link></p>}
        <Status {...state} />
        {state.error && <button onClick={state.reload}>Try again</button>}
        {(showMusic || !!state.data?.items.length) && (
          <div className="products-grid">
            {showMusic && (
              <Link className="product-card media" to={`/${music.slug}`} data-catalog-slug={music.slug}
                state={{ catalogOrigin: { category, query, cursor, slug: music.slug } }}>
                <div className="product-art"><span aria-hidden="true">♫</span><small>In development</small></div>
                <div className="product-copy">
                  <span className="creator">{music.category}</span>
                  <h3>{music.title}</h3>
                  <p>{music.capability}</p>
                  <strong>Qualification: {music.status}</strong>
                  <span className="card-arrow" aria-hidden="true">↗</span>
                </div>
              </Link>
            )}
            {state.data?.items.map((item) => (
              <Card key={item.id} item={item} origin={{ category, query, cursor }} />
            ))}
          </div>
        )}
        {state.data && (
          <>
            {!showMusic && !state.data.items.length && (
              <div className="empty">
                <span>✳</span>
                <h3>
                  {query ? "No matches yet" : "Something new starts here"}
                </h3>
                <p>
                  {query
                    ? "Try another search or explore a different category."
                    : "Published releases will appear here as creators bring their work to MAX."}
                </p>
              </div>
            )}

            <div className="pagination">
              {cursor !== 0 && (
                <button onClick={() => setParams(query ? { q: query } : {})}>
                  Back to first page
                </button>
              )}
              {state.data.nextCursor !== null && (
                <button
                  onClick={() =>
                    setParams({
                      q: query,
                      cursor: String(state.data!.nextCursor),
                    })
                  }
                >
                  More products →
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </>
  );
}

function ShoppingCart({ customer, product }: { customer: string; product?: Item }) {
  return <Cart key={customer} customer={customer} product={product}
    purchase={(release, accepted) => <ReviewedPurchase key={release} release={release} accepted={accepted} />} />;
}

function CartPage() {
  const account = useApi(accountLoad);
  return <section className="panel">
    <h1>Your cart</h1>
    {account.loading ? <p role="status">Checking account…</p> :
      account.error || !account.data ? <Link to="/account">Sign in to view your cart</Link> :
      <ShoppingCart customer={account.data.id} />}
  </section>;
}

function ReviewedPurchase({ release, accepted }: { release: string; accepted: () => void }) {
  const [buyer,setBuyer]=useState<ReturnType<typeof sandboxHandoff>>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [message, setMessage] = useState("");
  const [order, setOrder] = useState<string>();
  const [canContinue, setCanContinue] = useState(false);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(false);
  const running = useRef(false);
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function action(run: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try { await run(); }
    catch (error) {
      if (!mounted.current) return;
      if (error instanceof ApiError) {
        const details = error.details;
        const recover = details?.orderId;
        if (orderId(recover)) {
          setOrder(recover);
          setCanContinue(details?.code === "EXISTING_PENDING" && details.canContinue === true);
        }
        if ([401, 403, 404, 409, 410].includes(error.status)) setReview(null);
      }
      setMessage(error instanceof Error ? error.message : "Order unconfirmed. Check your orders.");
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function checkout(id: string) {
    const raw=await post<unknown>(`/api/orders/${id}/checkout`);
    const h=sandboxHandoff(raw,id);
    if(h&&mounted.current){setOrder(id);setBuyer(h);return}
    const result = parseCheckout(raw,id);
    if (!mounted.current) return;
    if (result) window.location.assign(result);
    else { setMessage("Payment confirmed. Open your library."); accepted(); }
  }

  if(buyer&&order)return <SandboxBuyer order={order} handoff={buyer}/>;
  return <section aria-label="Purchase">
    {review ? <>
      <h3>Review offer</h3>
      <p>{review.offer.releaseTitle} by {review.offer.creatorDisplayName}</p>
      <p>Total: {new Intl.NumberFormat("en-GB", { style: "currency", currency: review.offer.currency })
        .format(review.offer.priceMinor / 100)} {review.offer.currency}</p>
      <button className="primary" disabled={busy} onClick={() => void action(async () => {
        const result = parseOrder(await post<unknown>("/api/orders", { releaseId: release, reviewRef: review.reviewRef }));
        if (!mounted.current) return;
        setOrder(result.id);
        setReview(null);
        setCanContinue(false);
        if (result.status === "paid") { setMessage("Open your library to access this product."); accepted(); }
        else if (result.status === "pending" && !result.replayed) await checkout(result.id);
        else setMessage("Check your saved order before continuing.");
      })}>Accept offer</button>{" "}
      <button disabled={busy} onClick={() => setReview(null)}>Cancel review</button>
    </> : <button className="primary" disabled={busy} onClick={() => void action(async () => {
      setCanContinue(false);
      const current = parseReview(await post<unknown>("/api/offers/review", {releaseId: release}), release);
      if (mounted.current) setReview(current);
    })}>Review offer</button>}
    {canContinue && order && <button disabled={busy} onClick={() => void action(async () => {
      setCanContinue(false);
      await checkout(order);
    })}>Continue existing checkout</button>}
    {message && <p role="status">{message} <Link to={order ? `/account?order=${order}` : "/account"}>View orders</Link></p>}
  </section>;
}

function Product() {
  const { slug } = useParams();
  const location = useLocation();
  const returnToWorld = commerceReturn(location.state?.worldReturn, slug);
  const returnToCatalog = productCatalogOrigin(location.state?.catalogOrigin, slug);
  const creatorOrigin = location.state?.creatorOrigin;
  const load = useCallback(
    (signal: AbortSignal) =>
      request<Item & { reviews: { name: string; rating: number; body: string }[] }>(
        `/api/products/${encodeURIComponent(slug ?? "")}`,
        { signal },
      ),
    [slug],
  );
  const state = useApi(load);
  const account = useApi(accountLoad);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <>
      {returnToWorld && <Link className="button" to={returnToWorld}>Return to product inspection</Link>}
      {!returnToWorld && returnToCatalog && <Link className="button" to={catalogReturnPath(returnToCatalog)}
        state={{ catalogFocus: returnToCatalog.slug }}>Return to catalog results</Link>}
      {!returnToWorld && !returnToCatalog && !state.error && state.data && isSlug(slug) &&
        creatorOrigin?.product === slug && isSlug(creatorOrigin?.creator) &&
        creatorOrigin.creator === state.data.creatorSlug && <Link className="button"
          to={`/creators/${creatorOrigin.creator}`}
          state={{ creatorFocus: slug, inspectionOrigin: inspectionOrigin(creatorOrigin.inspection, creatorOrigin.creator) }}>
          Return to creator releases
        </Link>}
      <Status {...state} />
      {state.error && <button type="button" onClick={state.reload}>Retry product details</button>}
      {state.data && (
        <>
          <section className="detail">
            {state.data.mediaId ? <img style={{maxWidth:"100%"}} alt={state.data.title} src={"/api/marketplace/media/"+state.data.mediaId}/> : <div className={`detail-art ${state.data.type}`} aria-hidden="true">
              {state.data.title.slice(0, 1)}
            </div>}
            <div>
              <div className="eyebrow">{state.data.type}</div>
              <h1>{state.data.title}</h1>
              <p>
                By{" "}
                {state.data.revision ? state.data.creatorName : <Link to={`/creators/${state.data.creatorSlug}`}>
                  {state.data.creatorName}
                </Link>}
              </p>
              <p className="description">{state.data.summary}</p>
              <h2>{!state.data.revision && !state.data.previewOnly && "Catalog price: "}{price(state.data)}</h2>
              {state.data.revision ? <>
                <p>Enquiry only · Revision {state.data.revision}</p>
                {account.data && !account.error ? <ListingInterest key={account.data.id+":"+state.data.id+":"+state.data.revision}
                  course={state.data.type === "course"} listingId={state.data.id} revision={state.data.revision} submit={input => post("/api/marketplace/interests",input)} />
                  : <Link to={"/account?returnTo="+encodeURIComponent("/product/"+slug)}>Sign in to enquire</Link>}
              </> : <>
              {!state.data.previewOnly && account.data && !account.error && <ShoppingCart customer={account.data.id} product={state.data} />}
              {state.data.previewOnly && <p>Sample preview only; this item cannot be purchased.</p>}
              <p>
                {(!account.data || account.error) && !state.data.previewOnly && <><Link to={`/account?returnTo=${encodeURIComponent(`/product/${encodeURIComponent(slug ?? "")}`)}`}
                  state={returnToCatalog ? { signInReturn: { to: catalogReturnPath(returnToCatalog), focus: returnToCatalog.slug } } : undefined}>Sign in</Link> to purchase or download. {" "}</>}
                <Link to="/library">Open library →</Link>
              </p></>}
              {message && (
                <p className="notice" role="status">
                  {message} <Link to="/account">View orders</Link>
                </p>
              )}
            </div>
          </section>

          {!state.data.revision && <section className="panel">
            <h2>Community reviews</h2>
            {!state.data.reviews.length && <p>No reviews yet.</p>}
            {state.data.reviews.map((r, i) => (
              <article className="review" key={i}>
                <strong>
                  {r.name} · {r.rating}/5
                </strong>
                <p>{r.body}</p>
              </article>
            ))}

            {!account.loading && <ProductReview key={`${account.data?.id ?? "guest"}:${state.data.id}`} owner={account.data?.id ?? "guest"} releaseId={state.data.id} busy={busy} setBusy={setBusy} setMessage={setMessage} reload={state.reload} />}
          </section>}
        </>
      )}
    </>
  );
}

const accountLoad = (signal: AbortSignal) =>
  request<{ id: string; name: string }>("/api/account", { signal });

function ProductReview({ owner, releaseId, busy, setBusy, setMessage, reload }: { owner: string; releaseId: string; busy: boolean; setBusy(value: boolean): void; setMessage(value: string): void; reload(): void }) {
  const scope = `customer:${owner}`;
  const [rating, setRating, ratingFailed] = useTabDraft(scope, `review-rating:${releaseId}`, "5", (value): value is string => typeof value === "string" && /^[1-5]$/.test(value));
  const [body, setBody, bodyFailed] = useTabDraft(scope, `review-body:${releaseId}`, "", (value): value is string => isString(value) && value.length <= 2000);
  return <form className="stack" onSubmit={async event => {
    event.preventDefault(); setBusy(true); setMessage("");
    try { await post("/api/reviews", { releaseId, rating: Number(rating), body }); setBody(""); setRating("5"); setMessage("Your review has been saved."); reload(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Review failed"); }
    finally { setBusy(false); }
  }}>
    <h3>Share your experience</h3><p>Reviews are available to customers who own this product.</p>
    <label>Rating<select name="rating" value={rating} onChange={event => setRating(event.target.value)}>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n} / 5</option>)}</select></label>
    <label>Your review<textarea name="body" required minLength={5} maxLength={2000} value={body} onChange={event => setBody(event.target.value)} /></label>
    <button disabled={busy}>Save review</button>
    {(ratingFailed || bodyFailed) && <p role="alert">Draft recovery is unavailable in this browser.</p>}
  </form>;
}

function AccountProfile({ account, busy, setBusy, setMessage, reload }: { account: { id: string; name: string }; busy: boolean; setBusy(value: boolean): void; setMessage(value: string): void; reload(): void }) {
  const [draft, setDraft, failed] = useTabDraft<string | null>(`customer:${account.id}`, "profile-name", null, (value): value is string | null => value === null || (isString(value) && value.length <= 80));
  return <form className="stack" onSubmit={async event => {
    event.preventDefault(); setBusy(true);
    try { await post("/api/account", { name: draft ?? account.name }); setDraft(null); reload(); setMessage("Profile updated."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Update failed"); }
    finally { setBusy(false); }
  }}>
    <label>Display name<input name="name" value={draft ?? account.name} onChange={event => setDraft(event.target.value)} required minLength={2} maxLength={80} /></label>
    <button disabled={busy}>Save profile</button>
    {failed && <p role="alert">Draft recovery is unavailable in this browser.</p>}
  </form>;
}
const ordersLoad = (signal: AbortSignal) =>
  request<{ id: string; title: string; status: string }[]>("/api/orders", {
    signal,
  });

function Account() {
  const state = useApi(accountLoad);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = signInReturn(location.state?.signInReturn) ??
    signInReturn({ to: params.get("returnTo") });
  const code = params.get("code");
  const authState = params.get("state");
  const authError = params.has("error");
  const completing = useRef<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if ((!code && !authError) || !authState || completing.current === authState) return;
    completing.current = authState;
    const attempt = readSignInAttempt(authState);
    if (authError) {
      setMessage("Sign-in did not complete. You can try again.");
      navigate("/account", { replace: true, state: { signInReturn: attempt?.destination } });
      return;
    }
    setBusy(true);
    post("/api/auth/complete", { code, state: authState })
      .then(() => {
        if (attempt?.fresh && attempt.destination) navigate(attempt.destination.to, { replace: true, state: { catalogFocus: attempt.destination.focus } });
        else { navigate("/account", { replace: true }); state.reload(); }
      })
      .catch((e: unknown) => {
        setMessage(e instanceof Error ? e.message : "Sign-in could not be completed.");
        navigate("/account", { replace: true, state: { signInReturn: attempt?.destination } });
      })
      .finally(() => setBusy(false));
  }, [code, authState, authError, navigate, state.reload]);

  return (
    <section className="account panel">
      <div className="eyebrow">YOUR MAX WORLD</div>
      <h1>Account</h1>
      {busy && <p role="status">Connecting your account…</p>}
      {state.data && !code && !authState && !authError ? (
        <>
          <h2>Hello, {state.data.name}</h2>
          <InterestHistory key={"interests:"+state.data.id}/>
          <AccountProfile key={state.data.id} account={state.data} busy={busy} setBusy={setBusy} setMessage={setMessage} reload={state.reload} />
          <p>
            <Link to="/library">Your library →</Link>
          </p>
          <button
            onClick={async () => {
              try {
                await post("/api/auth/logout");
                window.location.replace("/account");
              } catch (e) {
                setMessage(e instanceof Error ? e.message : "Sign-out failed");
              }
            }}
          >
            Sign out
          </button>
          <Orders key={"orders:"+state.data.id} orderRef={params.get("order")} onSelect={order => setParams(order ? { order } : {})} onExpired={state.reload} />
        </>
      ) : (
        <>
          <p>One account for your purchases, downloads and library.</p>
          {destination?.to.endsWith("#catalog") && <Link to={destination.to}
            state={{ catalogFocus: destination.focus }}>Return to catalog results</Link>}
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setMessage("");
              try {
                const result = await post<{ url: string }>("/api/auth/start");
                const challenge = new URL(result.url, window.location.origin).searchParams.get("state");
                // Browsing context is tab-local, one-use and bound to the sign-in challenge.
                try {
                  sessionStorage.removeItem(signInStorage);
                  if (destination && challenge) sessionStorage.setItem(signInStorage,
                    JSON.stringify({ state: challenge, expiresAt: Date.now() + 600_000, destination }));
                } catch { /* A storage restriction must not prevent sign-in. */ }
                window.location.assign(result.url);
              } catch (e) {
                setMessage(
                  e instanceof Error ? e.message : "Sign-in unavailable",
                );
                setBusy(false);
              }
            }}
          >
            Continue to secure sign-in →
          </button>
        </>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
    </section>
  );
}

function Orders({ orderRef, onSelect, onExpired }: {
  orderRef: string | null; onSelect(order: string | null): void; onExpired(): void;
}) {
  // The list endpoint is read-only. The individual order endpoint can reconcile payment.
  const expired = useRef(onExpired);
  expired.current = onExpired;
  const load = useCallback(async (signal: AbortSignal) => {
    try { return await ordersLoad(signal); }
    catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403) && !signal.aborted) expired.current();
      throw error;
    }
  }, []);
  const state = useApi(load);
  const orders = state.error ? undefined : state.data;
  const order = orders?.find(item => item.id === orderRef);
  const status = (value: unknown) => typeof value === "string" &&
    ["paid", "pending", "refunded", "failed", "cancelled"].includes(value) ? value : "Status unavailable";
  const support = <p>If you still need help, contact Marketplace support through your usual support channel.
    Share the order reference from your receipt, if available. Do not share payment or sign-in details.</p>;

  return <>
    <h2>Your orders</h2>
    <p>Search by reference in your latest 100 orders. Status reflects your order history.</p>
    <form onSubmit={event => {
      event.preventDefault();
      const value = String(new FormData(event.currentTarget).get("order") ?? "").trim();
      if (/^[A-Za-z0-9_-]{1,120}$/.test(value)) onSelect(value);
    }}>
      <label>Order reference <input name="order" required maxLength={120} pattern="[A-Za-z0-9_\-]+" /></label>{" "}
      <button>Find order</button>
    </form>
    {state.loading && <p role="status">Loading order history…</p>}
    {state.error && <><p role="alert">Order history is unavailable. (ORDERS_UNAVAILABLE)</p>{support}</>}
    <button type="button" disabled={state.loading || state.refreshing} onClick={state.reload}>Reload order history</button>
    {orderRef && <section aria-label="Order details">
      <h3>Order details</h3>
      {orders && (order ? <p role="status">{order.title || "Order"} · {status(order.status)}<br />
        Order reference: {order.id}</p>
        : <p role="status">Order not found in this account’s recent history. (ORDER_NOT_AVAILABLE)</p>)}
      {order?.status==="pending" && new URLSearchParams(window.location.search).has("PayerID") && <SandboxBuyer order={order.id}/>}
      {order?.status === "pending" && <p>Payment is not confirmed. Reload your saved history before trying again. If you already submitted payment, do not start another checkout.</p>}
      {(order?.status === "failed" || order?.status === "cancelled") && <p>Checkout did not complete. Check for a charge before reviewing the offer again. If a charge appears, contact support with this reference.</p>}
      {order?.status === "refunded" && <p>This order is marked refunded. Check with your payment provider for the credit.</p>}
      {orders && (!order || order.status !== "paid") && support}
      <button type="button" onClick={() => onSelect(null)}>Clear order selection</button>
    </section>}
    {orders?.length === 0 && <p>No orders yet.</p>}
    {orders?.map(o => <div className="list-row" key={o.id}>
      <span>{o.title || "Order"} · {status(o.status)}<br /><small>Order reference: {o.id}</small>
        {o.status === "pending" && <p>Payment is pending. Check your order history before starting another checkout.</p>}
        {o.status === "paid" && <p><Link to="/library">Check library access</Link></p>}
      </span>
      <Link to={{ search: new URLSearchParams({ order: o.id }).toString() }}>View order details<span className="sr-only"> for {o.title || o.id}</span></Link>
    </div>)}
  </>;
}

function Library() {
  const [hidden, setHidden] = useState(false);
  const load = useCallback(
    (signal: AbortSignal) =>
      request<Item[]>(`/api/library?hidden=${hidden}`, { signal }),
    [hidden],
  );
  const state = useApi(load);
  const [error, setError] = useState("");

  return (
    <>
      <div className="page-title">
        <div className="eyebrow">YOURS TO EXPLORE</div>
        <h1>Your library</h1>
        <p>Your games, tools and creative possibilities.</p>
        <button onClick={() => setHidden(!hidden)}>
          {hidden ? "Show library" : "Show hidden products"}
        </button>
      </div>
      <Status {...state} />
      {state.error && <Link to="/account">Open your account →</Link>}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {state.data?.length === 0 && (
        <div className="empty">
          <h2>
            {hidden ? "No hidden products" : "Your next discovery belongs here"}
          </h2>
          <Link to="/">Explore the marketplace →</Link>
        </div>
      )}
      <div className="products-grid">
        {state.data?.map((item) => (
          <article key={item.id}>
            <Card item={item} />
            <div className="library-actions">
              <button
                className="primary"
                onClick={async () => {
                  setError("");
                  try {
                    const grant = await post<{ url: string }>(
                      "/api/downloads",
                      { releaseId: item.id },
                    );
                    window.location.assign(grant.url);
                  } catch (e) {
                    setError(
                      e instanceof Error ? e.message : "Download failed",
                    );
                  }
                }}
              >
                Download
              </button>
              <button
                onClick={async () => {
                  try {
                    await post(`/api/library/${encodeURIComponent(item.id)}`, {
                      hidden: !hidden,
                    });
                    state.reload();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Update failed");
                  }
                }}
              >
                {hidden ? "Restore" : "Hide"}
              </button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

const downloadsLoad = (signal: AbortSignal) =>
  request<{ id: string; title: string; slug: string; createdAt: string }[]>(
    "/api/downloads",
    { signal },
  );

function Downloads() {
  const state = useApi(downloadsLoad);
  return (
    <section className="panel">
      <div className="eyebrow">READY WHEN YOU ARE</div>
      <h1>Downloads</h1>
      <p>
        Download products from <Link to="/library">your library</Link>. Your
        recent downloads appear here.
      </p>
      <Status {...state} />
      {state.error && <Link to="/account">Sign in →</Link>}
      {state.data?.length === 0 && <p>No downloads yet.</p>}
      {state.data?.map((d) => (
        <Link className="list-row" to={`/product/${d.slug}`} key={d.id}>
          <strong>{d.title}</strong>
          <span>{d.createdAt}</span>
        </Link>
      ))}
    </section>
  );
}

function Creator() {
  const { slug } = useParams();
  const location = useLocation();
  const origin = inspectionOrigin(location.state?.inspectionOrigin, slug);
  const releases = useRef<HTMLElement>(null);
  const releaseHeading = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async (signal: AbortSignal) => {
    if (!isSlug(slug)) throw new Error("Creator not found");
    const profile = await request<{ name: string; slug: string; bio: string; items: Item[] }>(
      `/api/creators/${encodeURIComponent(slug)}`, { signal },
    );
    if (profile?.slug !== slug || typeof profile.name !== "string" || !Array.isArray(profile.items)) {
      throw new Error("Creator profile is unavailable");
    }
    return { ...profile, items: profile.items.filter(item =>
      item?.creatorSlug === slug && isSlug(item.slug)) };
  }, [slug]);
  const state = useApi(load);
  const creator = state.error ? undefined : state.data;
  const focusSlug: unknown = location.state?.creatorFocus;
  useEffect(() => {
    if (!creator || !isSlug(focusSlug) || document.activeElement !== document.body) return;
    const card = Array.from(releases.current?.querySelectorAll<HTMLAnchorElement>("[data-catalog-slug]") ?? [])
      .find(link => link.dataset.catalogSlug === focusSlug);
    (card ?? releaseHeading.current)?.focus();
  }, [creator, focusSlug]);

  return (
    <>
      {origin ? <p><Link to={origin.returnTo}>Return to product inspection</Link></p>
        : <p><Link to="/#catalog">Browse the Marketplace catalog</Link></p>}
      {state.loading && <Status loading />}
      {state.error && <>
        <Status error="Creator profile is unavailable." />
        <button type="button" onClick={state.reload}>Retry creator profile</button>
      </>}
      {creator && <>
        <div className="page-title">
          <div className="eyebrow">MAX CREATORS</div>
          <h1>{creator.name}</h1>
          {typeof creator.bio === "string" && creator.bio && <p>{creator.bio}</p>}
        </div>
        <section aria-labelledby="creator-releases" ref={releases}>
          <h2 id="creator-releases" ref={releaseHeading} tabIndex={-1}>Marketplace releases</h2>
          {creator.items.length > 0 ? <div className="products-grid">
            {creator.items.map(item => <Card key={item.id} item={item} creatorInspection={origin} />)}
          </div> : <p>No releases are available to browse.</p>}
        </section>
      </>}
    </>
  );
}

function MarketplaceExperience() {
  const navigate = useNavigate();
  const immersiveRoute = useMatch("/world/*");
  const [worldOpen, setWorldOpen] = useState(() => window.location.pathname === "/" && window.location.hash !== "#catalog");
  const location = useLocation();
  const category = location.pathname === "/" ? "products" :
    categories.find(([key]) => location.pathname === `/${key}`)?.[0];
  const browse = readBrowse(new URLSearchParams(location.search));
  const accountState = category ? { signInReturn: {
    to: catalogReturnPath({ category, query: browse.q, cursor: browse.cursor }),
  } } : undefined;
  function openDestination(path: string) { navigate(path); setWorldOpen(false); window.scrollTo(0, 0); }
  return <>
    {!immersiveRoute && <Suspense fallback={null}><MarketplaceWorld staticBackdrop={!worldOpen} active={worldOpen} onOpen={openDestination} onBrowse={() => { navigate("/"); setWorldOpen(false); }} /></Suspense>}
    <div className={`marketplace-shell ${!immersiveRoute && worldOpen ? "world-open" : ""}`}>
      {import.meta.env.MODE === "restricted-preview" && <div className="preview-banner" role="region" aria-label="Preview notice">Restricted local preview · Test identities and test orders only. No payments.</div>}
      {import.meta.env.MODE === "isolated-preview" && <div className="preview-banner" role="region" aria-label="Preview notice">Local preview · Sign-in and purchases are unavailable.</div>}
      {import.meta.env.DEV && import.meta.env.VITE_MARKETPLACE_PREVIEW === "true" && <div className="preview-banner" role="region" aria-label="Preview notice">SAMPLE PREVIEW · Content and account activity are fictional.</div>}
      <a className="skip" href="#main" onClick={() => setWorldOpen(false)}>
        Skip to content
      </a>
      <header onClick={event => { if ((event.target as HTMLElement).closest("a")) setWorldOpen(false); }}>
        <Link className="logo" to="/">
          MAX<span>MARKETPLACE</span>
        </Link>
        <nav aria-label="Main navigation">
          {categories.filter(([slug]) => !immersiveRoute || slug !== "art").map(([slug, title]) => (
            <NavLink key={slug} to={`/${slug}`}>
              {title}
            </NavLink>
          ))}
          <NavLink to="/hud">HUD</NavLink>
          {!immersiveRoute && <NavLink to="/art/studio">Art Studio</NavLink>}
          <NavLink to="/max-chess">MAX-CHESS</NavLink>
          <NavLink to="/world">MAX World</NavLink>
        </nav>
        {!immersiveRoute && <button className="world-return" type="button" onClick={() => { setWorldOpen(value => !value); window.scrollTo(0, 0); }}>{worldOpen ? "Return to page" : "Explore 3D world"}</button>}
        <div className="account-nav">
          <Link to="/sell">Sell</Link>
          <Link to="/cart">Cart</Link>
          <Link to="/library">Library</Link>
          <Link to="/account" state={accountState} className="account-link">
            Account ↗
          </Link>
        </div>
      </header>
      <main id="main">
        <Routes>
          <Route index element={<Catalog />} />
          {categories.map(([slug]) => (
            <Route
              key={slug}
              path={slug}
              element={<Catalog category={slug} />}
            />
          ))}
          <Route path="world/*" element={<Suspense fallback={<p role="status">Loading world…</p>}><WorldExperience /></Suspense>} />
          <Route path="hud" element={<UnifiedHUD />} />
          <Route path="art/studio" element={<ArtStudio />} />
          <Route path="art/gallery" element={<section className="panel">
            <Link to="/art#catalog">Browse the art catalog</Link>
            <ArtGallery />
          </section>} />
          <Route path="max-chess" element={<Suspense fallback={<p role="status">Loading MAX-CHESS…</p>}><MaxChess /></Suspense>} />
          <Route path={music.slug} element={<MaxMusic />} />
          <Route path="product/:slug" element={<Product />} />
          <Route path="creators/:slug" element={<Creator />} />
          {sportsPreview && <Route path="sports/reports" element={<SportsReports />} />}
          <Route path="cart" element={<CartPage />} />
          <Route path="library" element={<Library />} />
          <Route path="downloads" element={<Downloads />} />
          <Route path="account" element={<Account />} />
          <Route path="sell" element={<SellerSubmissions />} />
          <Route
            path="*"
            element={
              <section className="empty">
                <h1>Page not found</h1>
                <Link to="/">Back to MAX</Link>
              </section>
            }
          />
        </Routes>
      </main>
      <footer>
        <Link className="logo" to="/">
          MAX
        </Link>
        <p>Play. Create. Learn. Repeat.</p>
        <nav aria-label="Footer">
          <Link to="/downloads">Downloads</Link>
          <Link to="/library">Your library</Link>
          <Link to="/account">Account</Link>
        </nav>
        <small>THE MAX ECOSYSTEM</small>
      </footer>
    </div>
  </>;
}

function App() { return <BrowserRouter><MarketplaceExperience /></BrowserRouter>; }

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
