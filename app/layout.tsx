import type { Metadata } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
const socialImage = siteUrl ? `${siteUrl}/og.png` : undefined;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: {
    default: "Transit Lab",
    template: "%s · Transit Lab",
  },
  description:
    "Accurate planetary geometry, transparent astrological conventions, and optional pause reminders.",
  openGraph: {
    title: "Transit Lab",
    description: "Celestial timing, without the certainty.",
    type: "website",
    images: socialImage
      ? [{ url: socialImage, width: 1731, height: 909, alt: "Transit Lab — Celestial timing, without the certainty." }]
      : undefined,
  },
  twitter: {
    card: "summary_large_image",
    title: "Transit Lab",
    description: "Celestial timing, without the certainty.",
    images: socialImage ? [socialImage] : undefined,
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
