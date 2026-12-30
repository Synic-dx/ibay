"use client";
/**
 * FEATURE: Bag (cart) and recently viewed
 * WHAT: A client-side bag of items to buy, kept in localStorage so it survives
 *       reloads and works for guests too. Each line keeps a small snapshot of
 *       the listing (title, price, photo, seller, pickup) so the bag renders
 *       instantly; /bag re-checks every line against the database before
 *       checkout, so a stale snapshot can never be bought at an old price.
 * WHY client-side: nothing is charged online. Checkout only sends one handover
 *       request per item (see features/bag/actions.ts), so there is no order
 *       table to keep in sync.
 * ALSO: a "recently viewed" list (last 12 items opened) for the home page.
 */
import { createContext, use, useCallback, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { ListingCard } from "@/features/listings/types";

export type BagLine = {
  id: string;
  title: string;
  price: number;
  mrp: number | null;
  photo: string | null;
  photoFit: "contain" | "cover";
  sellerId: string;
  sellerName: string;
  sellerColor: string;
  sellerAvatar: string | null;
  pickupHostel: string;
  pickupSlots: string[];
  addedAt: number;
};

export type RecentItem = { id: string; title: string; price: number; mode: ListingCard["mode"]; photo: string | null; photoFit: "contain" | "cover"; at: number };

const BAG_KEY = "ibay:bag:v1";
const RECENT_KEY = "ibay:recent:v1";
/** One person can't realistically pick up more than this in one go. */
export const BAG_LIMIT = 20;

/** Only plain sales can go in the bag: rentals need dates, auctions need bids, drops are instant. */
export function canBag(l: Pick<ListingCard, "mode" | "status">) {
  return l.mode === "sell" && l.status === "active";
}

export function toLine(l: ListingCard): BagLine {
  return {
    id: l.id,
    title: l.title,
    price: l.price,
    mrp: l.mrp,
    photo: l.photo?.url ?? null,
    photoFit: l.photo?.fit ?? "contain",
    sellerId: l.seller.id,
    sellerName: l.seller.name,
    sellerColor: l.seller.avatarColor,
    sellerAvatar: l.seller.avatarUrl,
    pickupHostel: l.pickupHostel,
    pickupSlots: l.pickupSlots ?? [],
    addedAt: Date.now(),
  };
}

type Ctx = {
  ready: boolean;
  lines: BagLine[];
  count: number;
  total: number;
  has: (id: string) => boolean;
  add: (l: ListingCard) => "added" | "full" | "exists";
  remove: (id: string) => void;
  /** Replaces a line's price/title with fresh values from the server. */
  patch: (id: string, p: Partial<BagLine>) => void;
  clear: (ids?: string[]) => void;
  recent: RecentItem[];
  pushRecent: (l: ListingCard) => void;
  clearRecent: () => void;
};

const BagCtx = createContext<Ctx | null>(null);

/**
 * A tiny localStorage store for useSyncExternalStore. The parsed array is
 * cached per raw string, so getSnapshot returns the same object until the
 * stored value really changes (React requires a stable snapshot).
 */
const EMPTY: never[] = [];
function lsStore<T>(key: string) {
  let raw: string | null = null;
  let val: T[] = EMPTY;
  const listeners = new Set<() => void>();
  const get = (): T[] => {
    let r: string | null = null;
    try {
      r = localStorage.getItem(key);
    } catch {}
    if (r !== raw) {
      raw = r;
      try {
        const v = r ? JSON.parse(r) : [];
        val = Array.isArray(v) ? v : EMPTY;
      } catch {
        val = EMPTY;
      }
    }
    return val;
  };
  const set = (next: T[]) => {
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    } catch {}
    listeners.forEach((l) => l());
  };
  const subscribe = (cb: () => void) => {
    listeners.add(cb);
    // Other tabs: the storage event only fires there, which is exactly what we want.
    const onStorage = (e: StorageEvent) => e.key === key && cb();
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(cb);
      window.removeEventListener("storage", onStorage);
    };
  };
  return { get, set, subscribe, server: (): T[] => EMPTY };
}

const bagStore = lsStore<BagLine>(BAG_KEY);
const recentStore = lsStore<RecentItem>(RECENT_KEY);
const read = <T,>(store: { get: () => T[] }) => store.get();

export function BagProvider({ children }: { children: ReactNode }) {
  // The server (and hydration) sees an empty bag; the browser's real one
  // arrives right after, without a mismatch.
  const lines = useSyncExternalStore(bagStore.subscribe, bagStore.get, bagStore.server);
  const recent = useSyncExternalStore(recentStore.subscribe, recentStore.get, recentStore.server);
  const ready = useHydrated();

  const save = useCallback((next: BagLine[]) => bagStore.set(next), []);

  const add = useCallback(
    (l: ListingCard) => {
      const cur = read(bagStore);
      if (cur.some((x) => x.id === l.id)) return "exists" as const;
      if (cur.length >= BAG_LIMIT) return "full" as const;
      save([...cur, toLine(l)]);
      return "added" as const;
    },
    [save],
  );

  const remove = useCallback((id: string) => save(read(bagStore).filter((x) => x.id !== id)), [save]);

  const patch = useCallback(
    (id: string, p: Partial<BagLine>) => save(read(bagStore).map((x) => (x.id === id ? { ...x, ...p } : x))),
    [save],
  );

  const clear = useCallback(
    (ids?: string[]) => save(ids ? read(bagStore).filter((x) => !ids.includes(x.id)) : []),
    [save],
  );

  const pushRecent = useCallback((l: ListingCard) => {
    const item: RecentItem = { id: l.id, title: l.title, price: l.price, mode: l.mode, photo: l.photo?.url ?? null, photoFit: l.photo?.fit ?? "contain", at: Date.now() };
    recentStore.set([item, ...read(recentStore).filter((x) => x.id !== l.id)].slice(0, 12));
  }, []);

  const clearRecent = useCallback(() => recentStore.set([]), []);

  const value = useMemo<Ctx>(() => {
    const ids = new Set(lines.map((l) => l.id));
    return {
      ready,
      lines,
      count: lines.length,
      total: lines.reduce((s, l) => s + l.price, 0),
      has: (id) => ids.has(id),
      add,
      remove,
      patch,
      clear,
      recent,
      pushRecent,
      clearRecent,
    };
  }, [ready, lines, add, remove, patch, clear, recent, pushRecent, clearRecent]);

  return <BagCtx value={value}>{children}</BagCtx>;
}

export function useBag(): Ctx {
  const c = use(BagCtx);
  if (!c) throw new Error("useBag must be used inside <BagProvider>");
  return c;
}

const noop = () => () => {};
/**
 * False during server render and hydration, true afterwards. Anything that
 * shows bag state (counts, "in bag" ticks) waits for it, because the server
 * can't know what is in this browser's localStorage.
 */
export function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}
