"use client";

import { domAnimation, LazyMotion, MotionConfig } from "framer-motion";
import { useSyncExternalStore } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onStoreChange: () => void) {
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

/**
 * Do not pass `reducedMotion="user"`: Framer reads matchMedia during render, so
 * the server HTML (`initial`) and the first client paint (`animate`) diverge
 * when the OS prefers reduced motion, and hydration fails.
 *
 * `useSyncExternalStore` keeps SSR + hydration on "never", then updates to
 * "always" after mount if the user requested reduced motion.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion={prefersReducedMotion ? "always" : "never"}>{children}</MotionConfig>
    </LazyMotion>
  );
}
