import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  root: "app",
  envDir: "..",
  server: {
    fs: {
      deny: [
        "**/Timeline.json",
        "**/*.mp4",
        "**/.private/**",
        "**/.git/**",
        "**/.env*",
      ],
    },
  },
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rollupOptions: {
      input: ["index", "404", "privacy/index", "terms/index"].map((page) =>
        fileURLToPath(new URL("./app/" + page + ".html", import.meta.url)),
      ),
    },
  },
});
