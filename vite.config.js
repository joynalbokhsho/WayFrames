import { defineConfig } from "vite";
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
  build: { outDir: "../dist", emptyOutDir: true },
});
