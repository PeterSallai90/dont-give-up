import { defineConfig } from "vite";
import { appVersion, devStubEnabled } from "./tools/build-flags";

// base "./" keeps every asset path relative, so the same build runs from the
// GitHub Pages root, from a pull request preview folder and inside Capacitor.
export default defineConfig(({ command }) => {
  const devStub = devStubEnabled(command, process.env);
  return {
    base: "./",
    build: {
      target: "es2022",
      sourcemap: true,
    },
    define: {
      __DEV_STUB__: JSON.stringify(devStub),
      __APP_VERSION__: JSON.stringify(appVersion()),
    },
  };
});
