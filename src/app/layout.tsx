import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: {
    default: "BYTEFORGE STUDIO — Interactive Computer Organization & 8086 Assembly Laboratory",
    template: "%s · BYTEFORGE STUDIO",
  },
  description:
    "Six working laboratory modules: number systems, digital logic, ALU design, CPU datapaths, an 8086 assembly simulator and data representation. Understand the digital world — one bit at a time.",
};

const themeBoot = `
try {
  var p = JSON.parse(localStorage.getItem('byteforge:prefs') || '{}');
  document.documentElement.dataset.theme = p.theme || 'neon';
  document.documentElement.dataset.motion = p.reducedMotion ? 'reduced' : 'full';
} catch (e) { document.documentElement.dataset.theme = 'neon'; }
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="neon" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
