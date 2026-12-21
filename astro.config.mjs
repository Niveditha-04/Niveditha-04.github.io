import { defineConfig } from "astro/config";

// Single place to change the deployed site URL + base path.
// Targets GitHub Pages at https://niveditha-04.github.io/
export default defineConfig({
  site: "https://niveditha-04.github.io",
  base: "/",
  trailingSlash: "ignore",
});
