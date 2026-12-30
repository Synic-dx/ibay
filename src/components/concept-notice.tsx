"use client";
/**
 * FEATURE: Concept notice
 * WHAT: a short popup on opening i-bay that says this is a group project and not a
 *       real marketplace, so nobody tries to buy a showcase listing.
 * HOW: shows once per browser session (sessionStorage), then stays out of the way.
 *      It opens after the page has painted, so it never delays the first view.
 */
import { useEffect, useState } from "react";
import { Sheet } from "@/components/ui/sheet";

const KEY = "ibay-concept-seen";

export function ConceptNotice() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(KEY)) return;
    } catch {
      // WHY: storage can be blocked (private mode). Showing the notice again is fine.
    }
    const t = setTimeout(() => setOpen(true), 500);
    return () => clearTimeout(t);
  }, []);

  const change = (next: boolean) => {
    setOpen(next);
    if (next) return;
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {}
  };

  return (
    <Sheet open={open} onOpenChange={change} title="This is a concept project" description="About this website">
      <div className="concept-notice">
        <p>i-bay was developed for an IT group project at IIM Indore. It is fully functional, but it is not a real business or platform.</p>
        <p>All the entries here are for showcase only.</p>
        <button type="button" className="btn" onClick={() => change(false)}>
          Okay, got it
        </button>
      </div>
    </Sheet>
  );
}
