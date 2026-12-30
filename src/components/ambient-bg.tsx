/**
 * FEATURE: Ambient background (both themes)
 * WHAT: A fixed layer behind every shop page: three soft pools of light in the
 *       brand teal and a warm amber that drift very slowly, plus a fine paper
 *       grain. Cards and panels keep their solid surfaces, so text contrast
 *       never depends on it.
 * COST: pure CSS. The pools are pre-softened radial gradients moved only with
 *       transform (no blur filter, no JS, no layout work), so it stays on the
 *       compositor. Browsers pause CSS animations in hidden tabs.
 * MOTION: under prefers-reduced-motion the pools hold still.
 */
export function AmbientBg() {
  return (
    <div className="ambient" aria-hidden="true">
      <i className="a1" />
      <i className="a2" />
      <i className="a3" />
      <span className="grain" />
    </div>
  );
}
