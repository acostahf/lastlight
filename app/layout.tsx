import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bot Invasion — Your Work Powers the Invasion",
  description: "Your coding agents deploy ALPHA bots to build battle bot factories on a hostile planet. Keep working, defend the landing ship, and survive the endless invasion.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
