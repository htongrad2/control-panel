import { panels, type Panel } from "../core/settings/preferences";

const workRoutes = ["work/roadmap", "work/current"] as const;
type WorkRoute = typeof workRoutes[number];

export type Route = Panel | "settings" | WorkRoute;

export function resolveRoute(hash: string, fallback: Panel): Route {
  const value = hash.replace(/^#\//, "");
  if (value === "settings") return value;
  return workRoutes.find(route => route === value) ?? panels.find(panel => panel === value) ?? fallback;
}
export function panelOf(route: Route, fallback: Panel): Panel {
  if (route === "settings") return fallback;
  if (route === "work/roadmap" || route === "work/current") return "work";
  return route;
}
