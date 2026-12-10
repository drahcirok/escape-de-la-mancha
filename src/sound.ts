let context: AudioContext | null = null;
let enabled = false;
export function toggleSound(): boolean {
  enabled = !enabled;
  if (enabled) {
    try {
      context ??= new AudioContext();
      void context.resume().catch(() => {});
    } catch {
      enabled = false;
    }
  }
  return enabled;
}
type Sound =
  "key" | "error" | "countdown" | "go" | "escape" | "caught" | "rage";
export function playSound(type: Sound) {
  if (!enabled || !context || context.state !== "running") return;
  const settings: Record<Sound, [number, number, number, number]> = {
    key: [680, 380, 0.025, 0.018],
    error: [110, 65, 0.09, 0.045],
    countdown: [420, 420, 0.1, 0.035],
    go: [600, 950, 0.16, 0.05],
    escape: [480, 1100, 0.4, 0.045],
    caught: [180, 35, 0.6, 0.05],
    rage: [70, 110, 0.4, 0.045],
  };
  const [start, end, duration, volume] = settings[type];
  const oscillator = context.createOscillator(),
    gain = context.createGain(),
    now = context.currentTime;
  oscillator.type = type === "rage" || type === "caught" ? "sawtooth" : "sine";
  oscillator.frequency.setValueAtTime(start, now);
  oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + duration);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
}
