import type { RealtimeChannel } from "@supabase/supabase-js";
import { createRealtimeClient, supabase } from "./supabase";
import {
  COLORS,
  BOT_LEVELS,
  applyProgress,
  createRace,
  tickRace,
  typingText,
} from "./game";
import type { BotDifficulty, Language, Player, Progress, Race } from "./game";

export type RoomView = {
  code: string;
  connection: "connecting" | "connected" | "disconnected";
  players: Player[];
  hostId: string;
  language: Language;
  race: Race | null;
  error: string;
  hostLost: boolean;
  received: number;
  timeOffset: number;
  publicRoom: boolean;
  quickStartAt: number;
  botDifficulty: BotDifficulty;
  admission: "pending" | "admitted" | "rejected";
};
type Envelope = { senderId: string; raceId?: string; [key: string]: unknown };
type RoomSnapshot = {
  players: Player[];
  hostId: string;
  language: Language;
  race: Race | null;
  time: number;
  publicRoom: boolean;
  quickStartAt: number;
  botDifficulty: BotDifficulty;
};
type DirectoryEntry = {
  code: string;
  players: number;
  phase: string;
  language: Language;
  createdAt: number;
  updatedAt: number;
  quickStartAt: number;
};

export async function findQuickRoom(
  language: Language,
): Promise<string | undefined> {
  if (!supabase) throw new Error("Supabase unavailable");
  const channel = supabase.channel(`mancha:directory:${language}`, {
    config: { presence: { key: crypto.randomUUID() } },
  });
  channel.on("presence", { event: "sync" }, () => {});
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () =>
          reject(
            new Error("No se pudo conectar a Realtime. Inténtalo de nuevo."),
          ),
        8000,
      );
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          clearTimeout(timeout);
          setTimeout(resolve, 800);
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(timeout);
          reject(
            new Error("No se pudo conectar a Realtime. Inténtalo de nuevo."),
          );
        }
      });
    });
    return Object.values(channel.presenceState<DirectoryEntry>())
      .flat()
      .filter(
        (p) =>
          /^[A-Z0-9]{6}$/.test(p.code) &&
          p.language === language &&
          p.phase === "lobby" &&
          p.players < 5 &&
          p.updatedAt > Date.now() - 6000 &&
          p.quickStartAt > Date.now() + 500,
      )
      .sort((a, b) => a.createdAt - b.createdAt)[0]?.code;
  } finally {
    await supabase.removeChannel(channel);
  }
}

export function makeCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => chars[n % chars.length],
  ).join("");
}
export class GameRoom {
  me: Player;
  private client = createRealtimeClient();
  private channel: RealtimeChannel | null = null;
  private listeners = new Set<() => void>();
  private view: RoomView;
  private timer: ReturnType<typeof setInterval> | null = null;
  private joinTimeout: ReturnType<typeof setTimeout> | null = null;
  private lastSnapshot = 0;
  private lastDirectoryTrack = 0;
  private disposed = false;
  private everConnected = false;
  private seenHost = false;
  private connectedIds = new Set<string>();
  private bots: Player[] = [];
  private botClocks = new Map<
    string,
    { wpm: number; fraction: number; last: number; pauseUntil: number }
  >();
  private directory: RealtimeChannel | null = null;
  private practicePending: boolean;
  private disposing: Promise<void> | null = null;
  private lastHostRequest = 0;
  private lastHostUpdate = Date.now();

