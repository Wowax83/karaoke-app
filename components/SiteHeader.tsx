"use client";

import { usePathname } from "next/navigation";

function MicLogo({ className, light = false }: { className?: string; light?: boolean }) {
  const body = light ? "#ffffff" : "#374151";
  const grille = light ? "rgba(255,255,255,0.6)" : "#9ca3af";
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <rect x="9" y="2" width="6" height="11" rx="3" fill={body} />
      <line x1="10" y1="4" x2="10" y2="11" stroke={grille} strokeWidth="0.6" />
      <line x1="12" y1="4" x2="12" y2="11" stroke={grille} strokeWidth="0.6" />
      <line x1="14" y1="4" x2="14" y2="11" stroke={grille} strokeWidth="0.6" />
      <rect x="9" y="2" width="6" height="2.6" rx="1.3" fill="#f97316" />
      <rect x="11" y="13" width="2" height="6" fill={body} />
      <rect x="7" y="19" width="10" height="2.5" rx="1.25" fill={body} />
    </svg>
  );
}

/**
 * Kopfzeile: auf der Startseite transparent über dem Hero (weiße Schrift),
 * auf allen anderen Seiten die gewohnte weiße Leiste.
 */
export default function SiteHeader() {
  const pathname = usePathname();

  // Hero-Seiten mit Farbverlauf: Kopfzeile transparent in Weiss
  const overlay = pathname === "/" || pathname === "/singen" || pathname === "/einstellungen";

  if (overlay) {
    return (
      <header className="absolute inset-x-0 top-0 z-50">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
          <a
            href="/"
            className="flex items-center gap-2.5 text-lg font-semibold text-white/95 drop-shadow"
          >
            <MicLogo className="h-7 w-7" light />
            UltraSing
          </a>
          <nav className="ml-auto flex items-center gap-5 text-sm text-white/85 sm:gap-6">
            <a href="/singen" className="transition-colors hover:text-white">
              Songs
            </a>
            <a href="/#about" className="transition-colors hover:text-white">
              Über
            </a>
            <a href="/einstellungen" className="transition-colors hover:text-white">
              Einstellungen
            </a>
          </nav>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 border-b border-gray-100 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
        <a href="/" className="flex items-center gap-2.5 text-lg font-semibold text-gray-800">
          <MicLogo className="h-7 w-7" />
          UltraSing
        </a>
        <nav className="ml-auto flex items-center gap-6 text-sm text-gray-500">
          <a href="/singen" className="transition-colors hover:text-brand">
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
  );
}
