import { FLAGS, type Flag, type Flags } from "./flags";

export interface NavItem {
  to: string;
  label: string;
  /** Shown only when this feature flag is on (planned modules). */
  flag?: Flag;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Pages appear here only once they are built (no placeholders in shipped views). */
const GROUPS: NavGroup[] = [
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
  {
    label: "nav.groupPlanned",
    items: [
      { to: "/scenarios", label: "nav.scenarios", flag: "scenarios" },
      { to: "/assistant", label: "nav.assistant", flag: "assistant" },
    ],
  },
];

/** Navigation for the given flags: flagged items drop out, and so do groups left empty. */
export function navGroups(flags: Flags = FLAGS): NavGroup[] {
  return GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.flag || flags[i.flag]),
  })).filter((g) => g.items.length > 0);
}

export const NAV_GROUPS: NavGroup[] = navGroups();
