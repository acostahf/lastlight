import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lastlight — Workload Command",
  description: "An explorable 3D workload campaign. Recruit captains, fortify your outpost, and hold back the horde.",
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
