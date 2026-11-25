import type { Metadata } from "next";
import { MessengerProvider } from "../components/MessengerState";
import { AuthProvider } from "../components/AuthState";
import { siteHref } from "../components/siteRoutes";
import "./globals.css";
import "./v02.css";
import "./v03.css";
import "./v04.css";
import "./features.css";

export const dynamic = "force-static";

const favicon = siteHref("/favicon.svg", import.meta.env.BASE_URL);

export const metadata: Metadata = {
  title: "SWITCH — платформа взаимного обучения",
  description: "Учитесь, делитесь знаниями и развивайте навыки вместе со SWITCH.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: favicon,
    shortcut: favicon,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="antialiased"><AuthProvider><MessengerProvider>{children}</MessengerProvider></AuthProvider></body>
    </html>
  );
}
