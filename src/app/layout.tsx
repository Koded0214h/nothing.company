import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/jost/latin-400.css";
import "@fontsource/jost/latin-500.css";
import "@fontsource/jost/latin-300.css";

export const metadata: Metadata = {
  title: "NOTHING™",
  description: "NOTHING manufactures nothing, to a very high standard.",
};

export const viewport: Viewport = { themeColor: "#0b0a09" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
