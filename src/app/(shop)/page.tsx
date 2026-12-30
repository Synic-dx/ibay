/**
 * FEATURE: Home (the store, open to everyone) [RUBRIC:DATA-DISPLAY] [RUBRIC:RESPONSIVE]
 * WHAT: stories (phone), the hero with its "just listed" shop window, the
 *       "Ending soon" board, how buying works here, category tiles (desktop),
 *       "You looked at these", "Shop by moment", the rails (deals, getups, gym,
 *       reads, rentals), the sell / ask band, "People are looking for" and
 *       "Fresh near you".
 */
import Link from "@/components/ui/link";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "@/components/brand";
import { RootBar, SearchPill } from "@/components/shell/mobile-bars";
import { LiveStrip } from "@/components/shell/live-strip";
import { HostelButton } from "@/features/home/hostel-button";
import { AskBand, Hero } from "@/features/home/hero";
import { RecentRail } from "@/features/home/recent-rail";
import { SplitHeading } from "@/components/motion/split-heading";
import { EndingBoard } from "@/features/home/ending-board";
import { CategoryPic } from "@/features/home/category-pic";
import { MomentRail } from "@/features/home/moment-rail";
import { ProductRail } from "@/features/home/product-rail";
import { RequestRail } from "@/features/home/request-rail";
import { ProductCard } from "@/features/listings/components/product-card";
import { canSeeDrop, visibleCatalogue } from "@/features/listings/queries";
import { getCategories, getCollections, getLiveItems, inCollection } from "@/features/shell/queries";
import { listRequests } from "@/features/requests/queries";
import { pendingRatingCount } from "@/features/deals/queries";
import { getViewer } from "@/lib/auth/session";
import { dbReady } from "@/lib/supabase/server";
import { dayLabel, dayOffsetOf, offPct } from "@/lib/format";
import type { ListingCard } from "@/features/listings/types";
import { RequestLink } from "@/features/requests/request-link";
import { SetupNotice } from "@/components/setup-notice";

const STORIES: [string, string, boolean, string][] = [
  ["preprocess", "Getups", true, "/browse?cat=preprocess"],
  ["gym", "Gym", true, "/browse?cat=gym"],
  ["food", "Food drops", true, "/browse?cat=food"],
  ["auction", "Auctions", false, "/browse?modes=auction"],
  ["rent", "Rentals", false, "/browse?modes=rent"],
  ["reads", "Manga & novels", false, "/browse?cat=reads"],
  ["exam", "CFA & CAT", false, "/browse?cat=exam"],
  ["free", "Free", false, "/browse?cat=free"],
  ["formals", "Formals", false, "/browse?cat=formals"],
  ["gadgets", "Gadgets", false, "/browse?cat=gadgets"],
  ["all", "All", false, "/explore"],
];

