import type { ReactNode } from "react";

export function EmptyPanel({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <section className="panel-card"><h2>{title}</h2><p>{description}</p>{children}</section>;
}
