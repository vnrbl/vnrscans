/** Routes belonging to the isolated Admin Studio or Domain Mail workspace. */
export function isAdminLayoutPath(pathname: string): boolean {
  if (!pathname) return false;
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/mail" ||
    pathname.startsWith("/mail/")
  );
}

export function isMailLayoutPath(pathname: string): boolean {
  if (!pathname) return false;
  return pathname === "/mail" || pathname.startsWith("/mail/");
}

/** Routes that use a bare shell (no site navbar/footer). */
export function isReaderLayoutPath(pathname: string): boolean {
  if (!pathname) return false;
  if (pathname.startsWith("/read/")) return true;
  if (pathname.startsWith("/status")) return true;
  // Keep normal site shell (sidenav/navbar) mounted on non-chapter subroutes under /title/:slug
  if (/^\/title\/[^/]+\/(followers|moments)(\/|$)/.test(pathname)) return false;
  // /title/:titleSlug/:chapterSlug
  return /^\/title\/[^/]+\/[^/]+$/.test(pathname);
}

/** Routes that are specifically chapter reading / chapters pages. */
export function isChapterReadingPath(pathname: string): boolean {
  if (!pathname) return false;
  if (/^\/title\/[^/]+\/(followers|moments)(\/|$)/.test(pathname)) return false;
  if (pathname.startsWith("/read/")) return true;
  if (pathname.includes("/chapter")) return true;
  // /title/:titleSlug/:chapterSlug
  return /^\/title\/[^/]+\/[^/]+$/.test(pathname);
}
