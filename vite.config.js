import { defineConfig } from "vite";
export default defineConfig({
  root: "app",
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
  build: { outDir: "../dist", emptyOutDir: true },
});
