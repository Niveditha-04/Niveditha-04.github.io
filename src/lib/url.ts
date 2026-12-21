// Joins a site-relative path onto the configured base path, so every
// internal link keeps working whether base is "/", "/Niveditha-Portfolio", etc.
export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL; // e.g. "/Niveditha-Portfolio/"
  const trimmedBase = base.endsWith("/") ? base.slice(0, -1) : base;
  const trimmedPath = path.startsWith("/") ? path : `/${path}`;
  return `${trimmedBase}${trimmedPath}`;
}
