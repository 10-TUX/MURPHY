declare module "react-syntax-highlighter/dist/esm/prism" {
  import type { ComponentType, CSSProperties } from "react";

  export interface SyntaxHighlighterProps {
    language?: string;
    style?: Record<string, CSSProperties>;
    PreTag?: "div" | "pre";
    showLineNumbers?: boolean;
    wrapLines?: boolean;
    lineProps?: (lineNumber: number) => Record<string, unknown>;
    customStyle?: CSSProperties;
    codeTagProps?: Record<string, unknown>;
    children: string;
  }

  const Prism: ComponentType<SyntaxHighlighterProps>;
  export default Prism;
}

declare module "react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus" {
  import type { CSSProperties } from "react";

  const vscDarkPlus: Record<string, CSSProperties>;
  export default vscDarkPlus;
}
