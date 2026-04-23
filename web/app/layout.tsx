import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Parallel — Model Risk & Fair Lending",
  description:
    "AI model governance and fair-lending analytics built for fintech lenders and community banks. SR 11-7, ECOA, and Colorado AI Act-ready.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
