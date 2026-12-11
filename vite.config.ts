import { defineConfig } from "vite";

export default defineConfig({
  // Relative paths work on a project subpath (GitHub Pages) and local preview.
  base: "./",
  build: { sourcemap: false },
});
