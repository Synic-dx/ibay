"use client";
/**
 * FEATURE: Ambient background, "peacock feather sheen" (both themes)
 * WHAT: One WebGL canvas behind every shop page. A domain-warped flow field is
 *       coloured like a peacock feather: the brand teal, a deep blue-green and
 *       the warm gold of the feather's eye, with faint iridescent bands that
 *       drift slowly. The light leans gently toward the pointer, and the
 *       palette crossfades when the theme changes. Cards and panels keep solid
 *       surfaces, so text contrast never depends on it.
 * WHY a shader: the mascot is a peacock, and a moving sheen is the one thing
 *       CSS gradients can't do. It is the canvas's only job.
 * COST: rendered at half resolution (the field is soft, so it reads the same),
 *       device pixel ratio capped, at most 40 fps, paused when the tab is
 *       hidden. No per-frame allocation.
 * FALLBACKS: the CSS light pools underneath stay visible until the first frame
 *       is drawn, and remain the background when WebGL is missing or the
 *       context is lost. Under prefers-reduced-motion one still frame is drawn.
 * CLEANUP: animation frame, observers, listeners, buffers, shaders, program.
 */
import { useEffect, useRef } from "react";

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uAmt;
uniform vec3 uBg, uTeal, uDeep, uGold;

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0., a = .5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++){ v += a*noise(p); p = m*p; a *= .5; }
  return v;
}

