import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { platformName } from "../lib/branding";

export const metadata: Metadata = {
  title: platformName,
  description: "Análises acadêmicas da PUC-Rio com dados fictícios.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
