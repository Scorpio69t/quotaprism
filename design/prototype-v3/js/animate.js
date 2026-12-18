/* QuotaPrism prototype v3 "Electron Blue" · GSAP motion layer
   Follows Apple fluid-interface principles: motion starts from the current state,
   stays interruptible (overwrite:auto), and honours prefers-reduced-motion. */

const motion = {
  _spinners: [],

  enabled() {
    return typeof gsap !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  },

  /* Route / first-paint entrance: cards rise in with stagger, dot matrix fills,
     meters grow from zero, hero numbers count up. */
  enter(root) {
    if (!root || !this.enabled()) return;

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

    /* Dot-matrix chart columns: each column lights up bottom-to-top, columns cascade. */
    const cols = root.querySelectorAll(".dot-col");
    const dots = root.querySelectorAll(".dot.on");
    if (cols.length) {
      cols.forEach((col, i) => {
        const onDots = col.querySelectorAll(".dot.on");
        if (!onDots.length) return;
        gsap.from(onDots, {
          scale: 0.1,
          autoAlpha: 0,
          duration: 0.4,
          ease: "power3.out",
          delay: 0.08 + i * 0.09,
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
    } else if (dots.length) {
      gsap.from(dots, {
        scale: 0.2,
        autoAlpha: 0,
        duration: 0.32,
        ease: "power2.out",
        stagger: { each: 0.006, from: "start" },
        clearProps: "transform,opacity,visibility",
      });
    }

    const bars = root.querySelectorAll(".meter > span, .segbar > span");
    if (bars.length) {
      gsap.from(bars, {
        scaleX: 0,
        duration: 0.65,
        ease: "power3.out",
        stagger: 0.045,
        delay: 0.05,
        clearProps: "transform",
      });
    }

    this.countUp(root);

    const pop = root.querySelectorAll("[data-pop]");
    if (pop.length) {
      gsap.from(pop, {
        autoAlpha: 0,
        y: 6,
        duration: 0.28,
        ease: "power2.out",
        stagger: 0.04,
        delay: 0.12,
        clearProps: "transform,opacity,visibility",
      });
    }
  },

  /* Lightweight re-animation for in-place data changes (view/sort toggles). */
  reflow(root) {
    if (!root || !this.enabled()) return;
    const dots = root.querySelectorAll(".dot.on");
    if (dots.length) {
      gsap.from(dots, {
        scale: 0.35,
        autoAlpha: 0,
        duration: 0.28,
        ease: "power2.out",
        stagger: { each: 0.004 },
        clearProps: "transform,opacity,visibility",
      });
    }
    const bars = root.querySelectorAll(".meter > span, .segbar > span");
    if (bars.length) {
      gsap.from(bars, {
        scaleX: 0,
        duration: 0.55,
        ease: "power3.out",
        stagger: 0.035,
        clearProps: "transform",
      });
    }
    this.countUp(root);
  },

  countUp(root) {
    root.querySelectorAll("[data-count]").forEach((el) => {
      const target = Number(el.dataset.count);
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
  },

  /* Popover anchored to its trigger (spatial consistency). */
  popoverIn(el, trigger) {
    if (!el || !this.enabled()) return;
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
  },

  modalIn(scrim, dialog) {
    if (!this.enabled()) return;
    if (scrim) {
      gsap.from(scrim, { autoAlpha: 0, duration: 0.2, ease: "power1.out", clearProps: "opacity,visibility" });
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
  },

  toastIn(el) {
    if (!el || !this.enabled()) return;
    gsap.from(el, {
      y: 16,
      autoAlpha: 0,
      duration: 0.3,
      ease: "power3.out",
      clearProps: "transform,opacity,visibility",
    });
  },

  toastOut(el, done) {
    if (!el) {
      done && done();
      return;
    }
    if (!this.enabled()) {
      done && done();
      return;
    }
    gsap.to(el, {
      y: 8,
      autoAlpha: 0,
      duration: 0.2,
      ease: "power1.in",
      onComplete: () => done && done(),
    });
  },

  pulse(el) {
    if (!el || !this.enabled()) return;
    gsap.from(el, {
      scale: 0.92,
      duration: 0.22,
      ease: "power2.out",
      clearProps: "transform",
    });
  },

  /* Spin the refresh glyph while a refresh is in flight. */
  killSpins() {
    this._spinners.forEach((tw) => tw && tw.kill());
    this._spinners = [];
  },

  spin(btn) {
    this.killSpins();
    if (!btn || !this.enabled()) return;
    const glyph = btn.querySelector(".icon");
    if (!glyph) return;
    this._spinners.push(
      gsap.to(glyph, { rotation: 360, repeat: -1, duration: 0.8, ease: "none", transformOrigin: "50% 50%" }),
    );
  },

  /* Gentle cross-fade on theme switches so light/dark never flashes. */
  themeFade() {
    if (!this.enabled()) return;
    const app = document.getElementById("app");
    if (!app) return;
    gsap.fromTo(app, { opacity: 0.55 }, { opacity: 1, duration: 0.35, ease: "power1.out", clearProps: "opacity" });
  },
};
