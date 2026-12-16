/**
 * R5-gsap-motion — the single motion entry (DESIGN.md:79-94, prototype
 * js/animate.js). Every tween in the app is created here so its lifecycle is
 * centrally managed and the whole suite can be skipped at once under
 * `prefers-reduced-motion: reduce` (consistent with the CSS transition kill).
 *
 * Dependency rationale (AGENTS.md): gsap is a pure front-end animation
 * runtime — no network, file or system access — used to schedule the
 * prototype's motion curves and cascades in one place instead of stacking
 * uncontrolled CSS transitions. No unrelated gsap plugins are imported.
 */
import gsap from "gsap";

let override: boolean | null = null;

/** Test switch: force the suite on/off regardless of the media query. */
export function setMotionEnabled(value: boolean | null): void {
  override = value;
}

/** False under prefers-reduced-motion: reduce — every scene then no-ops. */
export function motionEnabled(): boolean {
  if (override !== null) return override;
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type El = Element | null | undefined;

/**
 * Route / first paint entrance (DESIGN.md:79): [data-enter] rises in with
 * stagger, then the dot matrix lights bottom-to-top per column, meter bars
 * grow from zero and hero numbers count up.
 */
export function enter(root: Element | null | undefined): void {
  if (!root || !motionEnabled()) return;

  const els = root.querySelectorAll("[data-enter]");
  if (els.length) {
    gsap.from(els, {
      y: 14,
      autoAlpha: 0,
      duration: 0.5,
      ease: "power3.out",
      stagger: 0.055,
      clearProps: "transform,opacity,visibility",
    });
  }

  dotsIn(root);
  metersIn(root);
  countUp(root);
}

/** Hero dot columns light up bottom-to-top, columns cascade (DESIGN.md:80). */
export function dotsIn(root: Element | null | undefined): void {
  if (!root || !motionEnabled()) return;
  const cols = root.querySelectorAll(".dot-col");
  cols.forEach((col, index) => {
    const onDots = col.querySelectorAll(".dot.on");
    if (!onDots.length) return;
    gsap.from(onDots, {
      scale: 0.1,
      autoAlpha: 0,
      duration: 0.4,
      ease: "power3.out",
      delay: 0.08 + index * 0.09,
      stagger: { each: 0.025, from: "end" },
      clearProps: "transform,opacity,visibility",
    });
  });
  const labels = root.querySelectorAll(".dot-col-label, .dot-col-val");
  if (labels.length) {
    gsap.from(labels, {
      autoAlpha: 0,
      y: 6,
      duration: 0.4,
      ease: "power2.out",
      delay: 0.35,
      stagger: 0.05,
      clearProps: "transform,opacity,visibility",
    });
  }
}

/**
 * Meter bars grow scaleX 0 → 1 (DESIGN.md:81) — transform only, never a
 * layout property, so nothing reflows while the bar grows.
 */
export function metersIn(root: Element | null | undefined): void {
  if (!root || !motionEnabled()) return;
  const bars = root.querySelectorAll(".meter > span, .segbar > span");
  if (!bars.length) return;
  gsap.from(bars, {
    scaleX: 0,
    duration: 0.65,
    ease: "power3.out",
    stagger: 0.045,
    delay: 0.05,
    clearProps: "transform",
  });
}

/** Big numbers count from 0 to value in 0.7s (DESIGN.md:82). */
export function countUp(root: Element | null | undefined): void {
  if (!root || !motionEnabled()) return;
  root.querySelectorAll("[data-count]").forEach((el) => {
    const target = Number((el as HTMLElement).dataset.count);
    if (!Number.isFinite(target)) return;
    const obj = { v: 0 };
    gsap.to(obj, {
      v: target,
      duration: 0.7,
      ease: "power3.out",
      onUpdate() {
        el.textContent = String(Math.round(obj.v));
      },
      onComplete() {
        el.textContent = String(target);
      },
    });
  });
}

/** Popover scales in from its trigger (DESIGN.md:83). */
export function popoverIn(el: El, trigger?: El): void {
  if (!el || !motionEnabled()) return;
  let origin = "88% 0%";
  if (trigger) {
    const r = trigger.getBoundingClientRect();
    const p = el.getBoundingClientRect();
    const ox = Math.max(0, Math.min(p.width, r.left + r.width / 2 - p.left));
    const oy = Math.max(0, Math.min(p.height, r.bottom - p.top));
    origin = `${ox}px ${oy}px`;
  }
  gsap.from(el, {
    scale: 0.9,
    autoAlpha: 0,
    duration: 0.24,
    ease: "power3.out",
    transformOrigin: origin,
    clearProps: "transform,opacity,visibility",
  });
}

/** Modal: scrim fades in, dialog scales .94 / y 10 → 1 (DESIGN.md:84). */
export function modalIn(scrim: El, dialog: El): void {
  if (!motionEnabled()) return;
  if (scrim) {
    gsap.from(scrim, {
      autoAlpha: 0,
      duration: 0.2,
      ease: "power1.out",
      clearProps: "opacity,visibility",
    });
  }
  if (dialog) {
    gsap.from(dialog, {
      scale: 0.94,
      y: 10,
      autoAlpha: 0,
      duration: 0.28,
      ease: "power3.out",
      clearProps: "transform,opacity,visibility",
    });
  }
}

/** Toast slides up into view (DESIGN.md:85). */
export function toastIn(el: El): void {
  if (!el || !motionEnabled()) return;
  gsap.from(el, {
    y: 16,
    autoAlpha: 0,
    duration: 0.3,
    ease: "power3.out",
    clearProps: "transform,opacity,visibility",
  });
}

/** Toast fades out at the end of its 2.4s life (DESIGN.md:85). */
export function toastOut(el: El, done?: () => void): void {
  if (!el) {
    done?.();
    return;
  }
  if (!motionEnabled()) {
    done?.();
    return;
  }
  gsap.to(el, {
    y: 8,
    autoAlpha: 0,
    duration: 0.2,
    ease: "power1.in",
    onComplete: () => done?.(),
  });
}

/* Refresh glyph spinners, one live tween at a time (DESIGN.md:86). */
const spinners: gsap.core.Tween[] = [];

export function killSpins(): void {
  spinners.forEach((tween) => tween.kill());
  spinners.length = 0;
}

export function spin(el: El): void {
  killSpins();
  if (!el || !motionEnabled()) return;
  const tween = gsap.to(el, {
    rotation: 360,
    repeat: -1,
    duration: 0.8,
    ease: "none",
    transformOrigin: "50% 50%",
  });
  spinners.push(tween);
}

/** Theme cross-fade so light/dark never flashes (DESIGN.md:87). */
export function themeFade(root?: Element | null): void {
  if (!motionEnabled()) return;
  const app = root ?? document.getElementById("root");
  if (!app) return;
  gsap.fromTo(
    app,
    { opacity: 0.55 },
    { opacity: 1, duration: 0.35, ease: "power1.out", clearProps: "opacity" },
  );
}
