// Zentrale Einstellungen + Spielerprofile (localStorage), damit Startseite,
// Einstellungs-Seite und Player dieselben Werte benutzen.

export interface PlayerProfile {
  name: string;
  color: string;
}

export const PLAYER_COLORS = [
  "#dc2626",
  "#2563eb",
  "#16a34a",
  "#f59e0b",
  "#7c3aed",
  "#0891b2",
];

export const MAX_PLAYERS = 6;

export const PREF_KEYS = {
  players: "karaoke.players",
  difficulty: "karaoke.difficulty",
  octave: "karaoke.octaveTolerant",
  noteLines: "karaoke.noteLines",
  bigText: "karaoke.bigText",
  offset: "karaoke.offsetMs",
  mic: "karaoke.micId",
} as const;

function safeGet(key: string): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function prefGet(key: string): string | null {
  return safeGet(key);
}

export function prefSet(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function validColor(c: unknown, fallback: string): string {
  return typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c : fallback;
}

export function defaultPlayers(): PlayerProfile[] {
  return [{ name: "Spieler 1", color: PLAYER_COLORS[0] }];
}

export function loadPlayers(): PlayerProfile[] {
  try {
    const raw = safeGet(PREF_KEYS.players);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length) {
        return arr.slice(0, MAX_PLAYERS).map((p, i) => ({
          name:
            typeof p?.name === "string" && p.name.trim()
              ? p.name.trim().slice(0, 24)
              : `Spieler ${i + 1}`,
          color: validColor(p?.color, PLAYER_COLORS[i % PLAYER_COLORS.length]),
        }));
      }
    }
  } catch {
    /* ungültige Daten -> Standard */
  }
  return defaultPlayers();
}

export function savePlayers(players: PlayerProfile[]): void {
  prefSet(PREF_KEYS.players, JSON.stringify(players.slice(0, MAX_PLAYERS)));
}
