import React from "react";

export default function ExplorerLoading() {
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 space-y-6 animate-pulse">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <div className="h-3.5 w-48 rounded bg-muted" />
          <div className="h-9 w-80 rounded-lg bg-muted" />
        </div>
        <div className="h-10 w-full max-w-md rounded-lg bg-muted" />
      </div>
      <div className="h-44 w-full rounded-xl border border-border bg-surface" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 xl:col-span-3 h-[540px] rounded-xl border border-border bg-surface" />
        <div className="lg:col-span-8 xl:col-span-9 space-y-5">
          <div className="h-44 rounded-xl border border-border bg-surface" />
          <div className="h-64 rounded-xl border border-border bg-surface" />
        </div>
      </div>
    </div>
  );
}
