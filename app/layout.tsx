import type { Metadata, Viewport } from "next";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Lautstark — Karaoke im Browser",
  description:
    "Singe deine Songs mit Tonhöhen-Erkennung, Noten-Anzeige und Punktewertung — direkt im Browser.",
};

// Mobil: kein Doppeltipp-Zoom, randlose Darstellung auf Notch-Geräten.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#6d28d9",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de">
      <body>
        <SiteHeader />
        <main>{children}</main>
      </body>
    </html>
  );
}
