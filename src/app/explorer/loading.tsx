import React from "react";

export default function ExplorerLoading() {
  return (
    <main
      aria-busy="true"
      className="mx-auto max-w-[1220px] px-4 pt-5 pb-12 sm:px-6 lg:px-8 space-y-6"
    >
      {/* Real heading text so the page has a title before the explorer loads. */}
      <div className="glass-panel rounded-[28px] p-5 sm:p-7 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Proof Explorer · Robinhood Chain (4663)
          </div>
          <h1 className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px]">
            Stock Token Proof Explorer<span className="text-emerald-accent">.</span>
          </h1>
        </div>
        <div className="h-10 w-full max-w-md rounded-full bg-muted animate-pulse" />
      </div>
      <p role="status" className="sr-only">
        Loading the explorer…
      </p>
      <div className="space-y-6 animate-pulse">
        <div className="h-44 w-full rounded-xl border border-border bg-surface" />
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4 xl:col-span-3 h-[540px] rounded-xl border border-border bg-surface" />
          <div className="lg:col-span-8 xl:col-span-9 space-y-5">
            <div className="h-44 rounded-xl border border-border bg-surface" />
            <div className="h-64 rounded-xl border border-border bg-surface" />
          </div>
        </div>
      </div>
    </main>
  );
}
