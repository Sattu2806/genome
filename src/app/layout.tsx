import type { Metadata, Viewport } from "next";
import { Inter_Tight, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "lenis/dist/lenis.css";
import "./globals.css";

const sans = Inter_Tight({ variable: "--font-inter-tight", subsets: ["latin"] });
const serif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Helixa — Medicine, at every scale",
  description:
    "Helixa models human biology from molecule to organ — genome, cell, immune system, bloodstream, heart and brain — so care teams can see disease before it is symptomatic.",
  openGraph: {
    title: "Helixa — Medicine, at every scale",
    description: "A precision medicine platform that models human biology from molecule to organ.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#03060a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${serif.variable} ${mono.variable} is-loading`}
      suppressHydrationWarning
    >
      <body className="grain">{children}</body>
    </html>
  );
}
