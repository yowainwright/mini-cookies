/// <reference types="vite/client" />

declare module "*.md" {
  import type { ComponentType, ElementType } from "react";
  const Markdown: ComponentType<{ components?: Record<string, ElementType> }>;
  export default Markdown;
}
