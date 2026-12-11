import React from "react";

export default function AlertsLoading() {
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 space-y-6 animate-pulse">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3.5 w-48 rounded bg-muted" />
          <div className="h-9 w-64 rounded-lg bg-muted" />
        </div>
        <div className="h-10 w-44 rounded-lg bg-muted" />
      </div>
      <div className="space-y-3.5">
        <div className="h-36 rounded-xl border border-border bg-surface" />
        <div className="h-36 rounded-xl border border-border bg-surface" />
        <div className="h-36 rounded-xl border border-border bg-surface" />
      </div>
    </div>
  );
}
