export type Language = "es" | "en";
export type BotDifficulty = "calm" | "fast" | "nightmare";
export const BOT_LEVELS = {
  calm: { min: 35, max: 65, error: 0.05, pause: 420 },
  fast: { min: 65, max: 100, error: 0.025, pause: 200 },
  nightmare: { min: 95, max: 135, error: 0.01, pause: 100 },
} as const;
export type Player = {
  playerId: string;
  nickname: string;
  color: string;
  ready: boolean;
  joinedAt: number;
  isHost: boolean;
  bot?: boolean;
};
export type Racer = Player & {
  chars: number;
  keystrokes: number;
  status: "running" | "escaped" | "caught";
  finishedAt: number | null;
  escapeOrder: number | null;
  stumbleAt: number;
  streak: number;
};
export type Race = {
  id: string;
  phase: "countdown" | "racing" | "results";
  story: string;
  language: Language;
  startAt: number;
  lastTick: number;
  finishedAt: number | null;
  racers: Racer[];
  monster: number;
  fury: number;
  activeFury: number;
  warningUntil: number;
};
export type Progress = {
  playerId: string;
  raceId: string;
  chars: number;
  keystrokes: number;
  streak?: number;
};

export const COLORS = ["#b9f477", "#74d9f5", "#c39aff", "#ffb56a", "#f98baa"];
export const STORIES: Record<Language, string[]> = {
  es: [
    "Entras al bosque y oyes tu nombre entre los árboles. Miras atrás, pero tu sombra sigue caminando. Ahora algo escribe con tinta negra sobre tu piel.",
    "Abres la puerta y ves tu casa vacía. El reloj se detiene cuando alguien ríe debajo de la mesa. Una mano oscura empieza a escribir tu nombre.",
    "Corres hacia la luz al final del bosque. Las ramas rozan tu rostro y susurran que pares. Al acercarte descubres que la luz es un ojo abierto.",
    "Lees una nota que alguien dejó debajo de tu cama. Dice que no mires hacia el techo esta noche. Entonces una gota de tinta cae sobre el papel.",
  ],
  en: [
    "You enter the woods and hear your name between the trees. You look back but your shadow keeps walking. Now something writes in black ink across your skin.",
    "You open the door and find your house empty. The clock stops when someone laughs under the table. A dark hand slowly starts to write your name.",
    "You run toward a pale light deep inside the forest. The branches touch your face and whisper your name. You step closer and discover a wide open eye.",
    "You find a note that someone left underneath your bed. It says you must not look up at the ceiling tonight. Then black ink falls on the page.",
  ],
};

export function normalizeKey(key: string): string {
  return key
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
export function displayText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}
export function typingText(text: string): string {
  return normalizeKey(displayText(text));
}
export function accuracy(racer: Pick<Racer, "chars" | "keystrokes">): number {
  return racer.keystrokes
    ? Math.round((racer.chars / racer.keystrokes) * 100)
    : 100;
}
export function wpm(
  racer: Pick<Racer, "chars" | "finishedAt">,
  elapsed: number,
): number {
  return Math.round(
    racer.chars / 5 / (Math.max(1000, racer.finishedAt ?? elapsed) / 60000),
  );
}
export function createRace(
  players: Player[],
  language: Language,
  now: number,
  story?: string,
): Race {
  return {
    id: crypto.randomUUID(),
    phase: "countdown",
    language,
    story:
      story ??
      STORIES[language][Math.floor(Math.random() * STORIES[language].length)],
    startAt: now + 3000,
    lastTick: now + 3000,
    finishedAt: null,
    racers: players.map((p) => ({
      ...p,
      chars: 0,
      keystrokes: 0,
      status: "running",
      finishedAt: null,
      escapeOrder: null,
      stumbleAt: 0,
      streak: 0,
    })),
    monster: 0,
    fury: 0,
    activeFury: 0,
    warningUntil: 0,
  };
}
export function applyProgress(
  race: Race,
  progress: Progress,
  now: number,
): Race {
  if (
    progress.raceId !== race.id ||
    race.phase === "results" ||
    now < race.startAt
  )
    return race;
  const racer = race.racers.find((p) => p.playerId === progress.playerId);
  const total = typingText(race.story).length;
  if (
    !racer ||
    racer.status !== "running" ||
    !Number.isInteger(progress.chars) ||
    !Number.isInteger(progress.keystrokes) ||
    progress.chars < racer.chars ||
    progress.chars > total ||
    progress.keystrokes < Math.max(progress.chars, racer.keystrokes) ||
    progress.keystrokes > 50000
  )
    return race;
  const escaped = progress.chars === total;
  const changed = {
    ...racer,
    chars: progress.chars,
    keystrokes: progress.keystrokes,
    streak:
      Number.isInteger(progress.streak) &&
      progress.streak! >= 0 &&
      progress.streak! <= progress.chars
        ? progress.streak!
        : progress.keystrokes - progress.chars > racer.keystrokes - racer.chars
          ? 0
          : (racer.streak || 0) + progress.chars - racer.chars,
    status: escaped ? ("escaped" as const) : ("running" as const),
    finishedAt: escaped ? Math.max(1, now - race.startAt) : null,
    escapeOrder: escaped
      ? race.racers.filter((p) => p.status === "escaped").length + 1
      : null,
    stumbleAt:
      progress.keystrokes - progress.chars > racer.keystrokes - racer.chars
        ? now
        : racer.stumbleAt,
  };
  const next: Race = {
    ...race,
    racers: race.racers.map((p) =>
      p.playerId === racer.playerId ? changed : p,
    ),
    fury: race.fury + (escaped ? 1 : 0),
    warningUntil: escaped ? now + 1000 : race.warningUntil,
  };
  return finishIfDone(next, now);
}
function finishIfDone(race: Race, now: number): Race {
  return race.racers.every((p) => p.status !== "running")
    ? { ...race, phase: "results", finishedAt: now - race.startAt }
    : race;
}
export function tickRace(
  race: Race,
  now: number,
  connectedIds?: Set<string>,
): Race {
  if (race.phase === "results" || now < race.startAt) return race;
  const activeFury = now >= race.warningUntil ? race.fury : race.activeFury;
  const delta = Math.max(0, now - Math.max(race.lastTick, race.startAt + 5000));
  const monster = Math.min(
    1,
    race.monster + (delta / 52000) * (1 + activeFury * 0.12),
  );
  const racers = race.racers.map((p) =>
    p.status === "running" &&
    ((now > race.startAt + 5000 &&
      monster >= p.chars / typingText(race.story).length) ||
      (connectedIds && !p.bot && !connectedIds.has(p.playerId)))
      ? {
          ...p,
          status: "caught" as const,
          finishedAt: Math.max(1, now - race.startAt),
        }
      : p,
  );
  return finishIfDone(
    { ...race, phase: "racing", lastTick: now, activeFury, monster, racers },
    now,
  );
}
export function rankRacers(racers: Racer[]): Racer[] {
  return [...racers].sort((a, b) => {
    if (a.status === "escaped" && b.status === "escaped")
      return (a.escapeOrder ?? 0) - (b.escapeOrder ?? 0);
    if (a.status === "escaped") return -1;
    if (b.status === "escaped") return 1;
    return (
      b.chars - a.chars ||
      (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity) ||
      a.joinedAt - b.joinedAt
    );
  });
}
