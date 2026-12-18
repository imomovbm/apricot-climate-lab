import { createBrowserRouter } from "react-router";
import { Layout } from "../components/layout/Layout";
import { NotFound } from "../pages/NotFound";
import { FLAGS } from "./flags";

/** Pages are split into chunks so the first load stays small. */
export const router = createBrowserRouter(
  [
    {
      element: <Layout />,
      children: [
        {
          index: true,
          lazy: async () => ({ Component: (await import("../pages/Overview")).Overview }),
        },
        {
          path: "data",
          lazy: async () => ({ Component: (await import("../pages/DataExplorer")).DataExplorer }),
        },
        {
          path: "correlations",
          lazy: async () => ({
            Component: (await import("../pages/CorrelationLab")).CorrelationLab,
          }),
        },
        {
          path: "methods",
          lazy: async () => ({ Component: (await import("../pages/Methods")).MethodsIndex }),
        },
        {
          path: "methods/:slug",
          lazy: async () => ({ Component: (await import("../pages/Methods")).MethodRoute }),
        },
        {
          path: "models",
          lazy: async () => ({ Component: (await import("../pages/Comparison")).Comparison }),
        },
        {
          path: "drivers",
          lazy: async () => ({ Component: (await import("../pages/Drivers")).Drivers }),
        },
        {
          path: "evidence",
          lazy: async () => ({ Component: (await import("../pages/Evidence")).Evidence }),
        },
        {
          path: "about",
          lazy: async () => ({ Component: (await import("../pages/About")).About }),
        },
        {
          path: "export",
          lazy: async () => ({ Component: (await import("../pages/Export")).Export }),
        },
        {
          path: "styleguide",
          lazy: async () => ({ Component: (await import("../pages/Styleguide")).Styleguide }),
        },
        // Planned modules (brief section 11): routes exist only when their flag is on.
        ...(FLAGS.scenarios
          ? [
              {
                path: "scenarios",
                lazy: async () => ({ Component: (await import("../pages/Planned")).Scenarios }),
              },
            ]
          : []),
        ...(FLAGS.assistant
          ? [
              {
                path: "assistant",
                lazy: async () => ({ Component: (await import("../pages/Planned")).Assistant }),
              },
            ]
          : []),
        { path: "*", element: <NotFound /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" },
);
