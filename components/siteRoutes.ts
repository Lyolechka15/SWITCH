export function siteHref(path: string, base: string) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#|\?)/i.test(path)) return path;

  const basePath = base.replace(/\/$/, "");
  const route = path.startsWith("/") ? path : `/${path}`;
  return `${basePath}${route}`;
}

export function siteRoute(pathname: string, base: string) {
  const basePath = base.replace(/\/$/, "");
  const route = pathname === basePath || pathname.startsWith(`${basePath}/`)
    ? pathname.slice(basePath.length)
    : pathname;

  return route.replace(/\/$/, "") || "/";
}
