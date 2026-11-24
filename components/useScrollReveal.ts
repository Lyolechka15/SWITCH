"use client";

import { useEffect, useRef, useState } from "react";

export function useScrollReveal() {
  const grid = useRef<HTMLDivElement>(null);
  const [motion, setMotion] = useState<"ready" | "waiting" | "running">("ready");

  useEffect(() => {
    const element = grid.current;
    if (!element || !("IntersectionObserver" in window)
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    setMotion("waiting");
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.12) return;
      setMotion("running");
      observer.disconnect();
    }, { threshold: 0.12 });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { grid, motion };
}
