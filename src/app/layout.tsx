import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bots Agric OS | Farm Operations",
  description: "A connected farm and livestock management system for Botswana.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}