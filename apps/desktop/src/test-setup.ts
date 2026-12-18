import "@testing-library/jest-dom/vitest";

// R5: jsdom tests run in reduced-motion mode — the gsap suite no-ops unless a
// test opts in (motion.setMotionEnabled). Other media queries answer as
// before (matches: false).
const realMatchMedia = window.matchMedia?.bind(window);
window.matchMedia = ((query: string) => {
  if (query.includes("prefers-reduced-motion")) {
    return {
      matches: true,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as MediaQueryList;
  }
  return realMatchMedia
    ? realMatchMedia(query)
    : ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      } as MediaQueryList);
}) as typeof window.matchMedia;
