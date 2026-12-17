import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

/**
 * Horizontal scroll container for wide tables. While its content is wider than the box it
 * becomes a focusable, labelled region, so keyboard users can scroll it with the arrow keys
 * (WCAG 2.1.1); when everything fits it adds no tab stop.
 */
export function ScrollX({
  label,
  className = "",
  children,
}: {
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [scrollable, setScrollable] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setScrollable(el.scrollWidth > el.clientWidth + 1);
    check();
    // Web fonts (text, KaTeX) can widen the content after the first layout without resizing
    // the box, so check again once they have loaded.
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    void fonts?.ready.then(check);
    fonts?.addEventListener("loadingdone", check);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => {
      ro?.disconnect();
      fonts?.removeEventListener("loadingdone", check);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className}`}
      {...(scrollable
        ? { tabIndex: 0, role: "region", "aria-label": label ?? t("a11y.scrollTable") }
        : {})}
    >
      {children}
    </div>
  );
}
