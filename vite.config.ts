import { defineConfig } from "vite";
import { appVersion, buildInputs, devStubEnabled } from "./tools/build-flags";

// base "./" keeps every asset path relative, so the same build runs from the
// GitHub Pages root, from a pull request preview folder and inside Capacitor.
export default defineConfig(({ command }) => {
  const devStub = devStubEnabled(command, process.env);
  const input = buildInputs(devStub);
  return {
    base: "./",
    build: {
      target: "es2022",
      sourcemap: true,
      ...(input ? { rolldownOptions: { input } } : {}),
    },
    define: {
      __DEV_STUB__: JSON.stringify(devStub),
      __APP_VERSION__: JSON.stringify(appVersion()),
    },
  };
});
