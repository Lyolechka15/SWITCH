import type { AnchorHTMLAttributes, ReactNode } from "react";

import { siteHref } from "./siteRoutes";

type SiteLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  children: ReactNode;
};

export function SiteLink({ href, children, ...props }: SiteLinkProps) {
  return <a href={siteHref(href, import.meta.env.BASE_URL)} {...props}>{children}</a>;
}
