import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  Copy,
  Crown,
  DoorOpen,
  Globe2,
  Keyboard,
  Link,
  LoaderCircle,
  Radio,
  RotateCcw,
  Shield,
  Skull,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { configured } from "./supabase";
import { playSound, toggleSound } from "./sound";
import {
  accuracy,
  COLORS,
  displayText,
  normalizeKey,
  rankRacers,
  typingText,
  wpm,
} from "./game";
import type { BotDifficulty, Language, Race } from "./game";
import { findQuickRoom, GameRoom, makeCode } from "./room";
import type { RoomView } from "./room";

const STRINGS = {
  es: {
    live: "Multijugador en tiempo real",
    how: "Cómo jugar",
    eyebrow: "UN JUEGO DE TERROR. TU TECLADO ES LA SALIDA.",
    title: "Cada palabra",
    titleEnd: "te acerca a la luz.",
    intro:
      "El bosque está vivo. La tinta te persigue. Escribe la historia antes de que La Mancha borre la tuya.",
    play: "Entra al bosque",
    name: "Tu nombre",
    placeholder: "Nombre del corredor",
    language: "Idioma de la historia",
    create: "Crear sala privada",
    join: "Unirse con código",
    code: "Código de sala",
    quick: "Partida rápida",
    soon: "Próximamente",
    privacy: "Sin registro. Sin descargas. Solo tú y tu teclado.",
    oneStory: "Una historia. Una oportunidad.",
    step1: "Comparte la oscuridad",
    detail1: "Crea una sala e invita a tus amigos con el código.",
    step2: "Escribe. No te detengas.",
    detail2: "Cada letra correcta es un paso hacia la salida.",
    step3: "Escapa de La Mancha",
    detail3: "Cuando alguien escapa, la criatura acelera. Sigue escribiendo.",
    lobby: "El claro del bosque",
    lobbySub: "Respira. Una vez dentro, cada tecla cuenta.",
    invite: "INVITA A TU GRUPO",
    copy: "Copiar enlace",
    copied: "Copiado",
    runners: "Corredores",
    host: "ANFITRIÓN",
    you: "TÚ",
    ready: "Preparado",
    waiting: "Preparándose",
    empty: "Esperando un corredor…",
    readyButton: "Estoy preparado",
    start: "Entrar en la oscuridad",
    needPlayers: "Se necesitan al menos 2 jugadores.",
    needReady: "Todos deben estar preparados para comenzar.",
    waitHost: "Esperando al anfitrión…",
    leave: "Salir de la sala",
    connected: "Conectado a Realtime",
    connecting: "Conectando con el bosque…",
    disconnected: "Reconectando…",
    room: "SALA",
    race: "LA HUIDA",
    exit: "SALIDA",
    monster: "LA MANCHA",
    headStart: "La Mancha despierta en",
    fury: "FURIA",
    rage: "ALGUIEN ESCAPÓ. LA MANCHA SE ENFURECE.",
    prepare: "Prepara las manos",
    type: "ESCRIBE LA HISTORIA PARA AVANZAR",
    hint: "Sin tildes ni puntuación · Corrige un error pulsando la tecla correcta",
    focus: "Haz clic para seguir escribiendo",
    tap: "Toca para abrir el teclado",
    keyboard: "Teclado activo",
    characters: "CARACTERES",
    precision: "PRECISIÓN",
    errors: "ERRORES",
    escaped: "Escapó",
    caught: "Absorbido",
    escapedYou: "Encontraste la salida.",
    caughtYou: "La tinta te alcanzó.",
    watch: "La carrera continúa. Observa quién logra escapar.",
    hostLost: "Se perdió el rastro del anfitrión.",
    backLobby: "Volver al lobby",
    results: "Los que cruzaron el bosque",
    resultsSub:
      "Algunas historias llegan al final. Otras se quedan en la tinta.",
    ranking: "CLASIFICACIÓN FINAL",
    rematch: "Revancha",
    waitRematch: "Esperando la revancha del anfitrión…",
    skip: "Ver clasificación",
    setup: "Falta configurar Supabase en .env.local.",
    retry: "Volver a intentar",
    close: "Cerrar",
    footer: "HECHO PARA ESCRIBIR BAJO PRESIÓN.",
    friends: "O JUEGA CON AMIGOS",
    noStory: "No dejes que termine",
    yourStory: "tu historia.",
    raceTitle: "Que no se apague tu historia",
    same: "La misma historia. Distinto final.",
    codeError: "El código tiene 6 letras o números.",
  },
  en: {
    live: "Real-time multiplayer",
    how: "How to play",
    eyebrow: "A HORROR GAME. YOUR KEYBOARD IS THE WAY OUT.",
    title: "Every word",
    titleEnd: "brings you to the light.",
    intro:
      "The woods are alive. The ink is closing in. Type the story before the Ink Blot erases yours.",
    play: "Enter the woods",
    name: "Your name",
    placeholder: "Runner nickname",
    language: "Story language",
    create: "Create private room",
    join: "Join with code",
    code: "Room code",
    quick: "Quick play",
    soon: "Coming soon",
    privacy: "No account. No downloads. Just you and your keyboard.",
    oneStory: "One story. One chance.",
    step1: "Share the darkness",
    detail1: "Create a room and invite your friends with the code.",
    step2: "Type. Keep moving.",
    detail2: "Every correct letter is a step toward the exit.",
    step3: "Escape the Ink Blot",
    detail3: "When a runner escapes, the creature speeds up. Keep typing.",
    lobby: "The forest clearing",
    lobbySub: "Take a breath. Once inside, every keystroke counts.",
    invite: "INVITE YOUR GROUP",
    copy: "Copy invite link",
    copied: "Copied",
    runners: "Runners",
    host: "HOST",
    you: "YOU",
    ready: "Ready",
    waiting: "Getting ready",
    empty: "Waiting for a runner…",
    readyButton: "I'm ready",
    start: "Enter the darkness",
    needPlayers: "At least 2 players are needed.",
    needReady: "Everyone must be ready to begin.",
    waitHost: "Waiting for the host…",
    leave: "Leave room",
    connected: "Connected to Realtime",
    connecting: "Connecting to the forest…",
    disconnected: "Reconnecting…",
    room: "ROOM",
    race: "THE ESCAPE",
    exit: "EXIT",
    monster: "THE INK BLOT",
    headStart: "The Ink Blot wakes in",
    fury: "FURY",
    rage: "SOMEONE ESCAPED. THE INK BLOT GROWS ANGRY.",
    prepare: "Get your hands ready",
    type: "TYPE THE STORY TO MOVE",
    hint: "Ignore accents and punctuation · Correct mistakes by pressing the right key",
    focus: "Click here to keep typing",
    tap: "Tap to open keyboard",
    keyboard: "Keyboard active",
    characters: "CHARACTERS",
    precision: "ACCURACY",
    errors: "ERRORS",
    escaped: "Escaped",
    caught: "Absorbed",
    escapedYou: "You found the way out.",
    caughtYou: "The ink caught you.",
    watch: "The race continues. See who makes it out.",
    hostLost: "We lost the host in the woods.",
    backLobby: "Return to lobby",
    results: "Those who crossed the woods",
    resultsSub: "Some stories reach the end. Others stay in the ink.",
    ranking: "FINAL STANDINGS",
    rematch: "Race again",
    waitRematch: "Waiting for the host to race again…",
    skip: "Show standings",
    setup: "Configure Supabase in .env.local.",
    retry: "Try again",
    close: "Close",
    footer: "MADE FOR TYPING UNDER PRESSURE.",
    friends: "OR PLAY WITH FRIENDS",
    noStory: "Don’t let it finish",
    yourStory: "your story.",
    raceTitle: "Keep your story alive",
    same: "Same story. Different ending.",
    codeError: "Enter a 6-character room code.",
  },
};
const defaultNickname = `Jugador ${Math.floor(10 + Math.random() * 90)}`;
function readNickname() {
  try {
    return localStorage.getItem("mancha:nickname") || defaultNickname;
  } catch {
    return defaultNickname;
  }
}
function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function App() {
  const [language, setLanguage] = useState<Language>("es"),
    [room, setRoom] = useState<GameRoom | null>(null),
    [how, setHow] = useState(false);
  const [sound, setSound] = useState(false);
  const pendingDisconnect = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (!how) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHow(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [how]);
  const t = STRINGS[language];
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(
    () => () => {
      if (room) pendingDisconnect.current = room.dispose();
    },
    [room],
  );
  function enter(
    name: string,
    code?: string,
    publicRoom = false,
    practice = false,
    difficulty: BotDifficulty = "fast",
  ) {
    try {
      localStorage.setItem("mancha:nickname", name);
    } catch {
      /* optional */
    }
    const next = new GameRoom(
      code || makeCode(),
      name,
      language,
      !code,
      publicRoom,
      practice,
      difficulty,
    );
    setRoom(next);
    window.scrollTo(0, 0);
    history.replaceState({}, "", `?room=${next.getSnapshot().code}`);
    const previous = room ? room.dispose() : pendingDisconnect.current;
    pendingDisconnect.current = previous;
    void previous.then(() => next.connect());
  }
  function leave() {
    if (room) pendingDisconnect.current = room.dispose();
    setRoom(null);
    window.scrollTo(0, 0);
    history.replaceState({}, "", location.pathname);
  }
  function recover() {
    const name = room?.me.nickname || readNickname();
    if (room) void room.dispose();
    enter(name);
  }
  return (
    <div className="app-shell">
      <header className="site-header">
        <a
          className="brand"
          href="/"
          onClick={(e) => {
            e.preventDefault();
            leave();
          }}
          aria-label="Escape de La Mancha — Inicio"
        >
          <span className="brand-icon">
            <Zap size={23} fill="currentColor" />
          </span>
          <span>
            ESCAPE DE
            <span className="brand-name">
              LA MANCHA<span className="lime">.</span>
            </span>
          </span>
        </a>
        <nav>
          <button
            className="icon-button sound-toggle"
            aria-label={
              language === "es"
                ? sound
                  ? "Desactivar sonido"
                  : "Activar sonido"
                : sound
                  ? "Mute sound"
                  : "Enable sound"
            }
            aria-pressed={sound}
            onClick={() => {
              setSound(toggleSound());
              playSound("key");
            }}
          >
            {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button className="text-button how-link" onClick={() => setHow(true)}>
            <Keyboard size={16} />
            {t.how}
          </button>
          <span className="header-divider" />
          <button
            className="language-button"
            onClick={() => setLanguage((p) => (p === "es" ? "en" : "es"))}
            aria-label={
              language === "es" ? "Switch to English" : "Cambiar a español"
            }
          >
            <Globe2 size={15} />
            {language.toUpperCase()}
            <span>⌄</span>
          </button>
          <span className="header-live">
            <i className="status-dot" />
            LIVE
          </span>
        </nav>
      </header>
      {room ? (
        <RoomScreen
          key={room.me.playerId}
          room={room}
          language={language}
          onLeave={leave}
          onRecover={recover}
        />
      ) : (
        <Home
          language={language}
          setLanguage={setLanguage}
          enter={enter}
          beforeMatch={() => pendingDisconnect.current}
        />
      )}
      <footer className="site-footer">
        <span>
          <i className="status-dot" />
          POWERED BY <strong>SUPABASE REALTIME</strong>
        </span>
        <span>{t.footer}</span>
        <a
          href="https://github.com/drahcirok/escape-de-la-mancha"
          target="_blank"
          rel="noreferrer"
        >
          GITHUB ↗
        </a>
      </footer>
      {how && (
        <div className="modal-backdrop" onClick={() => setHow(false)}>
          <section
            className="how-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="icon-button close-modal"
              aria-label={t.close}
              onClick={() => setHow(false)}
            >
              <X size={20} />
            </button>
            <p className="eyebrow">SURVIVAL GUIDE</p>
            <h2 id="how-title">{t.how}</h2>
            {[1, 2, 3].map((i) => (
              <div className="how-step" key={i}>
                <span>0{i}</span>
                <div>
                  <h3>{t[`step${i}` as "step1"]}</h3>
                  <p>{t[`detail${i}` as "detail1"]}</p>
                </div>
              </div>
            ))}
            <p className="muted">{t.hint}</p>
            <button className="button primary" onClick={() => setHow(false)}>
              {t.play}
              <ArrowRight size={18} />
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
function Home({
  language,
  setLanguage,
  enter,
  beforeMatch,
}: {
  language: Language;
  setLanguage: (l: Language) => void;
  beforeMatch: () => Promise<void>;
  enter: (
    name: string,
    code?: string,
    publicRoom?: boolean,
    practice?: boolean,
    difficulty?: BotDifficulty,
  ) => void;
}) {
  const t = STRINGS[language],
    query = new URLSearchParams(location.search);
  const [name, setName] = useState(readNickname),
    [mode, setMode] = useState<"create" | "join">(
      query.has("room") ? "join" : "create",
    ),
    [code, setCode] = useState(query.get("room")?.slice(0, 6) || ""),
    [error, setError] = useState(""),
    [matching, setMatching] = useState(false),
    [difficulty, setDifficulty] = useState<BotDifficulty>("fast");
  async function quickPlay() {
    if (!name.trim() || matching) return;
    setMatching(true);
    setError("");
    try {
      await beforeMatch();
      const code = await findQuickRoom(language);
      enter(name.trim(), code, true, false, difficulty);
    } catch (error) {
      setError(error instanceof Error ? error.message : t.retry);
      setMatching(false);
    }
  }
  function submit() {
    if (!name.trim()) return;
    if (mode === "join" && !/^[A-Z0-9]{6}$/.test(code))
      return setError(t.codeError);
    enter(
      name.trim(),
      mode === "join" ? code : undefined,
      false,
      false,
      difficulty,
    );
  }
  return (
    <main className="home-page">
      <section className="home-intro">
        <div className="live-pill">
          <i className="status-dot" />
          {t.live}
          <span />
          2–5 PLAYERS
        </div>
        <p className="eyebrow intro-eyebrow">{t.eyebrow}</p>
        <h1>
          {t.title}
          <br />
          <span>{t.titleEnd}</span>
        </h1>
        <p className="intro-description">{t.intro}</p>
      </section>
      <div className="home-grid">
        <section className="play-panel">
          <div className="panel-heading">
            <span className="small-icon">
              <Keyboard size={20} />
            </span>
            <div>
              <h2>{t.play}</h2>
              <p>{t.oneStory}</p>
            </div>
            <span className="corner-index">01 / PLAY</span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <label className="field-label" htmlFor="nickname">
              {t.name}
              <span>18 MAX</span>
            </label>
            <div className="input-wrap">
              <Users size={17} />
              <input
                id="nickname"
                placeholder={t.placeholder}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={18}
                autoComplete="nickname"
                required
              />
            </div>
            <div className="field-row">
              <span className="field-label">{t.language}</span>
              <div className="language-toggle">
                <button
                  type="button"
                  className={language === "es" ? "selected" : ""}
                  onClick={() => setLanguage("es")}
                >
                  ES <span>Español</span>
                </button>
                <button
                  type="button"
                  className={language === "en" ? "selected" : ""}
                  onClick={() => setLanguage("en")}
                >
                  EN <span>English</span>
                </button>
              </div>
            </div>
            <button
              className="button primary quick-button"
              disabled={!configured || !name.trim() || matching}
              type="button"
              onClick={() => void quickPlay()}
            >
              {matching ? (
                <LoaderCircle className="spinning" size={18} />
              ) : (
                <Zap size={18} />
              )}
              {matching
                ? language === "es"
                  ? "Buscando corredores…"
                  : "Finding runners…"
                : t.quick}
              <ArrowRight size={17} className="quick-arrow" />
            </button>
            <div className="quick-options">
              <p>
                {language === "es"
                  ? "¿No hay nadie? Completamos la sala con bots en 10s."
                  : "Nobody online? Bots fill empty slots in 10s."}
              </p>
              <div className="bot-level-row">
                <label htmlFor="bot-level">
                  {language === "es" ? "Nivel de bots" : "Bot difficulty"}
                </label>
                <select
                  id="bot-level"
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as BotDifficulty)
                  }
                >
                  <option value="calm">
                    {language === "es"
                      ? "Tranquilo · 35–65 WPM"
                      : "Calm · 35–65 WPM"}
                  </option>
                  <option value="fast">
                    {language === "es"
                      ? "Rápido · 65–100 WPM"
                      : "Fast · 65–100 WPM"}
                  </option>
                  <option value="nightmare">
                    {language === "es"
                      ? "Pesadilla · 95–135 WPM"
                      : "Nightmare · 95–135 WPM"}
                  </option>
                </select>
              </div>
              <button
                className="button solo-button"
                type="button"
                disabled={!configured || !name.trim() || matching}
                onClick={() =>
                  enter(name.trim(), undefined, false, true, difficulty)
                }
              >
                <Users size={15} />
                {language === "es" ? "Jugar con bots" : "Play with bots"}
                <span>1 vs 4 BOTS</span>
              </button>
            </div>
            <div className="or-divider">
              <span />
              {t.friends}
              <span />
            </div>
            <div className="room-tabs" role="tablist" aria-label={t.room}>
              <button
                role="tab"
                aria-selected={mode === "create"}
                type="button"
                className={mode === "create" ? "active" : ""}
                onClick={() => {
                  setMode("create");
                  setError("");
                }}
              >
                <Shield size={14} />
                {t.create}
              </button>
              <button
                role="tab"
                aria-selected={mode === "join"}
                type="button"
                className={mode === "join" ? "active" : ""}
                onClick={() => setMode("join")}
              >
                <Link size={14} />
                {t.join}
              </button>
            </div>
            {mode === "join" && (
              <>
                <label htmlFor="room-code" className="field-label">
                  {t.code}
                </label>
                <div className="input-wrap">
                  <span>#</span>
                  <input
                    id="room-code"
                    className="code-input"
                    value={code}
                    onChange={(e) =>
                      setCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                      )
                    }
                    placeholder="ABC123"
                    maxLength={6}
                    autoComplete="off"
                    required
                  />
                </div>
              </>
            )}
            <button
              type="submit"
              className="button secondary create-button"
              disabled={!configured || !name.trim() || matching}
            >
              {mode === "create" ? t.create : t.join}
              <ArrowRight size={17} />
            </button>
            {(!configured || error) && (
              <p role="alert" className="inline-error">
                {!configured ? t.setup : error}
              </p>
            )}
            <p className="privacy-note">
              <Shield size={12} />
              {t.privacy}
            </p>
          </form>
        </section>
        <section className="preview-panel">
          <div className="preview-topline">
            <span>
              <i className="red-dot" />
              EL BOSQUE · ZONA 01
            </span>
            <span>NO MIRES ATRÁS ↗</span>
          </div>
          <div className="home-scene">
            <div className="moon" />
            <div className="forest-layer distant" />
            <div className="forest-layer near" />
            <div className="scene-stars" />
            <div className="scene-ground" />
            <div className="preview-monster">
              <Monster />
            </div>
            <div className="preview-runner">
              <Runner color={COLORS[0]} />
            </div>
            <div className="exit-light">
              <span>{t.exit}</span>
              <i />
            </div>
            <span className="floating-key key-w">W</span>
            <span className="floating-key key-e">E</span>
            <span className="floating-key key-s">S</span>
            <div className="scene-caption">
              <span>THE INK IS ALIVE</span>
              <h3>
                {t.noStory}
                <br />
                <em>{t.yourStory}</em>
              </h3>
            </div>
          </div>
          <div className="preview-bottom">
            <span>
              <Keyboard size={15} />
              {t.oneStory}
            </span>
            <span>ARCADE / V.01</span>
          </div>
        </section>
      </div>
      <section className="how-cards">
        {[1, 2, 3].map((i) => (
          <article key={i}>
            <span>0{i}</span>
            <div>
              <h3>{t[`step${i}` as "step1"]}</h3>
              <p>{t[`detail${i}` as "detail1"]}</p>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
function RoomScreen({
  room,
  language,
  onLeave,
  onRecover,
}: {
  room: GameRoom;
  language: Language;
  onLeave: () => void;
  onRecover: () => void;
}) {
  const view = useSyncExternalStore(room.subscribe, room.getSnapshot),
    t = STRINGS[language];
  if (view.hostLost)
    return (
      <main className="center-page">
        <section className="notice-card">
          <Skull size={40} />
          <p className="eyebrow">SIGNAL LOST</p>
          <h1>{t.hostLost}</h1>
          <p>{view.error}</p>
          <button className="button primary" onClick={onRecover}>
            <RotateCcw size={18} />
            {t.backLobby}
          </button>
          <button className="text-button" onClick={onLeave}>
            {t.leave}
          </button>
        </section>
      </main>
    );
  if (view.admission !== "admitted")
    return (
      <main className="center-page">
        <section className="notice-card admission-card" aria-live="polite">
          {view.admission === "pending" ? (
            <LoaderCircle className="spinning" size={35} />
          ) : (
            <Users size={35} />
          )}
          <p className="eyebrow">
            {t.room} {view.code}
          </p>
          <h1>
            {view.admission === "pending"
              ? language === "es"
                ? "Confirmando tu entrada…"
                : "Confirming your place…"
              : language === "es"
                ? "No pudiste entrar a esta sala."
                : "You could not join this room."}
          </h1>
          {view.error && <p role="alert">{view.error}</p>}
          <button className="button primary" onClick={onRecover}>
            {language === "es" ? "Crear mi propia sala" : "Create my own room"}
            <ArrowRight size={17} />
          </button>
          <button className="text-button" onClick={onLeave}>
            {t.leave}
          </button>
        </section>
      </main>
    );
  return (
    <main className="room-page">
      <div className="room-topline">
        <button className="text-button" onClick={onLeave}>
          <ArrowLeft size={15} />
          {t.leave}
        </button>
        <div className={`connection-label ${view.connection}`}>
          <i />
          {view.connection === "connected"
            ? t.connected
            : view.connection === "connecting"
              ? t.connecting
              : t.disconnected}
          <span>
            {room.me.nickname} · {room.isHost ? t.host : t.you}
          </span>
        </div>
      </div>
      {view.error && (
        <div className="connection-error" role="alert">
          {view.error}
          <button className="text-button" onClick={onLeave}>
            {t.retry}
            <ArrowRight size={15} />
          </button>
        </div>
      )}
      {view.race ? (
        view.race.phase === "results" ? (
          <Results
            key={view.race.id}
            race={view.race}
            room={room}
            language={language}
            onLeave={onLeave}
          />
        ) : (
          <RaceScreen
            key={view.race.id}
            race={view.race}
            room={room}
            view={view}
            language={language}
          />
        )
      ) : (
        <Lobby room={room} view={view} language={language} />
      )}
    </main>
  );
}
function Lobby({
  room,
  view,
  language,
}: {
  room: GameRoom;
  view: RoomView;
  language: Language;
}) {
  const t = STRINGS[language],
    [copied, setCopied] = useState(false),
    me = view.players.find((p) => p.playerId === room.me.playerId);
  const now = useNow() + view.timeOffset;
  const canStart =
    view.connection === "connected" &&
    view.players.length >= 2 &&
    view.players.every((p) => p.ready);
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `${location.origin}/?room=${view.code}`,
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <>
      <div className="page-title">
        <p className="eyebrow">01 / THE CLEARING</p>
        <h1>
          {t.lobby}
          <span>.</span>
        </h1>
        <p>{t.lobbySub}</p>
      </div>
      <div className="lobby-grid">
        <section className="lobby-roster card">
          <div className="card-header">
            <h2>
              <Users size={19} />
              {t.runners}
              <span className="count-badge">{view.players.length}/5</span>
            </h2>
            <span className="eyebrow">PRESENCE / LIVE</span>
            {room.isHost && (
              <button
                className="button secondary add-bot"
                disabled={
                  view.players.length >= 5 || view.connection !== "connected"
                }
                onClick={() => room.addBot()}
              >
                <Users size={14} />
                {language === "es" ? "+ Añadir bot" : "+ Add bot"}
              </button>
            )}
          </div>
          <div className="lobby-actions">
            <button
              className={`button ${me?.ready ? "ready-selected" : "secondary"}`}
              onClick={() => room.setReady()}
              disabled={
                !me || view.connection !== "connected" || view.publicRoom
              }
            >
              {me?.ready ? <CheckCheck size={18} /> : <Check size={18} />}{" "}
              {me?.ready ? t.ready : t.readyButton}
            </button>
            {room.isHost ? (
              <button
                className="button primary"
                onClick={() => room.start()}
                disabled={!canStart}
              >
                {t.start}
                <ArrowRight size={18} />
              </button>
            ) : (
              <p className="waiting-host">
                <LoaderCircle size={15} />
                {view.publicRoom && now >= view.quickStartAt
                  ? language === "es"
                    ? "Solicitando inicio de carrera…"
                    : "Requesting race start…"
                  : `${t.waitHost} ${view.players.find((p) => p.isHost)?.nickname || ""}`}
              </p>
            )}
          </div>
          <p className="lobby-helper">
            {view.publicRoom
              ? language === "es"
                ? `Partida pública · Comienza en ${Math.max(0, Math.ceil((view.quickStartAt - now) / 1000))}s · Completaremos los espacios con bots.`
                : `Public match · Starts in ${Math.max(0, Math.ceil((view.quickStartAt - now) / 1000))}s · Bots fill empty slots.`
              : view.players.length < 2
                ? t.needPlayers
                : !canStart
                  ? t.needReady
                  : t.oneStory}
          </p>
          <div className="players-list">
            {Array.from({ length: 5 }, (_, i) => {
              const p = view.players[i];
              return p ? (
                <div
                  className="player-row"
                  key={p.playerId}
                  style={{ "--runner-color": p.color } as CSSProperties}
                >
                  <div className="avatar">
                    <Runner color={p.color} />
                  </div>
                  <div className="player-identity">
                    <strong>
                      {p.nickname}
                      {p.bot && <small className="bot-tag">BOT</small>}
                      {p.playerId === room.me.playerId && (
                        <small>{t.you}</small>
                      )}
                    </strong>
                    <span>
                      {p.isHost ? (
                        <>
                          <Crown size={11} />
                          {t.host}
                        </>
                      ) : (
                        `PLAYER 0${i + 1}`
                      )}
                    </span>
                  </div>
                  <span className={`ready-status ${p.ready ? "yes" : ""}`}>
                    {p.ready ? <Check size={14} /> : <i />}
                    {p.ready ? t.ready : t.waiting}
                  </span>
                  {p.bot && room.isHost && !view.publicRoom && (
                    <button
                      className="icon-button remove-bot"
                      aria-label={`${language === "es" ? "Quitar bot" : "Remove bot"} ${p.nickname}`}
                      onClick={() => room.removeBot(p.playerId)}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ) : (
                <div className="player-row empty-player" key={i}>
                  <div className="empty-avatar">+</div>
                  <span>{t.empty}</span>
                  <span className="slot-number">0{i + 1}</span>
                </div>
              );
            })}
          </div>
        </section>
        <aside>
          <section className="invite-card card">
            <p className="eyebrow">{t.invite}</p>
            <p className="invite-code" data-testid="room-code">
              {view.code}
            </p>
            <button className="button secondary" onClick={() => void copy()}>
              {copied ? <Check size={16} /> : <Copy size={16} />}{" "}
              {copied ? t.copied : t.copy}
            </button>
            <div className="share-url">
              <Link size={13} />
              <input
                aria-label={t.copy}
                readOnly
                value={`${location.origin}/?room=${view.code}`}
                onFocus={(e) => e.currentTarget.select()}
              />
            </div>
          </section>
          <section className="lobby-info card">
            <span className="small-icon">
              <Skull size={20} />
            </span>
            <h3>{t.same}</h3>
            <p>{t.detail3}</p>
            <div className="story-language">
              <Globe2 size={15} />
              <span>{t.language}</span>
              {room.isHost ? (
                <select
                  aria-label={t.language}
                  value={view.language}
                  disabled={view.publicRoom}
                  onChange={(e) => room.setLanguage(e.target.value as Language)}
                >
                  <option value="es">Español</option>
                  <option value="en">English</option>
                </select>
              ) : (
                <strong>
                  {view.language === "es" ? "Español" : "English"}
                </strong>
              )}
            </div>
            <div className="story-language bot-difficulty">
              <Users size={15} />
              <span>
                {language === "es" ? "Nivel de bots" : "Bot difficulty"}
              </span>
              {room.isHost ? (
                <select
                  aria-label={
                    language === "es" ? "Nivel de bots" : "Bot difficulty"
                  }
                  value={view.botDifficulty || "fast"}
                  onChange={(e) =>
                    room.setBotDifficulty(e.target.value as BotDifficulty)
                  }
                >
                  <option value="calm">
                    {language === "es" ? "Tranquilo" : "Calm"}
                  </option>
                  <option value="fast">
                    {language === "es" ? "Rápido" : "Fast"}
                  </option>
                  <option value="nightmare">
                    {language === "es" ? "Pesadilla" : "Nightmare"}
                  </option>
                </select>
              ) : (
                <strong>
                  {view.botDifficulty === "nightmare"
                    ? "95–135 WPM"
                    : view.botDifficulty === "calm"
                      ? "35–65 WPM"
                      : "65–100 WPM"}
                </strong>
              )}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
function useTyping(room: GameRoom, race: Race, view: RoomView) {
  const data = useRef({
      chars: 0,
      keystrokes: 0,
      wrongAt: 0,
      wordAt: 0,
      streak: 0,
    }),
    [typed, setTyped] = useState(data.current),
    [focused, setFocused] = useState(document.hasFocus()),
    mobile = useRef<HTMLInputElement>(null),
    latest = useRef({ race, view });
  latest.current = { race, view };
  const [target] = useState(() => typingText(race.story));
  useEffect(() => {
    function consume(key: string) {
      const { race: r, view: v } = latest.current;
      const me = r.racers.find((p) => p.playerId === room.me.playerId);
      if (
        !me ||
        me.status !== "running" ||
        v.connection !== "connected" ||
        Date.now() + v.timeOffset < r.startAt ||
        data.current.chars >= target.length
      )
        return;
      const ok = normalizeKey(key) === target[data.current.chars];
      data.current = {
        chars: data.current.chars + (ok ? 1 : 0),
        keystrokes: data.current.keystrokes + 1,
        wrongAt: ok ? data.current.wrongAt : Date.now(),
        wordAt: ok && key === " " ? Date.now() : data.current.wordAt,
        streak: ok ? data.current.streak + 1 : 0,
      };
      playSound(ok ? "key" : "error");
      setTyped(data.current);
      if (data.current.chars === target.length)
        room.progress(
          data.current.chars,
          data.current.keystrokes,
          data.current.streak,
        );
    }
    function key(e: KeyboardEvent) {
      if (document.querySelector('[role="dialog"]')) return;
      if (
        e.key.length !== 1 ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        e.isComposing
      )
        return;
      const target = e.target as HTMLElement;
      if (
        target?.closest("button,a,select") ||
        (target?.tagName === "INPUT" && target !== mobile.current)
      )
        return;
      e.preventDefault();
      setFocused(true);
      consume(e.key);
    }
    function input(e: Event) {
      if ((e as InputEvent).isComposing || e.target !== mobile.current) return;
      const el = e.target as HTMLInputElement;
      if (el.value.length === 1) consume(el.value);
      el.value = "";
    }
    const focus = () => setFocused(true),
      blur = () => setFocused(false);
    window.addEventListener("keydown", key);
    window.addEventListener("input", input);
    window.addEventListener("focus", focus);
    window.addEventListener("blur", blur);
    let previous = "";
    const timer = setInterval(() => {
      const next = `${data.current.chars}:${data.current.keystrokes}`;
      if (next !== previous) {
        room.progress(
          data.current.chars,
          data.current.keystrokes,
          data.current.streak,
        );
        previous = next;
      }
    }, 120);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("input", input);
      window.removeEventListener("focus", focus);
      window.removeEventListener("blur", blur);
      clearInterval(timer);
    };
  }, [room, target]);
  return {
    ...typed,
    focused,
    mobile,
    activate: () => {
      setFocused(true);
      mobile.current?.focus({ preventScroll: true });
    },
  };
}
function RaceScreen({
  room,
  race,
  view,
  language,
}: {
  room: GameRoom;
  race: Race;
  view: RoomView;
  language: Language;
}) {
  const t = STRINGS[language],
    now = useNow() + view.timeOffset,
    typed = useTyping(room, race, view),
    me = race.racers.find((p) => p.playerId === room.me.playerId)!,
    total = typingText(race.story).length,
    elapsed = Math.max(0, now - race.startAt),
    countdown = Math.ceil((race.startAt - now) / 1000);
  const local = {
      ...me,
      chars: Math.max(me.chars, typed.chars),
      keystrokes: Math.max(me.keystrokes, typed.keystrokes),
      streak: typed.streak,
    },
    rage = race.warningUntil > now && race.fury > 0,
    wrong = Date.now() - typed.wrongAt < 280;
  useEffect(() => {
    if (countdown >= 0 && countdown <= 3)
      playSound(countdown > 0 ? "countdown" : "go");
  }, [countdown]);
  useEffect(() => {
    if (me.status !== "running")
      playSound(me.status === "escaped" ? "escape" : "caught");
  }, [me.status]);
  useEffect(() => {
    if (rage) playSound("rage");
  }, [rage]);
  return (
    <>
      <div className="race-heading">
        <div>
          <p className="eyebrow">02 / {t.race}</p>
          <h1>
            {t.raceTitle}
            <span>.</span>
          </h1>
        </div>
        <div className="race-clock">
          <span>
            {t.room} {view.code}
          </span>
          <strong>
            {String(Math.floor(elapsed / 60000)).padStart(2, "0")}
            <i>:</i>
            {String(Math.floor(elapsed / 1000) % 60).padStart(2, "0")}
          </strong>
        </div>
      </div>
      <section
        className={`arena fury-${race.fury} ${rage ? "enraged" : ""} ${me.status === "running" && race.monster > local.chars / total - 0.07 && elapsed > 5000 ? "danger-close" : ""}`}
        data-testid="arena"
        aria-label={t.race}
      >
        <div className="arena-horizon">
          <span>
            <i className="red-dot" />
            {t.monster}
          </span>
          <span className="arena-location">THE HOLLOW WOODS · 03:17 AM</span>
          <span>
            {t.exit}
            <DoorOpen size={14} />
          </span>
        </div>
        <div className="arena-trees" />
        <i className="arena-bat" aria-hidden="true" />
        <div className="lanes">
          {race.racers.map((runner, i) => {
            const p = runner.playerId === me.playerId ? local : runner,
              progress = p.chars / total;
            return (
              <div
                key={p.playerId}
                className={`lane ${p.playerId === me.playerId ? "your-lane" : ""}`}
                data-player={p.nickname}
                data-progress={progress.toFixed(3)}
              >
                <span className="lane-number">0{i + 1}</span>
                <i className="lane-obstacle obstacle-rock" aria-hidden="true" />
                <i className="lane-obstacle obstacle-log" aria-hidden="true" />
                <div
                  className={`lane-runner ${p.status} ${now - p.stumbleAt < 300 || (p.playerId === me.playerId && wrong) ? "stumbled" : ""} ${p.status === "running" && [0.35, 0.65].some((marker) => Math.abs(progress - marker) < 0.025) ? "auto-jump" : ""} ${p.playerId === me.playerId && Date.now() - typed.wordAt < 240 ? "word-boost" : ""}`}
                  style={
                    {
                      left: `calc(45px + (100% - 112px) * ${progress})`,
                      "--runner-color": p.color,
                      "--run-speed": `${Math.max(0.13, 0.55 - wpm(p, elapsed) / 220)}s`,
                    } as CSSProperties
                  }
                >
                  <span className="runner-label">
                    {p.nickname}
                    {p.bot && <small className="bot-tag">BOT</small>}
                    {p.playerId === me.playerId && <small>{t.you}</small>}
                  </span>
                  <Runner
                    color={p.color}
                    running={
                      elapsed > 0 && p.status === "running" && p.chars > 0
                    }
                    caught={p.status === "caught"}
                  />
                  <span
                    className={`streak-trail ${p.status === "running" && (p.streak || 0) >= 10 ? "active" : ""}`}
                    style={
                      {
                        "--trail-length": `${Math.min(140, 25 + (p.streak || 0) * 1.8)}px`,
                      } as CSSProperties
                    }
                    aria-hidden="true"
                  >
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="runner-percent">
                    {p.status === "escaped" ? (
                      <FlagIcon />
                    ) : p.status === "caught" ? (
                      <Skull size={13} />
                    ) : (
                      Math.round(progress * 100) + "%"
                    )}
                  </span>
                </div>
                <div className="lane-exit" />
              </div>
            );
          })}
          <div
            className="monster-field"
            style={{ width: `calc(36px + (100% - 112px) * ${race.monster})` }}
          >
            <Monster />
          </div>
        </div>
        <div className={`arena-status ${rage ? "warning" : ""}`}>
          <span>
            {rage ? (
              <>
                <Zap size={14} />
                {t.rage}
              </>
            ) : elapsed < 5000 ? (
              <>
                <Skull size={14} />
                {t.headStart} {Math.max(0, Math.ceil((5000 - elapsed) / 1000))}s
              </>
            ) : (
              <>
                <Radio size={14} />
                SUPABASE REALTIME · LIVE
              </>
            )}
          </span>
          <span>
            {t.fury}
            <b>
              {Array.from({ length: 5 }, (_, i) => (
                <i key={i} className={i < race.fury ? "on" : ""} />
              ))}
            </b>
            <strong>+{race.activeFury * 12}%</strong>
          </span>
        </div>
        {countdown > 0 && (
          <div className="countdown-overlay">
            <p>{t.prepare}</p>
            <strong key={countdown}>{countdown}</strong>
            <span>{t.oneStory}</span>
          </div>
        )}
      </section>
      <section
        className={`typing-panel card ${wrong ? "typing-error" : ""}`}
        onClick={typed.activate}
        tabIndex={0}
        aria-label={t.type}
        data-testid="typing-panel"
      >
        <div className="typing-topline">
          <span>
            <Keyboard size={16} />
            {t.type}
          </span>
          {typed.streak >= 5 && (
            <span className="streak-counter">
              <Zap size={12} />
              {typed.streak} {language === "es" ? "RACHA" : "STREAK"}
            </span>
          )}
          <span className="typing-counter">
            {Math.min(typed.chars, total)}
            <span> / {total}</span>
          </span>
        </div>
        <p
          className="story-text"
          data-testid="story-text"
          data-text={typingText(race.story)}
        >
          {Array.from(displayText(race.story)).map((char, i) => (
            <span
              key={i}
              className={
                i < typed.chars
                  ? "typed"
                  : i === typed.chars
                    ? `cursor ${wrong ? "wrong" : ""}`
                    : ""
              }
            >
              {char}
            </span>
          ))}
        </p>
        <div className="typing-bottomline">
          <p>{t.hint}</p>
          <span className="keyboard-status">
            <i className="status-dot" />
            {typed.focused ? t.keyboard : t.focus}
          </span>
        </div>
        <input
          ref={typed.mobile}
          className="mobile-keyboard-input"
          aria-label={t.tap}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
        />
        <button
          className="mobile-keyboard-toggle text-button"
          onClick={typed.activate}
        >
          <Keyboard size={16} />
          {t.tap}
        </button>
        {me.status !== "running" && (
          <div className="personal-result">
            <span>
              {me.status === "escaped" ? (
                <Trophy size={27} />
              ) : (
                <Skull size={27} />
              )}
            </span>
            <div>
              <h3>{me.status === "escaped" ? t.escapedYou : t.caughtYou}</h3>
              <p>{t.watch}</p>
            </div>
          </div>
        )}
      </section>
      <div className="metrics">
        <Metric
          label="WPM"
          value={wpm(local, elapsed)}
          icon={<Zap size={17} />}
        />
        <Metric
          label={t.precision}
          value={accuracy(local) + "%"}
          icon={<Shield size={17} />}
        />
        <Metric
          label={t.errors}
          value={Math.max(0, local.keystrokes - local.chars)}
          icon={<X size={17} />}
        />
        <Metric
          label={t.characters}
          value={`${local.chars}/${total}`}
          icon={<Keyboard size={17} />}
        />
      </div>
    </>
  );
}
function Metric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string | number;
  icon: ReactNode;
}) {
  return (
    <div className="metric">
      <span>
        {icon}
        {label}
      </span>
      <strong>{value}</strong>
    </div>
  );
}
function FlagIcon() {
  return <DoorOpen size={13} />;
}
function Results({
  race,
  room,
  language,
  onLeave,
}: {
  race: Race;
  room: GameRoom;
  language: Language;
  onLeave: () => void;
}) {
  const t = STRINGS[language],
    [spot, setSpot] = useState(0),
    ranked = rankRacers(race.racers),
    elapsed = race.finishedAt ?? 60000,
    total = typingText(race.story).length,
    max = Math.max(1, ...ranked.map((p) => wpm(p, elapsed))),
    featured = ranked[Math.min(spot, ranked.length - 1)];
  useEffect(() => {
    const id = setInterval(() => setSpot((p) => p + 1), 1100);
    return () => clearInterval(id);
  }, []);
  return (
    <section className="results-page">
      <div className="page-title">
        <p className="eyebrow">03 / THE AFTERMATH</p>
        <h1>
          {t.results}
          <span>.</span>
        </h1>
        <p>{t.resultsSub}</p>
      </div>
      {spot < ranked.length ? (
        <div className="spotlight card" key={featured.playerId}>
          <span className="spotlight-rank">0{spot + 1}</span>
          <div className="spotlight-runner">
            <Runner
              color={featured.color}
              caught={featured.status === "caught"}
            />
          </div>
          <div className="spotlight-name">
            <span className={`result-status ${featured.status}`}>
              <i />
              {featured.status === "escaped" ? t.escaped : t.caught}
            </span>
            <h2>
              {featured.nickname}{" "}
              {featured.bot && <small className="bot-tag">BOT</small>}
            </h2>
            <p>
              {wpm(featured, elapsed)} WPM · {accuracy(featured)}% ·{" "}
              {featured.keystrokes - featured.chars} {t.errors.toLowerCase()}
            </p>
            <p>
              {featured.status === "escaped"
                ? ((featured.finishedAt ?? 0) / 1000).toFixed(1) + "s"
                : Math.round((featured.chars / total) * 100) + "%"}
            </p>
          </div>
          <button
            className="text-button"
            onClick={() => setSpot(ranked.length)}
          >
            {t.skip}
            <ArrowRight size={15} />
          </button>
        </div>
      ) : (
        <div className="ranking-card card">
          <div className="card-header">
            <h2>
              <Trophy size={18} />
              {t.ranking}
            </h2>
            <span className="muted">
              {ranked.filter((p) => p.status === "escaped").length}/
              {ranked.length} {t.escaped.toLowerCase()}
            </span>
          </div>
          <div className="rank-list">
            {ranked.map((p, i) => (
              <div
                className={`rank-row ${p.playerId === room.me.playerId ? "your-result" : ""}`}
                key={p.playerId}
              >
                <span
                  className={`rank-index ${i === 0 && p.status === "escaped" ? "winner" : ""}`}
                >
                  {i === 0 && p.status === "escaped" ? (
                    <Crown size={21} />
                  ) : (
                    String(i + 1).padStart(2, "0")
                  )}
                </span>
                <div className="rank-avatar">
                  <Runner color={p.color} caught={p.status === "caught"} />
                </div>
                <div className="rank-main">
                  <div className="rank-name">
                    <strong>
                      {p.nickname}
                      {p.bot && <small className="bot-tag">BOT</small>}
                      {p.playerId === room.me.playerId && (
                        <small>{t.you}</small>
                      )}
                    </strong>
                    <span className={`result-status ${p.status}`}>
                      {p.status === "escaped" ? (
                        <DoorOpen size={12} />
                      ) : (
                        <Skull size={12} />
                      )}{" "}
                      {p.status === "escaped" ? t.escaped : t.caught}
                    </span>
                  </div>
                  <div className="rank-bar">
                    <div
                      style={{
                        width: `${Math.max(2, (wpm(p, elapsed) / max) * 100)}%`,
                        background: p.color,
                      }}
                    />
                  </div>
                  <span className="rank-details">
                    {accuracy(p)}% {t.precision.toLowerCase()}
                    <i>·</i>
                    {p.keystrokes - p.chars} {t.errors.toLowerCase()}
                    <i>·</i>
                    {p.status === "escaped"
                      ? ((p.finishedAt ?? 0) / 1000).toFixed(1) + "s"
                      : Math.round((p.chars / total) * 100) + "%"}
                  </span>
                </div>
                <span className="rank-wpm">
                  <strong>{wpm(p, elapsed)}</strong>WPM
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="result-actions">
        {room.isHost ? (
          <button className="button primary" onClick={() => room.rematch()}>
            <RotateCcw size={17} />
            {t.rematch}
          </button>
        ) : (
          <p className="waiting-host">
            <LoaderCircle size={16} />
            {t.waitRematch}
          </p>
        )}
        <button className="button secondary" onClick={onLeave}>
          <ArrowLeft size={17} />
          {t.leave}
        </button>
      </div>
    </section>
  );
}
function Runner({
  color,
  running = false,
  caught = false,
}: {
  color: string;
  running?: boolean;
  caught?: boolean;
}) {
  return (
    <span
      className={`pixel-runner ${running ? "running" : ""} ${caught ? "inked" : ""}`}
      style={{ "--runner-color": color } as CSSProperties}
      aria-hidden="true"
    >
      <i className="runner-hair" />
      <i className="runner-head" />
      <i className="runner-eye" />
      <i className="runner-body" />
      <i className="runner-arm back" />
      <i className="runner-arm front" />
      <i className="runner-leg back" />
      <i className="runner-leg front" />
      <i className="runner-scarf" />
    </span>
  );
}
function Monster() {
  return (
    <div className="ink-monster" aria-hidden="true">
      <div className="ink-body" />
      <div className="ink-drip drip-one" />
      <div className="ink-drip drip-two" />
      <div className="ink-eyes">
        <i />
        <i />
      </div>
      <div className="tentacle tentacle-one" />
      <div className="tentacle tentacle-two" />
      <div className="ink-letters">
        <span>å</span>
        <span>?</span>
        <span>ξ</span>
        <span>Ж</span>
        <span>ø</span>
      </div>
    </div>
  );
}
