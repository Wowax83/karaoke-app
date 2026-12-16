"use client";

import { useEffect, useState } from "react";
import {
  loadPlayers,
  savePlayers,
  MAX_PLAYERS,
  PLAYER_COLORS,
  type PlayerProfile,
} from "@/lib/prefs";

// Spieler-Verwaltung wie im UltraStar-Startbildschirm: Name + Farbe, bis zu 6.
export default function PlayerSetup() {
  const [players, setPlayers] = useState<PlayerProfile[]>([]);

  useEffect(() => {
    setPlayers(loadPlayers());
  }, []);

  const update = (next: PlayerProfile[]) => {
    setPlayers(next);
    savePlayers(next);
  };

  const rename = (i: number, name: string) => {
    update(players.map((p, k) => (k === i ? { ...p, name } : p)));
  };

  const recolor = (i: number, color: string) => {
    update(players.map((p, k) => (k === i ? { ...p, color } : p)));
  };

  const remove = (i: number) => {
    if (players.length <= 1) return;
    update(players.filter((_, k) => k !== i));
  };

  const add = () => {
    if (players.length >= MAX_PLAYERS) return;
    const used = new Set(players.map((p) => p.color));
    const color =
      PLAYER_COLORS.find((c) => !used.has(c)) ??
      PLAYER_COLORS[players.length % PLAYER_COLORS.length];
    const free = (() => {
      for (let n = 1; n <= MAX_PLAYERS; n++) {
        if (!players.some((p) => p.name === `Spieler ${n}`)) return n;
      }
      return players.length + 1;
    })();
    update([...players, { name: `Spieler ${free}`, color }]);
  };

  if (players.length === 0) return null;

  return (
    <div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {players.map((p, i) => (
          <div
            key={i}
            className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3 shadow-sm"
          >
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black text-white"
              style={{ background: p.color }}
            >
              P{i + 1}
            </span>
            <input
              value={p.name}
              onChange={(e) => rename(i, e.target.value)}
              maxLength={24}
              placeholder={`Spieler ${i + 1}`}
              aria-label={`Name von Spieler ${i + 1}`}
              className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-1.5 text-sm focus:border-brand focus:outline-none"
            />
            <div className="flex shrink-0 items-center gap-1">
              {PLAYER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => recolor(i, c)}
                  title={`Farbe ${c}`}
                  aria-label={`Farbe ${c}`}
                  className={`h-4 w-4 rounded-full border ${
                    p.color === c ? "border-gray-800 ring-2 ring-gray-300" : "border-transparent"
                  }`}
                  style={{ background: c }}
                />
              ))}
            </div>
            {players.length > 1 && (
              <button
                type="button"
                onClick={() => remove(i)}
                title="Spieler entfernen"
                aria-label={`Spieler ${i + 1} entfernen`}
                className="shrink-0 rounded-lg px-2 py-1 text-sm text-gray-400 transition hover:bg-red-50 hover:text-red-500"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>
      {players.length < MAX_PLAYERS && (
        <button
          type="button"
          onClick={add}
          className="mt-3 rounded-full border border-gray-200 px-4 py-1.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50"
        >
          ＋ Spieler hinzufügen
        </button>
      )}
    </div>
  );
}
