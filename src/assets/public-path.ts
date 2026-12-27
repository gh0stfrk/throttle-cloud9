/**
 * Resolves a file in public/ against the site's base path (Vite's BASE_URL).
 *
 * Sponsor configs write paths from the site root ("/sponsors/x.png"). Served from a
 * subfolder, such as GitHub Pages at /throttle-cloud9/, those would miss, so a leading
 * "/" is swapped for the base. Full URLs and data URLs are left alone.
 */
export function resolvePublicPath(path: string, base: string): string {
  if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(path)) return path;
  const root = base.endsWith('/') ? base : `${base}/`;
  return root + path.replace(/^\.?\/+/, '');
}
