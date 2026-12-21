import { defineConfig } from "astro/config";

// Single place to change the deployed site URL + base path.
// Default targets GitHub Pages at https://niveditha-04.github.io/Niveditha-Portfolio
// Switch to a custom domain later by setting base: "/" and updating site.
export default defineConfig({
  site: "https://niveditha-04.github.io",
  base: "/Niveditha-Portfolio",
  trailingSlash: "ignore",
});
