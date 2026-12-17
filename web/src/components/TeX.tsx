import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ScrollX } from "./ui/ScrollX";

/**
 * Formula typeset with KaTeX. Only formulas written in this code base are passed in (never data
 * or user input). The MathML copy KaTeX adds is what screen readers announce.
 */
export function TeX({ tex, block = false }: { tex: string; block?: boolean }) {
  const { t } = useTranslation();
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: block,
        throwOnError: false,
        output: "htmlAndMathml",
      }),
    [tex, block],
  );
  return block ? (
    <ScrollX className="py-1 text-ink-1" label={t("a11y.scrollFormula")}>
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </ScrollX>
  ) : (
    <span className="text-ink-1" dangerouslySetInnerHTML={{ __html: html }} />
  );
}
