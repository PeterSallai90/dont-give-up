import { defineConfig } from "vite";
import { devStubEnabled } from "./tools/build-flags";

// base "./" keeps every asset path relative, so the same build runs from the
// GitHub Pages root, from a pull request preview folder and inside Capacitor.
export default defineConfig(({ command }) => ({
  base: "./",
  build: { target: "es2022", sourcemap: true },
  define: { __DEV_STUB__: JSON.stringify(devStubEnabled(command, process.env)) },
}));
