/**
 * R5-gsap-motion unit locks: every scene fires its tween with the
 * DESIGN.md:79-94 parameters, and the whole suite skips under
 * prefers-reduced-motion (mock switch and matchMedia paths).
 */
import { beforeEach, expect, test, vi } from "vitest";

const g = vi.hoisted(() => ({
  from: vi.fn(),
  to: vi.fn(),
  fromTo: vi.fn(),
  kill: vi.fn(),
}));

vi.mock("gsap", () => ({
  default: { from: g.from, to: g.to, fromTo: g.fromTo },
}));

import {
  countUp,
  dotsIn,
  enter,
  killSpins,
  metersIn,
  modalIn,
  motionEnabled,
  popoverIn,
  setMotionEnabled,
  spin,
  themeFade,
  toastIn,
  toastOut,
} from "./motion";

function dom(html: string): HTMLElement {
  const wrap = document.createElement("div");
  wrap.innerHTML = html;
  return wrap;
}

beforeEach(() => {
  vi.clearAllMocks();
  g.to.mockReturnValue({ kill: g.kill });
  setMotionEnabled(true);
});

test("enter staggers [data-enter] with the route cascade and drives the sub-scenes", () => {
  const root = dom(`
    <div data-enter></div><div data-enter></div>
    <div class="dot-col"><span class="dot on"></span><span class="dot on"></span></div>
    <div class="meter"><span class="meter-fill"></span></div>
    <span class="hero-val" data-count="42">42</span>
  `);
  enter(root);

  type TweenCall = [unknown, Record<string, unknown>];
  const findFrom = (match: (args: TweenCall) => boolean): TweenCall => {
    const hit = (g.from.mock.calls as unknown as TweenCall[]).find(match);
    expect(hit, "scene tween not created").toBeTruthy();
    return hit as TweenCall;
  };
  // route entrance (DESIGN.md:79)
  const entrance = findFrom((args) => args[1]?.stagger === 0.055);
  expect(Array.from(entrance[0] as ArrayLike<Element>)).toEqual(
    Array.from(root.querySelectorAll("[data-enter]")),
  );
  expect(entrance[1]).toEqual({
    y: 14,
    autoAlpha: 0,
    duration: 0.5,
    ease: "power3.out",
    stagger: 0.055,
    clearProps: "transform,opacity,visibility",
  });
  // dots light bottom-up per column (DESIGN.md:80)
  const dots = findFrom(
    (args) =>
      (args[1]?.stagger as { from?: string } | undefined)?.from === "end",
  );
  expect(Array.from(dots[0] as ArrayLike<Element>)).toEqual(
    Array.from(root.querySelectorAll(".dot.on")),
  );
  expect(dots[1]).toMatchObject({
    scale: 0.1,
    duration: 0.4,
    ease: "power3.out",
    stagger: { each: 0.025, from: "end" },
  });
  // meters grow scaleX 0 → 1 (DESIGN.md:81)
  const meters = findFrom((args) => args[1]?.scaleX === 0);
  expect(Array.from(meters[0] as ArrayLike<Element>)).toEqual(
    Array.from(root.querySelectorAll(".meter > span")),
  );
  expect(meters[1]).toMatchObject({
    scaleX: 0,
    duration: 0.65,
    ease: "power3.out",
    stagger: 0.045,
    clearProps: "transform",
  });
  // big numbers count up (DESIGN.md:82)
  expect(g.to).toHaveBeenCalledWith(
    expect.objectContaining({ v: 0 }),
    expect.objectContaining({ v: 42, duration: 0.7, ease: "power3.out" }),
  );
  const call = g.to.mock.calls.find(
    (args) => (args[1] as { v?: unknown } | undefined)?.v === 42,
  );
  (
    (call?.[1] as { onComplete?: () => void } | undefined)?.onComplete ??
    (() => {})
  )();
  expect(root.querySelector("[data-count]")?.textContent).toBe("42");
});

test("dots cascade between columns with the documented delays", () => {
  const root = dom(`
    <div class="dot-col"><span class="dot on"></span></div>
    <div class="dot-col"><span class="dot on"></span></div>
  `);
  dotsIn(root);
  const delays = g.from.mock.calls
    .map((args) => args[1]?.delay)
    .filter((value) => typeof value === "number")
    .sort((a, b) => a - b);
  expect(delays[0]).toBeCloseTo(0.08);
  expect(delays[1]).toBeCloseTo(0.17);
});

