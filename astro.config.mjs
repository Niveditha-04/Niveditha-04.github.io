import { defineConfig } from "astro/config";

// Single place to change the deployed site URL + base path.
// Targets GitHub Pages at https://niveditha-04.github.io/
export default defineConfig({
  site: "https://niveditha-04.github.io",
  base: "/",
  trailingSlash: "ignore",
  // Keeps links to the earlier address of one career page working.
  redirects: {
    "/career/cigna-payment-integrity": "/career/cigna-healthcare/",
  },
  // Astro's default inlines a small page's CSS as a literal <style> tag,
  // which the strict CSP then blocks with no way to hash it (its content
  // depends on whatever happens to be small enough on a given build). Every
  // stylesheet stays external instead, so style-src 'self' always covers it.
  build: {
    inlineStylesheets: "never",
  },
});
