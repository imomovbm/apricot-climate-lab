import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Footer } from "./Footer";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeSwitch } from "./ThemeSwitch";
import { NAV_GROUPS } from "../../app/nav";

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="mb-6">
          <p className="mb-2 px-3 text-xs font-medium tracking-wide text-ink-3 uppercase">
            {t(group.label)}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    [
                      "block rounded-md px-3 py-1.5 text-sm transition-colors",
                      isActive
                        ? "bg-accent-soft font-medium text-ink-1"
                        : "text-ink-2 hover:bg-subtle hover:text-ink-1",
                    ].join(" ")
                  }
                >
                  {t(item.label)}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

export function Layout() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  // On route change, move focus to the content (screen readers announce the new page) and
  // scroll to the top; not on the first render, so the skip link keeps working. A link to a
  // section (/about#sources) is scrolled by its page once the content has loaded.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!hash) window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
    // Only a change of page counts; the hash is read, not watched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Page title in the current language: "<page> · <app>" for pages in the navigation.
  useEffect(() => {
    const item = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.to === pathname);
    document.title =
      item && item.to !== "/" ? `${t(item.label)} · ${t("app.title")}` : t("app.title");
  }, [pathname, t]);

  return (
    <div className="min-h-screen bg-bg">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop"
      >
        {t("app.skip")}
      </a>

      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1520px] items-center gap-4 px-4 lg:px-6">
          <button
            type="button"
            className="rounded-md border border-line px-2.5 py-1 text-sm text-ink-2 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? t("settings.closeMenu") : t("settings.menu")}
          </button>
          <Link to="/" className="flex items-baseline gap-3">
            <span className="text-base font-semibold text-ink-1">{t("app.title")}</span>
            <span className="hidden text-sm text-ink-3 md:inline">{t("app.tagline")}</span>
          </Link>
          {/* On narrow screens the switches move into the menu so the header never overflows. */}
          <div className="ml-auto hidden items-center gap-3 sm:flex">
            <LanguageSwitch />
            <ThemeSwitch />
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1520px]">
        <nav
          aria-label={t("nav.label")}
          className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 overflow-y-auto border-r border-line px-3 py-6 lg:block"
        >
          <NavItems />
        </nav>
        {open && (
          <nav
            id="mobile-nav"
            aria-label={t("nav.label")}
            className="fixed inset-x-0 top-14 z-20 max-h-[calc(100vh-3.5rem)] overflow-y-auto border-b border-line bg-surface px-3 py-4 shadow-pop lg:hidden"
          >
            <div className="mb-6 flex flex-wrap items-center gap-3 px-3 sm:hidden">
              <LanguageSwitch />
              <ThemeSwitch />
            </div>
            <NavItems onNavigate={() => setOpen(false)} />
          </nav>
        )}
        <main id="main" ref={mainRef} tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <div className="mx-auto max-w-[1240px] px-4 py-8 lg:px-8">
            <Outlet />
          </div>
          <Footer />
        </main>
      </div>
    </div>
  );
}