  constructor(
    code: string,
    nickname: string,
    language: Language,
    isHost: boolean,
    publicRoom = false,
    practice = false,
    botDifficulty: BotDifficulty = "fast",
  ) {
    this.practicePending = practice;
    this.me = {
      playerId: crypto.randomUUID(),
      nickname: nickname.trim().slice(0, 18),
      color: COLORS[0],
      ready: publicRoom || practice,
      joinedAt: Date.now(),
      isHost,
    };
    this.view = {
      code,
      connection: "connecting",
      players: [],
      hostId: isHost ? this.me.playerId : "",
      language,
      race: null,
      error: "",
      hostLost: false,
      received: 0,
      timeOffset: 0,
      publicRoom,
      quickStartAt: publicRoom && isHost ? Date.now() + 10000 : 0,
      botDifficulty,
      admission: "pending",
    };
  }
  getSnapshot = (): RoomView => this.view;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(patch: Partial<RoomView>) {
    if (this.disposed) return;
    this.view = { ...this.view, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  get isHost() {
    return this.view.hostId === this.me.playerId;
  }
  async connect() {
    if (this.disposed) return;
    if (!this.client)
      return this.update({
        error: "Falta configurar Supabase.",
        connection: "disconnected",
      });
    const channel = this.client.channel(`mancha:${this.view.code}`, {
      config: {
        presence: { key: this.me.playerId },
        broadcast: { self: false, ack: false },
      },
    });
    this.channel = channel;
    channel
      .on("presence", { event: "sync" }, () => this.syncPresence())
      .on("broadcast", { event: "*" }, ({ event, payload }) =>
        this.receive(event, payload),
      )
      .subscribe(async (state) => {
        if (this.disposed) return;
        if (state === "SUBSCRIBED") {
          if (
            this.everConnected &&
            this.view.race &&
            this.view.race.phase !== "results"
          ) {
            this.update({
              hostLost: true,
              error:
                this.view.language === "es"
                  ? "La conexión se interrumpió. Vuelve al lobby para una carrera justa."
                  : "Connection interrupted. Return to the lobby for a fair race.",
            });
          }
          this.everConnected = true;
          this.update({ connection: "connected" });
          await channel.track(this.me);
          if (this.disposed) return;
          this.send("player_joined", { player: this.me });
          if (this.isHost) this.broadcastSnapshot("room_state");
          else this.send("request_state", {});
          if (this.isHost && this.view.publicRoom && !this.directory)
            this.connectDirectory();
        } else if (
          state === "CHANNEL_ERROR" ||
          state === "TIMED_OUT" ||
          state === "CLOSED"
        ) {
          this.update({
            connection: "disconnected",
            error:
              this.view.language === "es"
                ? "Conexión perdida. Intentando reconectar…"
                : "Connection lost. Reconnecting…",
          });
        }
      });
    this.joinTimeout = setTimeout(() => {
      if (!this.disposed && this.view.admission === "pending") {
        this.update({
          admission: "rejected",
          error:
            this.view.language === "es"
              ? "La sala no existe, está llena o la partida ya comenzó. Verifica el código."
              : "Room not found, full, or race already started. Check the code.",
        });
      }
    }, 9000);
    this.timer = setInterval(() => this.tick(), 100);
  }
  private send(event: string, data: Record<string, unknown>) {
    if (this.disposed || this.view.connection !== "connected") return;
    void this.channel?.send({
      type: "broadcast",
      event,
      payload: { ...data, senderId: this.me.playerId },
    });
  }
  private syncPresence() {
    if (this.disposed) return;
    const raw = Object.values(this.channel?.presenceState<Player>() ?? {})
      .flat()
      .filter(
        (p) =>
          typeof p.playerId === "string" &&
          typeof p.nickname === "string" &&
          Number.isFinite(p.joinedAt),
      );
    const humans = [...new Map(raw.map((p) => [p.playerId, p])).values()].sort(
      (a, b) =>
        Number(b.isHost) - Number(a.isHost) ||
        a.joinedAt - b.joinedAt ||
        a.playerId.localeCompare(b.playerId),
    );
    this.connectedIds = new Set(humans.map((p) => p.playerId));
    const originalHost = humans.find((p) => p.isHost);
    if (originalHost && !this.view.hostId)
      this.update({ hostId: originalHost.playerId });
    if (originalHost?.playerId === this.view.hostId) this.seenHost = true;
    if (
      this.view.hostId &&
      this.seenHost &&
      !this.connectedIds.has(this.view.hostId)
    ) {
      this.update({
        hostLost: true,
        error:
          this.view.language === "es"
            ? "El anfitrión se desconectó. Regresa al lobby para crear una nueva ronda."
            : "The host disconnected. Return to the lobby to start a new round.",
      });
      return;
    }
    if (this.isHost) {
      const colors = new Map(
        this.view.players.map((p) => [p.playerId, p.color]),
      );
      const taken = new Set(
        [...humans, ...this.bots]
          .filter((p) => colors.has(p.playerId))
          .map((p) => colors.get(p.playerId)!),
      );
      const admittedHumans = humans.slice(0, 5 - this.bots.length);
      const players = [...admittedHumans, ...this.bots].map((p) => {
        let color = colors.get(p.playerId);
        if (!color) {
          color = COLORS.find((c) => !taken.has(c)) ?? COLORS[0];
          taken.add(color);
        }
        return {
          playerId: p.playerId,
          nickname: p.nickname.slice(0, 18),
          ready: Boolean(p.ready),
          joinedAt: p.joinedAt,
          isHost: p.playerId === this.me.playerId,
          color,
          bot: Boolean(p.bot),
        };
      });
      this.update({
        players,
        admission: players.some((p) => p.playerId === this.me.playerId)
          ? "admitted"
          : this.view.admission,
      });
      this.broadcastSnapshot("room_state");
      humans
        .slice(5 - this.bots.length)
        .forEach((p) =>
          this.send("join_rejected", { targetId: p.playerId, reason: "full" }),
        );
    }
  }
  private snapshot(): RoomSnapshot {
    return {
      players: this.view.players,
      hostId: this.view.hostId,
      language: this.view.language,
      race: this.view.race,
      time: Date.now(),
      publicRoom: this.view.publicRoom,
      quickStartAt: this.view.quickStartAt,
      botDifficulty: this.view.botDifficulty,
    };
  }
  private broadcastSnapshot(event = "monster_state") {
    this.send(event, { snapshot: this.snapshot(), raceId: this.view.race?.id });
  }
  private receive(event: string, data: Envelope) {
    if (!data || typeof data.senderId !== "string" || this.disposed) return;
    this.update({ received: this.view.received + 1 });
    if (this.isHost) {
      if (event === "player_joined" || event === "request_state") {
        if (
          this.view.race &&
          !this.view.race.racers.some((p) => p.playerId === data.senderId)
        )
          this.send("join_rejected", {
            targetId: data.senderId,
            reason: "started",
          });
        else this.broadcastSnapshot("room_state");
      }
      if (
        event === "progress" &&
        this.view.race &&
        data.playerId === data.senderId &&
        this.connectedIds.has(data.senderId)
      ) {
        this.acceptProgress(data as unknown as Progress);
      }
      // Socket messages continue to arrive when browsers throttle background timers.
      if (
        (event === "request_state" ||
          event === "request_start" ||
          event === "player_ready" ||
          event === "progress") &&
        this.connectedIds.has(data.senderId)
      )
        this.tick();
    }
    if (data.senderId !== this.view.hostId) return;
    if (event === "join_rejected" && data.targetId === this.me.playerId) {
      this.update({
        admission: "rejected",
        error:
          this.view.language === "es"
            ? "Esta sala está llena o la carrera ya comenzó."
            : "Room full or race already started.",
      });
      return;
    }
    if (data.snapshot && typeof data.snapshot === "object") {
      const snapshot = data.snapshot as RoomSnapshot;
      if (
        snapshot.hostId !== this.view.hostId ||
        !Array.isArray(snapshot.players)
      )
        return;
      const admitted = snapshot.players.some(
        (p) => p.playerId === this.me.playerId,
      );
      this.lastHostUpdate = Date.now();
      if (
        snapshot.race &&
        !snapshot.race.racers.some((p) => p.playerId === this.me.playerId)
      ) {
        this.update({
          admission: "rejected",
          error:
            this.view.language === "es"
              ? "La carrera ya comenzó. Espera la siguiente ronda."
              : "Race already started. Wait for the next round.",
        });
        return;
      }
      if (admitted && this.joinTimeout) clearTimeout(this.joinTimeout);
      const self = snapshot.players.find(
        (p) => p.playerId === this.me.playerId,
      );
      if (
        self &&
        (self.color !== this.me.color ||
          (snapshot.publicRoom && !this.me.ready))
      ) {
        this.me = {
          ...this.me,
          color: self.color,
          ready: snapshot.publicRoom || this.me.ready,
        };
        void this.channel?.track(this.me);
      }
      this.update({
        players: snapshot.players,
        language: snapshot.language,
        race: snapshot.race,
        timeOffset: snapshot.time - Date.now(),
        error: admitted ? "" : this.view.error,
        publicRoom: snapshot.publicRoom,
        quickStartAt: snapshot.quickStartAt,
        botDifficulty: snapshot.botDifficulty || this.view.botDifficulty,
        admission: admitted ? "admitted" : this.view.admission,
      });
    }
  }
  private acceptProgress(progress: Progress) {
    const race = this.view.race;
    if (!race) return;
    const next = applyProgress(race, progress, Date.now());
    if (next === race) return;
    const before = race.racers.find((p) => p.playerId === progress.playerId)!;
    const after = next.racers.find((p) => p.playerId === progress.playerId)!;
    this.update({ race: next });
    if (after.status === "escaped" && before.status !== "escaped")
      this.broadcastSnapshot("player_escaped");
    if (after.stumbleAt !== before.stumbleAt)
      this.send("player_stumble", {
        playerId: after.playerId,
        raceId: race.id,
      });
    if (next.phase === "results") this.broadcastSnapshot("race_finished");
  }
  progress(chars: number, keystrokes: number, streak = 0) {
    if (
      !this.view.race ||
      this.view.hostLost ||
      this.view.connection !== "connected"
    )
      return;
    const progress = {
      playerId: this.me.playerId,
      raceId: this.view.race.id,
      chars,
      keystrokes,
      streak,
    };
    if (this.isHost) this.acceptProgress(progress);
    this.send("progress", progress);
  }
  private tick() {
    if (
      this.disposed ||
      this.view.hostLost ||
      this.view.connection !== "connected"
    )
      return;
    const now = Date.now();
    if (!this.isHost) {
      if (
        this.view.admission === "admitted" &&
        this.view.race?.phase !== "results" &&
        now - this.lastHostUpdate > 10000
      ) {
        this.update({
          hostLost: true,
          error:
            this.view.language === "es"
              ? "El anfitrión no responde. Crea una nueva sala para continuar."
              : "The host is not responding. Create a new room to continue.",
        });
        return;
      }
      // The foreground player asks the host to advance; authority stays with the host.
      if (
        this.view.admission === "admitted" &&
        now - this.lastHostRequest >= 1000 &&
        ((this.view.publicRoom &&
          !this.view.race &&
          now + this.view.timeOffset >= this.view.quickStartAt) ||
          (this.view.race?.phase !== "results" &&
            now - this.lastHostUpdate > 1500))
      ) {
        this.lastHostRequest = now;
        this.send(this.view.race ? "request_state" : "request_start", {});
      }
      return;
    }
    if (
      this.practicePending &&
      !this.view.race &&
      this.view.players.some((p) => p.playerId === this.me.playerId)
    ) {
      this.practicePending = false;
      while (this.view.players.length < 5) this.addBot();
      this.start();
    }
    if (
      this.view.publicRoom &&
      !this.view.race &&
      now >= this.view.quickStartAt &&
      this.view.players.length > 0
    ) {
      while (this.view.players.length < 5) this.addBot();
      this.start();
    }
    if (this.view.race && this.view.race.phase !== "results") {
      this.tickBots(now);
      const before = this.view.race;
      const next = tickRace(before, now, this.connectedIds);
      if (before !== next) {
        this.update({ race: next });
        if (
          next.racers.some(
            (p, i) =>
              p.status === "caught" && before.racers[i].status !== "caught",
          )
        )
          this.broadcastSnapshot("player_caught");
        if (next.phase === "results") this.broadcastSnapshot("race_finished");
      }
    }
    if (
      now - this.lastSnapshot >
      (this.view.race?.phase === "racing" ||
      this.view.race?.phase === "countdown"
        ? 200
        : 1500)
    ) {
      this.broadcastSnapshot(this.view.race ? "monster_state" : "room_state");
      this.lastSnapshot = now;
      if (this.directory && now - this.lastDirectoryTrack >= 1500) {
        this.lastDirectoryTrack = now;
        void this.directory.track({
          code: this.view.code,
          players: this.view.players.length,
          phase: this.view.race ? this.view.race.phase : "lobby",
          language: this.view.language,
          createdAt: this.me.joinedAt,
          updatedAt: now,
          quickStartAt: this.view.quickStartAt,
        });
      }
    }
  }
  setReady() {
    if (this.view.publicRoom) return;
    this.me = { ...this.me, ready: !this.me.ready };
    void this.channel?.track(this.me);
    this.send("player_ready", { ready: this.me.ready });
  }
  setLanguage(language: Language) {
    if (!this.isHost || this.view.race || this.view.publicRoom) return;
    this.update({ language });
    this.broadcastSnapshot("room_state");
  }
  start() {
    if (
      !this.isHost ||
      this.view.race ||
      this.view.players.length < 2 ||
      this.view.players.length > 5 ||
      !this.view.players.every((p) => p.ready)
    )
      return;
    const race = createRace(this.view.players, this.view.language, Date.now());
    const level = BOT_LEVELS[this.view.botDifficulty];
    this.botClocks.clear();
    this.bots.forEach((p, index) =>
      this.botClocks.set(p.playerId, {
        wpm:
          level.min +
          (level.max - level.min) * (index === 0 ? 0.95 : Math.random()),
        fraction: 0,
        last: race.startAt,
        pauseUntil: race.startAt + 250 + Math.random() * 500,
      }),
    );
    this.update({ race });
    this.broadcastSnapshot("race_start");
  }
  rematch() {
    if (!this.isHost || this.view.race?.phase !== "results") return;
    this.update({
      race: null,
      quickStartAt: this.view.publicRoom ? Date.now() + 10000 : 0,
    });
    this.broadcastSnapshot("rematch");
  }
  setBotDifficulty(botDifficulty: BotDifficulty) {
    if (!this.isHost || this.view.race || !BOT_LEVELS[botDifficulty]) return;
    this.update({ botDifficulty });
    this.broadcastSnapshot("room_state");
  }
  addBot() {
    if (!this.isHost || this.view.race || this.view.players.length >= 5) return;
    const names = ["Eco", "Niebla", "Cuervo", "Sombra", "Ceniza"];
    const bot: Player = {
      playerId: `bot:${crypto.randomUUID()}`,
      nickname:
        names.find((name) => !this.bots.some((p) => p.nickname === name)) ||
        "Eco",
      color:
        COLORS.find((c) => !this.view.players.some((p) => p.color === c)) ||
        COLORS[0],
      ready: true,
      joinedAt: Date.now() + this.bots.length,
      isHost: false,
      bot: true,
    };
    this.bots.push(bot);
    this.syncPresence();
  }
  removeBot(playerId: string) {
    if (!this.isHost || this.view.race) return;
    this.bots = this.bots.filter((p) => p.playerId !== playerId);
    this.syncPresence();
  }
  private tickBots(now: number) {
    if (!this.view.race || now < this.view.race.startAt) return;
    const race = this.view.race;
    const level = BOT_LEVELS[this.view.botDifficulty];
    for (const bot of race.racers.filter(
      (p) => p.bot && p.status === "running",
    )) {
      const clock = this.botClocks.get(bot.playerId);
      if (!clock) continue;
      const delta = Math.max(0, now - clock.last);
      clock.last = now;
      if (now < clock.pauseUntil) continue;
      clock.fraction += (delta / 60000) * clock.wpm * 5;
      const chars = Math.floor(clock.fraction);
      if (!chars) continue;
      clock.fraction -= chars;
      if (Math.random() < level.error) {
        clock.pauseUntil = now + level.pause * (0.5 + Math.random());
        this.acceptProgress({
          playerId: bot.playerId,
          raceId: race.id,
          chars: bot.chars,
          keystrokes: bot.keystrokes + 1,
        });
      } else {
        const nextChars = Math.min(
          typingText(race.story).length,
          bot.chars + chars,
        );
        this.acceptProgress({
          playerId: bot.playerId,
          raceId: race.id,
          chars: nextChars,
          keystrokes: bot.keystrokes + nextChars - bot.chars,
        });
      }
    }
  }
  private connectDirectory() {
    if (!this.client) return;
    const channel = this.client.channel(
      `mancha:directory:${this.view.language}`,
      {
        config: { presence: { key: this.me.playerId } },
      },
    );
    channel.on("presence", { event: "sync" }, () => {});
    this.directory = channel;
    channel.subscribe((status) => {
      if (this.disposed) return;
      if (status === "SUBSCRIBED")
        void channel.track({
          code: this.view.code,
          players: this.view.players.length,
          phase: "lobby",
          language: this.view.language,
          createdAt: this.me.joinedAt,
          updatedAt: Date.now(),
          quickStartAt: this.view.quickStartAt,
        });
    });
  }
  dispose(): Promise<void> {
    if (this.disposing) return this.disposing;
    this.disposed = true;
    if (this.timer) clearInterval(this.timer);
    if (this.joinTimeout) clearTimeout(this.joinTimeout);
    this.listeners.clear();
    const client = this.client;
    this.disposing = (async () => {
      try {
        if (client) await client.removeAllChannels();
      } catch {
        /* Closing a failed connection must not block the next room. */
      } finally {
        client?.realtime.disconnect();
      }
    })();
    return this.disposing;
  }
}
