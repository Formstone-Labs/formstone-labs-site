import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, Yesteryear } from "next/font/google";
import "./globals.css";

const script = Yesteryear({ subsets: ["latin"], weight: "400", variable: "--font-script", display: "swap" });
const sans = Familjen_Grotesk({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-sans", display: "swap" });

const description =
  "An independent software studio building tools for healthcare data and consumer health. Take a walk down 34th Street in Hampden, Baltimore, and knock on a few doors.";

export const metadata: Metadata = {
  title: "Formstone Labs",
  description,
  openGraph: { title: "Formstone Labs", description, type: "website" },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg", shortcut: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#1b1a44", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${script.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
