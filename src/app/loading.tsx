import React from "react";

export default function RootLoading() {
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 space-y-10 animate-pulse">
      <div className="grid gap-10 lg:grid-cols-12 items-center">
        <div className="lg:col-span-6 space-y-4">
          <div className="h-14 w-5/6 rounded-lg bg-muted" />
          <div className="h-14 w-3/4 rounded-lg bg-muted" />
          <div className="h-5 w-full rounded bg-muted/80 mt-4" />
          <div className="h-5 w-4/5 rounded bg-muted/80" />
          <div className="flex gap-3 pt-4">
            <div className="h-11 w-44 rounded-lg bg-muted" />
            <div className="h-11 w-36 rounded-lg bg-muted/80" />
          </div>
        </div>
        <div className="lg:col-span-6">
          <div className="h-[340px] w-full rounded-xl border border-border bg-surface" />
        </div>
      </div>
      <div className="h-[220px] w-full rounded-xl border border-border bg-surface" />
    </div>
  );
}
