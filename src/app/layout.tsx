import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/600.css";
import "@fontsource/anton/400.css";
import "@fontsource/caveat/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Prosodos: proof of income for people paid onchain",
  description: "Turn the payments your Solana wallet received into an income statement in your own currency. Prices by CoinGecko.",
  metadataBase: new URL("https://prosodos.vercel.app"),
  applicationName: "Prosodos",
  openGraph: { title: "Prosodos: paid in crypto? Prove what you earn.", description: "An income statement in your own currency that a landlord, bank or embassy can check for themselves.", type: "website", siteName: "Prosodos" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <noscript>
          <style>{`.reveal{opacity:1;transform:none}`}</style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
