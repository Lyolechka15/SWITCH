"use client";

import type { ReactNode } from "react";
import { useScrollReveal } from "./useScrollReveal";

export function DirectionGrid({ children }: { children: ReactNode }) {
  const { grid, motion } = useScrollReveal();

  return <div ref={grid} className="directions-grid" data-motion={motion}>{children}</div>;
}
