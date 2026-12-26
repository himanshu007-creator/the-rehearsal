import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Geist, Literata } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Serif for the goal sentence and the obstacle prose -- the two things people
// read slowly. Everything numeric stays sans.
const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "The Rehearsal",
  description:
    "Simulate the next thirty days of your resolution, and meet the three things that will actually break it.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${literata.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {/* Both no-op off Vercel, so local dev stays silent and no flag is
            needed to keep them out of it. */}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
