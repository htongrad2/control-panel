import type { ReactNode } from "react";

type IconName = "personal" | "work" | "htongrad" | "settings" | "back" | "chevron" | "roadmap" | "current" | "add" | "history";
const paths: Record<IconName, ReactNode> = {
  personal: <><circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
  work: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2"/></>,
  htongrad: <><path d="M12 6C9 3 5 3 3 4v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-2-1-6-1-9 2v15"/></>,
  settings: <><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/></>,
  back: <path d="m12 5-7 7 7 7M5 12h15"/>,
  chevron: <path d="m9 6 6 6-6 6"/>,
  add: <path d="M12 5v14M5 12h14"/>,
  history: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  current: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 2 2 5-4"/></>,
  roadmap: <><circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M9 6h7a4 4 0 0 1 0 8H8a4 4 0 0 0 0 8h5"/></>,
};
export function Icon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
