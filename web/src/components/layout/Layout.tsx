import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { NAV_GROUPS } from "../../app/nav";
import { useArtifact } from "../../lib/data";
import type { Manifest } from "../../types/artifacts";
import { Icon, Logo } from "../ui/Icon";
import { Footer } from "./Footer";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeSwitch } from "./ThemeSwitch";

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="mb-5">
          <p className="mb-1.5 px-3.5 text-xs font-semibold tracking-wider text-ink-3 uppercase">
            {t(group.label)}
          </p>
          <ul className="space-y-1">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    [
                      "flex items-center gap-3 rounded-md px-3.5 py-2.5 text-base font-semibold transition-colors",
                      isActive
                        ? "bg-accent-soft text-accent"
                        : "text-heading hover:bg-accent-soft hover:text-accent",
                    ].join(" ")
                  }
                >
                  <Icon name={item.icon} size={19} />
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

/** Blue pill in the top bar: which results the app shows. */
function ResultsBadge() {
  const { t } = useTranslation();
  const { data } = useArtifact<Manifest>("manifest.json");
  if (!data) return null;
  return (
    <span className="hidden rounded-md bg-accent px-2.5 py-1 text-xs font-bold tracking-wide text-on-accent uppercase md:inline-block">
      {t("header.results", { version: data.version })}
    </span>
  );
}

/**
 * Dashboard shell: a white top bar with the logo, a white side menu with icons (collapsible on
 * wide screens, a drop-down menu on narrow ones) and the page on a light blue background.
 */
export function Layout() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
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

      <header className="fixed inset-x-0 top-0 z-30 h-16 bg-surface shadow-bar">
        <div className="flex h-full items-center gap-3 px-3 sm:px-4 lg:px-5">
          <Link to="/" className="flex min-w-0 items-center gap-2.5 lg:min-w-[15.5rem] lg:shrink-0">
            <Logo size={34} />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-lg font-bold text-heading sm:text-xl">
                {t("app.title")}
              </span>
              <span className="hidden truncate text-xs text-ink-3 xl:block">
                {t("app.tagline")}
              </span>
            </span>
          </Link>
          <button
            type="button"
            className="hidden rounded-md p-1.5 text-heading hover:bg-accent-soft hover:text-accent lg:inline-flex"
            aria-expanded={!collapsed}
            aria-controls="side-nav"
            aria-label={collapsed ? t("settings.showMenu") : t("settings.hideMenu")}
            onClick={() => setCollapsed((v) => !v)}
          >
            <Icon name="menu" size={24} />
          </button>
          <ResultsBadge />
          <div className="ml-auto hidden items-center gap-3 sm:flex">
            <LanguageSwitch />
            <ThemeSwitch />
          </div>
          <button
            type="button"
            className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-sm font-semibold text-heading hover:border-accent hover:text-accent sm:ml-0 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name={open ? "close" : "menu"} size={18} />
            {open ? t("settings.closeMenu") : t("settings.menu")}
          </button>
        </div>
      </header>

      <aside
        id="side-nav"
        className={`fixed top-16 bottom-0 left-0 z-20 w-72 overflow-y-auto bg-surface px-4 py-6 shadow-bar ${
          collapsed ? "hidden" : "hidden lg:block"
        }`}
      >
        <nav aria-label={t("nav.label")}>
          <NavItems />
        </nav>
      </aside>
      {open && (
        <nav
          id="mobile-nav"
          aria-label={t("nav.label")}
          className="fixed inset-x-0 top-16 z-20 max-h-[calc(100vh-4rem)] overflow-y-auto bg-surface px-3 py-4 shadow-pop lg:hidden"
        >
          <div className="mb-5 flex flex-wrap items-center gap-3 px-3.5 sm:hidden">
            <LanguageSwitch />
            <ThemeSwitch />
          </div>
          <NavItems onNavigate={() => setOpen(false)} />
        </nav>
      )}

      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className={`min-w-0 pt-16 outline-none ${collapsed ? "" : "lg:pl-72"}`}
      >
        <div className="mx-auto max-w-[1320px] px-4 py-7 lg:px-8">
          <Outlet />
        </div>
        <Footer />
      </main>
    </div>
  );
}
