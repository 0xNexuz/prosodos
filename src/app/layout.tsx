import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Prosodos: proof of income for people paid onchain",
  description: "Turn the payments your Solana wallet received into an income statement in your own currency. Prices by CoinGecko.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", background: "#f6f5f1", color: "#16181d" }}>
        {children}
      </body>
    </html>
  );
}
