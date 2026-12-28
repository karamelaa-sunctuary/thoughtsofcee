import type { Metadata } from "next";
import { Manrope, Special_Elite, Cormorant_Garamond } from "next/font/google";
import PublicSiteShell from "./components/PublicSiteShell";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const specialElite = Special_Elite({ weight: "400", subsets: ["latin"], variable: "--font-special-elite", display: "swap" });
const cormorant = Cormorant_Garamond({ weight: ["400", "500", "600", "700"], subsets: ["latin"], variable: "--font-cormorant", display: "swap" });

export const metadata: Metadata = {
  title: "Thoughts of Cee — Where feelings become words",
  description:
    "Honest letters, fragments, and reflections for the in-between days of life, love, loss, and becoming.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={manrope.variable + " " + specialElite.variable + " " + cormorant.variable}>
        <PublicSiteShell>{children}</PublicSiteShell>
      </body>
    </html>
  );
}
