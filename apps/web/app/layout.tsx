import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Listen Together",
  description: "Synchronized music listening rooms — Spotify & YouTube.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
