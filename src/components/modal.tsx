import type { ReactNode } from "react";

export const field = "w-full rounded-lg bg-bg px-3 py-2.5 text-sm outline-none ring-1 ring-line focus:ring-fg";
export const primary = "rounded-full bg-fg px-4 py-2 text-sm font-medium text-bg disabled:opacity-40";
export const secondary = "rounded-full bg-surface px-4 py-2 text-sm font-medium hover:bg-hover";

export function Modal({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-elevated p-5 ring-1 ring-line">
        <h2 className="mb-4 text-lg font-medium">{title}</h2>
        {children}
      </div>
    </div>
  );
}
