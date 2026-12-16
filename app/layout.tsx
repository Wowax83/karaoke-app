import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UltraSing — Karaoke im Browser",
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
  themeColor: "#ffffff",
};

function MicLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <rect x="9" y="2" width="6" height="11" rx="3" fill="#374151" />
      <line x1="10" y1="4" x2="10" y2="11" stroke="#9ca3af" strokeWidth="0.6" />
      <line x1="12" y1="4" x2="12" y2="11" stroke="#9ca3af" strokeWidth="0.6" />
      <line x1="14" y1="4" x2="14" y2="11" stroke="#9ca3af" strokeWidth="0.6" />
      <rect x="9" y="2" width="6" height="2.6" rx="1.3" fill="#f97316" />
      <rect x="11" y="13" width="2" height="6" fill="#374151" />
      <rect x="7" y="19" width="10" height="2.5" rx="1.25" fill="#374151" />
    </svg>
  );
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de">
      <body>
        <header className="sticky top-0 z-50 border-b border-gray-100 bg-white/85 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
            <a href="/" className="flex items-center gap-2.5 text-lg font-semibold text-gray-800">
              <MicLogo className="h-7 w-7" />
              UltraSing
            </a>
            <nav className="ml-auto flex items-center gap-6 text-sm text-gray-500">
              <a href="/" className="transition-colors hover:text-brand">
                Songs
              </a>
              <a href="/#about" className="transition-colors hover:text-brand">
                Über
              </a>
              <a href="/einstellungen" className="transition-colors hover:text-brand">
                Einstellungen
              </a>
            </nav>
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
