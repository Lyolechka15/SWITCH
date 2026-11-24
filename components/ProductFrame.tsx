import type { ReactNode } from "react";
import { AppShell } from "./AppShell";

export function ProductFrame({ title, kicker, children, className = "" }: {
  title: string; kicker: string; children: ReactNode; className?: string;
}) {
  return (
    <AppShell>
      <main className={`product-page ${className}`.trim()}>
        <header className="page-title">
          <p className="eyebrow"><span/>{kicker}</p>
          <h1>{title}</h1>
        </header>
        {children}
      </main>
    </AppShell>
  );
}
