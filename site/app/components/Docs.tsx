import { Highlight, themes, type RenderProps, type Token } from "prism-react-renderer";
import type { ComponentPropsWithoutRef } from "react";
import Readme from "../../../README.md";

type LineProps = { line: Token[]; getTokenProps: RenderProps["getTokenProps"] };

const components = { code: Code, pre: Pre };

export function Docs() {
  return (
    <div className="mc__container mc__container--docs">
      <Readme components={components} />
    </div>
  );
}

function Code({ children, className = "" }: ComponentPropsWithoutRef<"code">) {
  if (!className) return <code>{children}</code>;
  const language = className.replace("language-", "");
  const code = String(children).trimEnd();
  return (
    <Highlight code={code} language={language} theme={themes.github}>
      {HighlightedCode}
    </Highlight>
  );
}

function Pre({ children }: ComponentPropsWithoutRef<"pre">) {
  return <>{children}</>;
}

function HighlightedCode({ className, style, tokens, getLineProps, getTokenProps }: RenderProps) {
  return (
    <pre className={className} style={style}>
      {tokens.map((line, index) => {
        const props = getLineProps({ line });
        return (
          <div key={index} {...props}>
            <HighlightedLine line={line} getTokenProps={getTokenProps} />
          </div>
        );
      })}
    </pre>
  );
}

function HighlightedLine({ line, getTokenProps }: LineProps) {
  return line.map((token, index) => {
    const props = getTokenProps({ token });
    return <span key={index} {...props} />;
  });
}
