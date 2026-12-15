export interface Note {
  start: number;
  duration: number;
  midi: number;
}

export interface LyricLine {
  start: number;
  text: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  color: string;
  notes: Note[];
  lyrics: LyricLine[];
}

// Helper: build notes from [start, duration, midi] tuples
function mel(notes: [number, number, number][]): Note[] {
  return notes.map(([start, duration, midi]) => ({ start, duration, midi }));
}

// MIDI note constants
const C4 = 60, D4 = 62, E4 = 64, F4 = 65, G4 = 67, A4 = 69, B4 = 71;
const C5 = 72, D5 = 74, E5 = 76, F5 = 77, G5 = 79;

export const SONGS: Song[] = [
  {
    id: "happy-birthday",
    title: "Happy Birthday",
    artist: "Traditionell",
    color: "linear-gradient(135deg, #f97316 0%, #fbbf24 100%)",
    lyrics: [
      { start: 0.0, text: "Happy birthday to you" },
      { start: 3.0, text: "Happy birthday to you" },
      { start: 6.0, text: "Happy birthday, dear friend" },
      { start: 9.5, text: "Happy birthday to you" },
    ],
    notes: mel([
      [0.0, 0.3, G4], [0.3, 0.5, G4], [0.8, 0.4, A4], [1.2, 0.4, G4], [1.6, 0.4, C5], [2.0, 0.9, B4],
      [3.0, 0.3, G4], [3.3, 0.5, G4], [3.8, 0.4, A4], [4.2, 0.4, G4], [4.6, 0.4, D5], [5.0, 0.9, C5],
      [6.0, 0.3, G4], [6.3, 0.5, G4], [6.8, 0.4, G5], [7.2, 0.4, E5], [7.6, 0.4, C5], [8.0, 0.4, B4], [8.4, 0.9, A4],
      [9.5, 0.3, F5], [9.8, 0.5, F5], [10.3, 0.4, E5], [10.7, 0.4, C5], [11.1, 0.4, D5], [11.5, 1.1, C5],
    ]),
  },
  {
    id: "twinkle-twinkle",
    title: "Twinkle Twinkle Little Star",
    artist: "Traditionell",
    color: "linear-gradient(135deg, #6366f1 0%, #a855f7 100%)",
    lyrics: [
      { start: 0.0, text: "Twinkle twinkle little star" },
      { start: 3.2, text: "How I wonder what you are" },
      { start: 6.4, text: "Up above the world so high" },
      { start: 9.6, text: "Like a diamond in the sky" },
    ],
    notes: mel([
      [0.0, 0.4, C4], [0.4, 0.4, C4], [0.8, 0.4, G4], [1.2, 0.4, G4], [1.6, 0.4, A4], [2.0, 0.4, A4], [2.4, 0.8, G4],
      [3.2, 0.4, F4], [3.6, 0.4, F4], [4.0, 0.4, E4], [4.4, 0.4, E4], [4.8, 0.4, D4], [5.2, 0.4, D4], [5.6, 0.8, C4],
      [6.4, 0.4, G4], [6.8, 0.4, G4], [7.2, 0.4, F4], [7.6, 0.4, F4], [8.0, 0.4, E4], [8.4, 0.4, E4], [8.8, 0.8, D4],
      [9.6, 0.4, G4], [10.0, 0.4, G4], [10.4, 0.4, F4], [10.8, 0.4, F4], [11.2, 0.4, E4], [11.6, 0.4, E4], [12.0, 0.8, D4],
    ]),
  },
];

export function getSong(id: string): Song | undefined {
  return SONGS.find((s) => s.id === id);
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function songDuration(song: Song): number {
  let max = 0;
  for (const n of song.notes) max = Math.max(max, n.start + n.duration);
  return max;
}
