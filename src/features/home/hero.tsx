"use client";
/**
 * FEATURE: Home hero and the "Moving out? / Can't find it?" band
 * WHAT: <Hero> is a split first screen. On the left, what i-bay is, in one
 *       sentence, with two actions. On the right, a "shop window": real items
 *       listed most recently on campus, each with its price and pickup tag.
 *       Nothing in it is a stock picture; it is the catalogue itself.
 * MOTION: a short GSAP intro. The headline rises word by word, then the window
 *       tiles rise in order. Everything is readable and clickable before it
 *       finishes, and under prefers-reduced-motion nothing moves at all.
 * <AskBand> is the old pair of side cards (sell something / post a request,
 *       or rate finished deals when you have some pending), now a quiet band.
 */
import Link from "@/components/ui/link";
import { useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { Icon } from "@/components/ui/icon";
import { useApp } from "@/components/app-context";
import { SplitHeading } from "@/components/motion/split-heading";
import { fmt, unitShort } from "@/lib/format";
import type { ListingCard } from "@/features/listings/types";

type Live = { auctions: number; drops: number };

function priceLabel(l: ListingCard) {
  if (l.mode === "rent") return `${fmt(l.price)}/${unitShort(l.rentUnit)}`;
  if (l.mode === "auction") return `Bid ${fmt(l.price)}`;
  return l.price ? fmt(l.price) : "Free";
}

export function Hero({ window: items, total, live }: { window: ListingCard[]; total: number; live: Live }) {
  const { viewer, openAuth } = useApp();
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.from(".hero-sub, .hero-act, .hero-live", { y: 12, opacity: 0, duration: 0.6, stagger: 0.06 }, 0.35);
      tl.from(".win-tile", { y: 28, opacity: 0, duration: 0.8, stagger: 0.07 }, 0.15);
      tl.from(".win-tile img", { scale: 1.06, duration: 1.2, stagger: 0.07 }, 0.15);
    }, el);
    return () => ctx.revert();
  }, []);

  const sell = (e: React.MouseEvent) => {
    if (!viewer) {
      e.preventDefault();
      openAuth({ reason: "Sign in to list something on i-bay", next: "/sell" });
    }
  };

  return (
    <section className="hero" ref={root}>
      <div className="hero-copy">
        <p className="hero-kicker">IIM Indore campus marketplace</p>
        <SplitHeading as="h1" text="Buy it from someone you could walk to." on="load" className="hero-h" />
        <p className="hero-sub">
          Buy, rent and bid on what other students no longer need. Pick it up at their hostel and pay by UPI or cash when you meet. Nothing is charged online.
        </p>
        <div className="hero-act">
          <Link className="btn" href="/browse?sort=new">
            Browse {total} items
            <Icon name="arrow" />
          </Link>
          <Link className="btn sec" href="/sell" onClick={sell}>
            Sell something
          </Link>
        </div>
        {(live.auctions > 0 || live.drops > 0) && (
          <p className="hero-live">
            <span className="dot" aria-hidden="true" />
            Live now:{" "}
            {live.auctions > 0 && (
              <Link href="/browse?modes=auction">
                {live.auctions} auction{live.auctions > 1 ? "s" : ""}
              </Link>
            )}
            {live.auctions > 0 && live.drops > 0 && " and "}
            {live.drops > 0 && (
              <Link href="/browse?cat=food">
                {live.drops} food drop{live.drops > 1 ? "s" : ""} in your hostel
              </Link>
            )}
          </p>
        )}
      </div>

      {items.length >= 3 && (
        <div className="win" aria-label="Just listed">
          {items.slice(0, 5).map((l, i) => (
            <Link key={l.id} href={`/item/${l.id}`} className={`win-tile t${i}`} aria-label={`${l.title}, ${priceLabel(l)}, pickup at ${l.pickupHostel}`}>
              <span className="win-ph">
                {l.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- listing photos come from storage at any size
                  <img src={l.photo.url} alt="" className={l.photo.fit === "cover" ? "cover" : ""} loading={i < 2 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} />
                ) : null}
              </span>
              <span className="win-cap">
                <span className="win-t">{l.title}</span>
                <span className="win-m">
                  <b className="mono">{priceLabel(l)}</b>
                  <span className="ptag">{l.pickupHostel}</span>
                </span>
              </span>
            </Link>
          ))}
          <span className="win-note mono" aria-hidden="true">
            Just listed
          </span>
        </div>
      )}
    </section>
  );
}

export function AskBand({ topRequest, openRequests, pendingRatings }: { topRequest: { text: string; votes: number } | null; openRequests: number; pendingRatings: number }) {
  const { viewer, openAuth } = useApp();
  const gate = (reason: string, href: string) => (e: React.MouseEvent) => {
    if (!viewer) {
      e.preventDefault();
      openAuth({ reason, next: href });
    }
  };
  return (
    <section className="sec askband" aria-label="Sell or ask">
      <Link className="ask" href="/sell" onClick={gate("Sign in to list something on i-bay", "/sell")}>
        <span className="ask-k">Moving out?</span>
        <b>Sell or rent it out in a minute</b>
        <span className="muted sm">{topRequest ? `Wanted right now: “${topRequest.text}”, ${topRequest.votes} ${topRequest.votes === 1 ? "person" : "people"}` : "People in your hostel are looking."}</span>
        <span className="ask-go">
          List an item <Icon name="arrow" className="icon i16" />
        </span>
      </Link>
      {pendingRatings > 0 ? (
        <Link className="ask" href="/deals">
          <span className="ask-k">Your turn</span>
          <b>
            Rate {pendingRatings} finished deal{pendingRatings > 1 ? "s" : ""}
          </b>
          <span className="muted sm">Ratings build your Feather score and help others trust you.</span>
          <span className="ask-go">
            Rate now <Icon name="arrow" className="icon i16" />
          </span>
        </Link>
      ) : (
        <Link className="ask" href="/requests?new=1" onClick={gate("Sign in to post a request", "/requests?new=1")}>
          <span className="ask-k">Can&apos;t find it?</span>
          <b>Post “I am looking for a…”</b>
          <span className="muted sm">
            {openRequests} open request{openRequests === 1 ? "" : "s"}. People reply with photos and prices.
          </span>
          <span className="ask-go">
            Post a request <Icon name="arrow" className="icon i16" />
          </span>
        </Link>
      )}
    </section>
  );
}
