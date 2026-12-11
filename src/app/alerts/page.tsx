import React from "react";
import type { Metadata } from "next";
import { AlertsClient } from "@/components/nortai/alerts-client";

export const metadata: Metadata = {
  title: "Live Alerts",
  description:
    "Proof-linked real-time alerts for Robinhood Chain Stock Tokens — corporate actions, session transitions, halts, and oracle divergences.",
};

export default function AlertsPage() {
  return <AlertsClient />;
}
