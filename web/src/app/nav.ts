import { FLAGS, type Flag, type Flags } from "./flags";

export interface NavItem {
  to: string;
  label: string;
  /** Icon name from components/ui/Icon. */
  icon: string;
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
      { to: "/", label: "nav.overview", icon: "overview" },
      { to: "/data", label: "nav.data", icon: "data" },
      { to: "/correlations", label: "nav.correlations", icon: "correlations" },
      { to: "/methods", label: "nav.methods", icon: "methods" },
      { to: "/models", label: "nav.models", icon: "models" },
      { to: "/drivers", label: "nav.drivers", icon: "drivers" },
    ],
  },
  {
    label: "nav.groupReference",
    items: [
      { to: "/evidence", label: "nav.evidence", icon: "evidence" },
      { to: "/about", label: "nav.about", icon: "about" },
      { to: "/export", label: "nav.export", icon: "export" },
      { to: "/styleguide", label: "nav.styleguide", icon: "styleguide" },
    ],
  },
  {
    label: "nav.groupPlanned",
    items: [
      { to: "/scenarios", label: "nav.scenarios", icon: "scenarios", flag: "scenarios" },
      { to: "/assistant", label: "nav.assistant", icon: "assistant", flag: "assistant" },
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
