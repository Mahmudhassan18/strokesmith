import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Strokesmith",
  description: "Turn STL models into plotter-ready SVG line drawings.",
};

// Typed explicitly: Next's global `LayoutProps` only exists after `next dev`/`next build`
// generates it, which would make `npm run typecheck` fail on a fresh clone.
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
