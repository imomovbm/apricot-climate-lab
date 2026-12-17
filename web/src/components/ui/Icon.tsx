import type { ReactNode } from "react";

/**
 * Line icons drawn for this app (24 px grid, 1.75 px stroke in the current text colour).
 * Decorative: every icon sits next to text that carries its meaning, so they are hidden from
 * assistive technology.
 */
const PATHS: Record<string, ReactNode> = {
  overview: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  data: (
    <>
      <ellipse cx="12" cy="5.5" rx="7.5" ry="2.75" />
      <path d="M4.5 5.5v6.5c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75V5.5" />
      <path d="M4.5 12v6.5c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75V12" />
    </>
  ),
  correlations: (
    <>
      <path d="M4 3.5V20h16.5" />
      <circle cx="8.5" cy="15" r="1.4" />
      <circle cx="11.5" cy="11.5" r="1.4" />
      <circle cx="15" cy="12.5" r="1.4" />
      <circle cx="17.5" cy="7.5" r="1.4" />
    </>
  ),
  methods: (
    <>
      <path d="M9.5 3.5h5" />
      <path d="M10.5 3.5v5.2L5.2 18a1.8 1.8 0 0 0 1.6 2.6h10.4a1.8 1.8 0 0 0 1.6-2.6l-5.3-9.3V3.5" />
      <path d="M7.6 14h8.8" />
    </>
  ),
  models: (
    <>
      <path d="M4 20.5h16.5" />
      <rect x="5.5" y="11" width="3.2" height="7" rx="0.8" />
      <rect x="10.4" y="6" width="3.2" height="12" rx="0.8" />
      <rect x="15.3" y="13.5" width="3.2" height="4.5" rx="0.8" />
    </>
  ),
  drivers: (
    <>
      <path d="M10 13.6V5a2 2 0 1 1 4 0v8.6a4 4 0 1 1-4 0Z" />
      <path d="M12 9v6.5" />
      <path d="M17.5 5.5h2.5M17.5 9h2.5" />
    </>
  ),
  evidence: (
    <>
      <rect x="5" y="4.5" width="14" height="16.5" rx="2" />
      <path d="M9 4.5V3h6v1.5" />
      <path d="m8.8 12.8 2.2 2.2 4.4-4.6" />
    </>
  ),
  about: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5" />
      <circle cx="12" cy="7.8" r="0.4" fill="currentColor" />
    </>
  ),
  export: (
    <>
      <path d="M12 3.5v11" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M4.5 16.5v2.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-2.5" />
    </>
  ),
  styleguide: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.9 1.4-2l-.4-1a1.6 1.6 0 0 1 1.5-2.2H17a3.5 3.5 0 0 0 3.5-3.5c0-4.6-3.8-8.3-8.5-8.3Z" />
      <circle cx="7.8" cy="11" r="1.1" />
      <circle cx="10.5" cy="7.2" r="1.1" />
      <circle cx="15" cy="7.6" r="1.1" />
    </>
  ),
  scenarios: (
    <>
      <path d="M4 18.5 9 12l4 3.5 7-9" />
      <path d="M15.5 6.5H20V11" />
    </>
  ),
  assistant: (
    <>
      <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-7l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5Z" />
    </>
  ),
  menu: (
    <>
      <path d="M4 6.5h16M4 12h16M4 17.5h16" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12M18 6 6 18" />
    </>
  ),
  map: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="15" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  rows: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 9.5h16M4 14.5h16M10 4v16" />
    </>
  ),
  chip: (
    <>
      <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" />
      <path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3" />
    </>
  ),
  cube: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </>
  ),
  money: (
    <>
      <rect x="3" y="6.5" width="18" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 9.5v.01M17.5 14.5v.01" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
      <circle cx="16.5" cy="9.5" r="2.5" />
      <path d="M15.8 14.6c2.5-.2 4.3 1.5 4.7 4.4" />
    </>
  ),
  document: (
    <>
      <path d="M7 3.5h7l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" />
      <path d="M14 3.5V8h4.5M8.5 12.5h7M8.5 16h5" />
    </>
  ),
  frost: (
    <>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
      <path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2" />
    </>
  ),
  bloom: (
    <>
      <circle cx="12" cy="7.2" r="2.8" />
      <circle cx="16.6" cy="10.5" r="2.8" />
      <circle cx="14.8" cy="15.9" r="2.8" />
      <circle cx="9.2" cy="15.9" r="2.8" />
      <circle cx="7.4" cy="10.5" r="2.8" />
      <circle cx="12" cy="12" r="1.2" />
    </>
  ),
  tree: (
    <>
      <circle cx="12" cy="9" r="5.5" />
      <path d="M12 14.5v6M9 20.5h6M12 17l-2.5-2" />
    </>
  ),
  drop: <path d="M12 3.5s-6 6.6-6 10.8a6 6 0 0 0 12 0C18 10.1 12 3.5 12 3.5Z" />,
  leaf: (
    <>
      <path d="M5 19c0-8 5-13.5 14.5-14 .3 9.5-5 14.5-13 14Z" />
      <path d="M5 19c3-4 6-6.5 9.5-8.5" />
    </>
  ),
  shield: <path d="M12 3.5 5 6v5.5c0 4.3 3 7.8 7 9 4-1.2 7-4.7 7-9V6l-7-2.5Z" />,
  scale: (
    <>
      <path d="M12 4v16M7.5 20h9M5 8h14" />
      <path d="m5 8-2.5 6a2.5 2.5 0 0 0 5 0L5 8ZM19 8l-2.5 6a2.5 2.5 0 0 0 5 0L19 8Z" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  alert: (
    <>
      <path d="M10.3 4.3 3.2 17a2 2 0 0 0 1.7 3h14.2a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9.5v4" />
      <circle cx="12" cy="16.8" r="0.4" fill="currentColor" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="12" r="4" />
      <path d="M12 12h8.5M17 12v3M20 12v2.5" />
    </>
  ),
  minus: <path d="M6 12h12" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  cross: <path d="m7 7 10 10M17 7 7 17" />,
  arrow: <path d="M5 12h13.5M13 6.5l5.5 5.5-5.5 5.5" />,
};

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 20,
  className = "",
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name] ?? PATHS.about}
    </svg>
  );
}

/** The app's mark: an apricot with a leaf (filled, not a line icon). */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="acl-logo-fruit" cx="38%" cy="38%" r="70%">
          <stop offset="0" stopColor="#ffc56a" />
          <stop offset="0.55" stopColor="#f39a35" />
          <stop offset="1" stopColor="#d9612a" />
        </radialGradient>
      </defs>
      <path
        d="M16 7.5c-2.2-1.6-6.8-1.4-9 2.2-2.6 4.2-.6 11.3 3.6 14.4 2.3 1.7 4.2 1.3 5.4.6 1.2.7 3.1 1.1 5.4-.6 4.2-3.1 6.2-10.2 3.6-14.4-2.2-3.6-6.8-3.8-9-2.2Z"
        fill="url(#acl-logo-fruit)"
      />
      <path
        d="M16 8.5c-.3 4 .2 9.8 0 15"
        stroke="#c4541f"
        strokeWidth="0.9"
        fill="none"
        opacity="0.55"
      />
      <path
        d="M16 8c.2-2.2 1-3.8 2.4-4.8"
        stroke="#6b4528"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M18.2 4.2c2.6-1.8 6.4-1.4 8.3.6-2.6 1.9-6.2 2-8.3-.6Z" fill="#4f9d45" />
    </svg>
  );
}
