import { fileURLToPath } from "node:url";
import mdx from "@mdx-js/rollup";
import react from "@vitejs/plugin-react";
import gfm from "remark-gfm";
import slug from "rehype-slug";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL("./", import.meta.url));
const outDir = fileURLToPath(new URL("./dist/", import.meta.url));
const markdown = mdx({
  format: "md",
  remarkPlugins: [gfm],
  rehypePlugins: [slug],
});

export default defineConfig({
  root,
  base: "/mini-cookies/",
  plugins: [markdown, react()],
  build: { outDir, emptyOutDir: true },
});
