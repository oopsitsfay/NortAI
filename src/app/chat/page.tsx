import type { Metadata } from "next";
import React from "react";
import { ChatClient } from "@/components/nortai/chat-client";

export const metadata: Metadata = {
  title: "Ask the council",
  description:
    "Chat with nortAI's agents: paste a contract or name a token and the Safety, Liquidity, Market and Price agents answer, with rug checks, holders, creator sells, charts, gainers, losers and hot pools.",
};

export default function ChatPage() {
  return <ChatClient />;
}
