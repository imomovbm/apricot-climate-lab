export interface NavItem {
  to: string;
  label: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Pages appear here only once they are built (no placeholders in shipped views). */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "nav.groupAnalysis",
    items: [
      { to: "/", label: "nav.overview" },
      { to: "/data", label: "nav.data" },
      { to: "/correlations", label: "nav.correlations" },
      { to: "/methods", label: "nav.methods" },
      { to: "/models", label: "nav.models" },
      { to: "/drivers", label: "nav.drivers" },
    ],
  },
  {
    label: "nav.groupReference",
    items: [
      { to: "/about", label: "nav.about" },
      { to: "/export", label: "nav.export" },
      { to: "/styleguide", label: "nav.styleguide" },
    ],
  },
];