export default async function HomePage() {
  if (!dbReady()) return <SetupNotice />;
  const viewer = await getViewer();
  const [catalogue, categories, collections, live, requests, pending] = await Promise.all([
    visibleCatalogue(viewer),
    getCategories(),
    getCollections(),
    getLiveItems(viewer),
    listRequests("urgent", viewer?.id, 20),
    viewer ? pendingRatingCount(viewer.id) : Promise.resolve(0),
  ]);
  // Not your own listings, and food drops only from your hostel.
  const act = catalogue.filter((l) => l.seller.id !== viewer?.id && canSeeDrop(l, viewer));
  const near = (l: ListingCard) => (viewer && l.pickupHostel === viewer.hostel ? 1 : 0);
  const deals = act.filter((l) => l.mode === "sell" && l.brand && (offPct(l.price, l.mrp) ?? 0) >= 45).sort((a, b) => (offPct(b.price, b.mrp) ?? 0) - (offPct(a.price, a.mrp) ?? 0));
  const rent = act.filter((l) => l.mode === "rent" && ["appliances", "exam", "gadgets", "travel", "events", "sports"].includes(l.categoryId));
  const fresh = [...act].sort((a, b) => near(b) - near(a) || b.createdAt.localeCompare(a.createdAt)).slice(0, 10);
  // The hero's shop window: the newest things with a real photo, one per seller
  // so a single big lister can't fill it.
  const seen = new Set<string>();
  const justListed = [...act]
    .filter((l) => l.photo && l.mode !== "drop")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((l) => (seen.has(l.seller.id) ? false : (seen.add(l.seller.id), true)))
    .slice(0, 5);
  const topRequest = [...requests].sort((a, b) => b.votes - a.votes)[0] ?? null;
  const countBy = new Map<string, number>();
  for (const l of catalogue) countBy.set(l.categoryId, (countBy.get(l.categoryId) ?? 0) + 1);
  const moments = collections.map((c) => {
    const its = catalogue.filter((l) => inCollection(l, c));
    return {
      id: c.id,
      name: c.name,
      count: its.length,
      previews: its.slice(0, 3).map((l) => ({
        id: l.id,
        url: l.photo?.url,
        cover: l.photo?.fit === "cover",
      })),
    };
  });
  const storyPic = (k: string) => {
    if (k === "auction") return <img src="/img/puffer.webp" alt="" />; // eslint-disable-line @next/next/no-img-element
    if (k === "rent") return <img src="/img/cooler.webp" alt="" />; // eslint-disable-line @next/next/no-img-element
    const c = categories.find((x) => x.id === k);
    return c ? <CategoryPic c={c} /> : <Icon name="grid" className="icon i28" />;
  };

  return (
    <>
      <RootBar>
        <LiveStrip drops={live.drops} auctions={live.auctions} />
        <HostelButton />
        <SearchPill />
      </RootBar>
      <main className="withtabs home">
        <nav className="stories" aria-label="Quick categories">
          {STORIES.map(([k, n, hot, href]) => (
            <Link key={k} className={`story ${hot ? "hot" : ""}`} href={href}>
              <span className="ring">
                <span>{storyPic(k)}</span>
              </span>
              {n}
            </Link>
          ))}
        </nav>

        <Hero window={justListed} total={catalogue.length} live={{ auctions: live.auctions.length, drops: live.drops.length }} />

        <EndingBoard drops={live.drops} auctions={live.auctions} allDrops={live.allDrops} />

        <section className="sec promises" aria-label="How buying works here">
          {(
            [
              ["Only IIM Indore", "Every account is a verified @iimidr.ac.in email"],
              ["Pay at handover", "UPI or cash when you meet. Nothing is charged online"],
              ["Pickup from your hostel", "Filter by your hostel and walk over"],
              ["Ratings after every deal", "Both sides rate, and it builds their Feather score"],
            ] as const
          ).map(([t, d]) => (
            <div className="pr" key={t}>
              <b>{t}</b>
              <span>{d}</span>
            </div>
          ))}
        </section>

        <section className="sec dcatsec">
          <div className="sh">
            <SplitHeading text="Shop by category" />
            <Link href="/explore">
              All categories
              <Icon name="chev" />
            </Link>
          </div>
          <div className="ctiles">
            {categories.map((c) => (
              <Link key={c.id} className="ctile" href={`/browse?cat=${c.id}`}>
                <span className="ci">
                  <CategoryPic c={c} />
                </span>
                <b>{c.short}</b>
                <span className="xs faint mono">{countBy.get(c.id) ?? 0} items</span>
              </Link>
            ))}
          </div>
        </section>

        <RecentRail />

        <MomentRail moments={moments} />

        <ProductRail icon="tag" title="Hot Deals & Heavy Discounts" sub="Original price vs what it is going for now" items={deals.slice(0, 10)} more="/browse?sort=off" />
        <ProductRail icon="drama" title="Getups & Costumes" sub="For club and committee interviews, preprocesses and presentations. Rent by the hour." items={act.filter((l) => l.categoryId === "preprocess")} more="/browse?cat=preprocess" />
        <ProductRail icon="dumbbell" title="Gym Corner" items={act.filter((l) => l.categoryId === "gym")} more="/browse?cat=gym" />
        <ProductRail icon="book" title="Novels, comics & manga" sub="Buy or rent by the week" items={act.filter((l) => l.categoryId === "reads")} more="/browse?cat=reads" />
        <ProductRail icon="repeat" title="Rent, don't buy" sub="Coolers, calculators, speakers, suits" items={rent} more="/browse?modes=rent" />

        <AskBand topRequest={topRequest} openRequests={requests.length} pendingRatings={pending} />

        <RequestRail requests={requests.slice(0, 8)} />

        <section className="sec">
          <div className="sh">
            <SplitHeading text={viewer ? `Fresh in ${viewer.hostel} and around` : "Fresh on campus"} />
          </div>
          <div className="g2">
            {fresh.map((l) => (
              <ProductCard key={l.id} l={l} />
            ))}
          </div>
          <Link className="btn sec block" style={{ marginTop: 14 }} href="/browse?sort=new">
            Browse everything
            <Icon name="arrow" />
          </Link>
        </section>
      </main>
    </>
  );
}