test("popoverIn scales from the trigger (transform-origin computed)", () => {
  const pop = dom('<div class="popover"></div>').firstElementChild;
  const trigger = dom("<button></button>").firstElementChild;
  trigger!.getBoundingClientRect = () =>
    ({
      left: 100,
      top: 0,
      width: 20,
      height: 10,
      bottom: 10,
      right: 120,
      x: 100,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
  pop!.getBoundingClientRect = () =>
    ({
      left: 50,
      top: 20,
      width: 200,
      height: 100,
      bottom: 120,
      right: 250,
      x: 50,
      y: 20,
      toJSON: () => ({}),
    }) as DOMRect;
  popoverIn(pop, trigger);
  expect(g.from).toHaveBeenCalledWith(pop, {
    scale: 0.9,
    autoAlpha: 0,
    duration: 0.24,
    ease: "power3.out",
    transformOrigin: "60px 0px",
    clearProps: "transform,opacity,visibility",
  });
});

test("modalIn fades the scrim and scales the dialog", () => {
  const scrim = dom('<div class="modal-scrim"></div>').firstElementChild;
  const card = dom('<div class="modal-card"></div>').firstElementChild;
  modalIn(scrim, card);
  expect(g.from).toHaveBeenCalledWith(
    scrim,
    expect.objectContaining({ autoAlpha: 0, duration: 0.2 }),
  );
  expect(g.from).toHaveBeenCalledWith(
    card,
    expect.objectContaining({ scale: 0.94, y: 10, duration: 0.28 }),
  );
});

test("toast slides up in and fades out with a completion callback", () => {
  const entry = dom('<div class="toast"></div>').firstElementChild;
  toastIn(entry);
  expect(g.from).toHaveBeenCalledWith(
    entry,
    expect.objectContaining({ y: 16, autoAlpha: 0, duration: 0.3 }),
  );
  const done = vi.fn();
  toastOut(entry, done);
  expect(g.to).toHaveBeenCalledWith(
    entry,
    expect.objectContaining({ y: 8, autoAlpha: 0, duration: 0.2 }),
  );
  const call = g.to.mock.calls.find((args) => args[0] === entry);
  (
    (call?.[1] as { onComplete?: () => void } | undefined)?.onComplete ??
    (() => {})
  )();
  expect(done).toHaveBeenCalled();
});

test("spin rotates the glyph and kills the previous tween first", () => {
  const glyph = dom("<svg></svg>").firstElementChild;
  spin(glyph);
  const first = g.to.mock.results[0].value;
  expect(g.to).toHaveBeenCalledWith(
    glyph,
    expect.objectContaining({
      rotation: 360,
      repeat: -1,
      duration: 0.8,
      ease: "none",
    }),
  );
  // re-spin must kill the old tween before starting a new one
  spin(glyph);
  expect(first.kill).toHaveBeenCalled();
  killSpins();
});

test("themeFade fades the real #root shell and skips without it", () => {
  // regression: the fallback targeted #app while the app mounts on #root —
  // the production call (no args) silently no-oped
  document.body.innerHTML = '<div id="root"></div>';
  const root = document.getElementById("root");
  themeFade();
  expect(g.fromTo).toHaveBeenCalledWith(
    root,
    { opacity: 0.55 },
    expect.objectContaining({ opacity: 1 }),
  );
  g.fromTo.mockClear();
  document.body.innerHTML = "";
  themeFade();
  expect(g.fromTo).not.toHaveBeenCalled();
});

test("themeFade cross-fades the app shell", () => {
  const app = dom('<div id="app"></div>').firstElementChild;
  themeFade(app);
  expect(g.fromTo).toHaveBeenCalledWith(
    app,
    { opacity: 0.55 },
    expect.objectContaining({ opacity: 1, duration: 0.35 }),
  );
});

test("every scene is skipped under the reduced-motion switch", () => {
  setMotionEnabled(false);
  expect(motionEnabled()).toBe(false);
  const root = dom(
    '<div data-enter><div class="dot-col"><span class="dot on"></span></div><div class="meter"><span></span></div><span data-count="4"></span></div>',
  );
  enter(root);
  dotsIn(root);
  metersIn(root);
  countUp(root);
  popoverIn(root);
  modalIn(root, root);
  toastIn(root);
  toastOut(root);
  spin(root);
  themeFade(root);
  expect(g.from).not.toHaveBeenCalled();
  expect(g.to).not.toHaveBeenCalled();
  expect(g.fromTo).not.toHaveBeenCalled();
});

test("prefers-reduced-motion: reduce disables the suite via matchMedia", () => {
  setMotionEnabled(null);
  const original = window.matchMedia;
  window.matchMedia = ((query: string) =>
    ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    }) as MediaQueryList) as typeof window.matchMedia;
  expect(motionEnabled()).toBe(false);
  enter(dom("<div data-enter></div>"));
  expect(g.from).not.toHaveBeenCalled();
  window.matchMedia = original;
});
