import { panels, type Panel } from "../core/settings/preferences";

export type Route = Panel | "settings" | "work/roadmap";

export function resolveRoute(hash: string, fallback: Panel): Route {
  const value = hash.replace(/^#\//, "");
  if (value === "settings" || value === "work/roadmap") return value;
  return panels.find(panel => panel === value) ?? fallback;
}
export function panelOf(route: Route, fallback: Panel): Panel {
  if (route === "settings") return fallback;
  return route === "work/roadmap" ? "work" : route;
}