void main(){
  vec2 p = (gl_FragCoord.xy - .5*uRes) / min(uRes.x, uRes.y);
  float t = uTime * .05;
  // The pointer bends the field a little, like light moving across a feather.
  vec2 pm = p + (uMouse - p) * .08;

  vec2 q = vec2(fbm(pm*1.1 + vec2(0., t)), fbm(pm*1.1 + vec2(5.2, 1.3) - t));
  vec2 r = vec2(fbm(pm*1.4 + 2.2*q + vec2(1.7, 9.2) + t*1.4), fbm(pm*1.4 + 2.2*q + vec2(8.3, 2.8) - t*1.1));
  float f = fbm(pm*1.2 + 2.6*r);

  vec3 col = uBg;
  col = mix(col, uDeep, smoothstep(.25, .85, length(q)) * .85);
  col = mix(col, uTeal, smoothstep(.38, .92, f));
  col = mix(col, uGold, smoothstep(.58, .95, r.y) * smoothstep(.3, .8, f) * .75);

  // Iridescent barbs: thin bands that follow the flow.
  float bands = .5 + .5*sin(f*22. + r.x*6. - uTime*.12);
  col += mix(uTeal, uGold, r.x) * pow(bands, 6.) * .16 * smoothstep(.35, .9, f);

  // A soft light where the pointer is.
  float d = length(p - uMouse);
  col = mix(col, mix(uTeal, uGold, .35), exp(-d*d*4.) * .22);

  // Keep it calm: blend toward the page colour, strongest at the edges.
  float edge = smoothstep(1.25, .25, length(p * vec2(.8, 1.)));
  col = mix(uBg, col, uAmt * (.55 + .45*edge));

  // Fine grain so the light reads as falling on a surface.
  col += (hash(gl_FragCoord.xy + fract(uTime*.5)*91.) - .5) * .035;
  gl_FragColor = vec4(col, 1.);
}`;

type Palette = { bg: number[]; teal: number[]; deep: number[]; gold: number[]; amt: number };
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const LIGHT: Palette = { bg: hex("#F6F4EF"), teal: hex("#3FA2AA"), deep: hex("#A9CBD6"), gold: hex("#E9AE5A"), amt: 0.85 };
const DARK: Palette = { bg: hex("#161513"), teal: hex("#1B8792"), deep: hex("#123E5C"), gold: hex("#A86E2A"), amt: 1 };

const SCALE = 0.5; // render at half the CSS size
const FRAME_MS = 1000 / 40;

export function AmbientBg() {
  const wrap = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = cvs.current;
    const root = wrap.current;
    if (!canvas || !root) return;
    const gl = canvas.getContext("webgl", { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: "low-power", preserveDrawingBuffer: false });
    if (!gl) return; // CSS pools stay as the background

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");

    // ---- program ----
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT);
    const fs = sh(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const uRes = u("uRes"), uTime = u("uTime"), uMouse = u("uMouse"), uAmt = u("uAmt");
    const uBg = u("uBg"), uTeal = u("uTeal"), uDeep = u("uDeep"), uGold = u("uGold");

    // ---- state (mutated in place, nothing allocated per frame) ----
    const isDark = () => document.documentElement.dataset.theme === "dark";
    const cur: Palette = structuredClone(isDark() ? DARK : LIGHT);
    let target = isDark() ? DARK : LIGHT;
    const mouse = [0.35, 0.15];
    const goal = [0.35, 0.15];
    let w = 1, h = 1, raf = 0, last = 0, start = performance.now(), shown = false, lost = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = Math.max(1, Math.round(window.innerWidth * dpr * SCALE));
      h = Math.max(1, Math.round(window.innerHeight * dpr * SCALE));
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    };

    const lerpArr = (a: number[], b: number[], k: number) => {
      for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * k;
    };

    const draw = (now: number) => {
      // Ease the palette toward the theme, and the light toward the pointer.
      lerpArr(cur.bg, target.bg, 0.08);
      lerpArr(cur.teal, target.teal, 0.08);
      lerpArr(cur.deep, target.deep, 0.08);
      lerpArr(cur.gold, target.gold, 0.08);
      cur.amt += (target.amt - cur.amt) * 0.08;
      mouse[0] += (goal[0] - mouse[0]) * 0.04;
      mouse[1] += (goal[1] - mouse[1]) * 0.04;
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, (now - start) / 1000);
      gl.uniform2f(uMouse, mouse[0], mouse[1]);
      gl.uniform1f(uAmt, cur.amt);
      gl.uniform3f(uBg, cur.bg[0], cur.bg[1], cur.bg[2]);
      gl.uniform3f(uTeal, cur.teal[0], cur.teal[1], cur.teal[2]);
      gl.uniform3f(uDeep, cur.deep[0], cur.deep[1], cur.deep[2]);
      gl.uniform3f(uGold, cur.gold[0], cur.gold[1], cur.gold[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!shown) {
        shown = true;
        root.classList.add("gl-on");
      }
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < FRAME_MS) return;
      last = now;
      draw(now);
    };

    const run = () => {
      cancelAnimationFrame(raf);
      if (lost || document.hidden) return;
      if (reduce.matches) {
        // One still frame, with the palette already settled.
        Object.assign(cur, structuredClone(target));
        draw(start + 20000);
        return;
      }
      raf = requestAnimationFrame(loop);
    };

    // ---- events ----
    let pending = false;
    const onMove = (e: PointerEvent) => {
      if (pending) return; // throttle to one update per frame
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        const m = Math.min(window.innerWidth, window.innerHeight);
        goal[0] = (e.clientX - window.innerWidth / 2) / m;
        goal[1] = (window.innerHeight / 2 - e.clientY) / m;
      });
    };
    const onLeave = () => {
      goal[0] = 0.35;
      goal[1] = 0.15;
    };
    const onResize = () => {
      resize();
      if (reduce.matches) run();
    };
    const onVis = () => run();
    const themeObs = new MutationObserver(() => {
      target = isDark() ? DARK : LIGHT;
      if (reduce.matches) run();
    });
    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      cancelAnimationFrame(raf);
      root.classList.remove("gl-on"); // CSS pools take over
    };

    resize();
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVis);
    reduce.addEventListener("change", run);
    canvas.addEventListener("webglcontextlost", onLost);
    if (fine.matches) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      window.addEventListener("blur", onLeave);
    }
    start = performance.now() - 8000; // start mid-flow, not from a flat field
    run();

    return () => {
      cancelAnimationFrame(raf);
      themeObs.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      reduce.removeEventListener("change", run);
      canvas.removeEventListener("webglcontextlost", onLost);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      root.classList.remove("gl-on");
    };
  }, []);

  return (
    <div className="ambient" ref={wrap} aria-hidden="true">
      <i className="a1" />
      <i className="a2" />
      <i className="a3" />
      <span className="grain" />
      <canvas ref={cvs} />
    </div>
  );
}
