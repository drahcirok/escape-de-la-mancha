import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { COLORS, applyProgress, createRace, tickRace, typingText } from './game'
import type { Language, Player, Progress, Race } from './game'

export type RoomView = {
  code: string
  connection: 'connecting' | 'connected' | 'disconnected'
  players: Player[]
  hostId: string
  language: Language
  race: Race | null
  error: string
  hostLost: boolean
  received: number
  timeOffset: number
}
type Envelope = { senderId: string; raceId?: string; [key: string]: unknown }
type RoomSnapshot = { players: Player[]; hostId: string; language: Language; race: Race | null; time: number }

export function makeCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => chars[n % chars.length]).join('')
}
export class GameRoom {
  me: Player
  private channel: RealtimeChannel | null = null
  private listeners = new Set<() => void>()
  private view: RoomView
  private timer: ReturnType<typeof setInterval> | null = null
  private joinTimeout: ReturnType<typeof setTimeout> | null = null
  private lastSnapshot = 0
  private disposed = false
  private everConnected = false
  private seenHost = false
  private connectedIds = new Set<string>()
  private lastRaceId = ''

  constructor(code: string, nickname: string, language: Language, isHost: boolean) {
    this.me = { playerId: crypto.randomUUID(), nickname: nickname.trim().slice(0, 18), color: COLORS[0], ready: false, joinedAt: Date.now(), isHost }
    this.view = { code, connection: 'connecting', players: [], hostId: isHost ? this.me.playerId : '', language,
      race: null, error: '', hostLost: false, received: 0, timeOffset: 0 }
  }
  getSnapshot = (): RoomView => this.view
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  private update(patch: Partial<RoomView>) {
    if (this.disposed) return
    this.view = { ...this.view, ...patch }
    this.listeners.forEach(fn => fn())
  }
  get isHost() { return this.view.hostId === this.me.playerId }
  async connect() {
    if (!supabase) return this.update({ error: 'Falta configurar Supabase.', connection: 'disconnected' })
    const channel = supabase.channel(`mancha:${this.view.code}`, {
      config: { presence: { key: this.me.playerId }, broadcast: { self: false, ack: false } },
    })
    this.channel = channel
    channel.on('presence', { event: 'sync' }, () => this.syncPresence())
      .on('broadcast', { event: '*' }, ({ event, payload }) => this.receive(event, payload))
      .subscribe(async state => {
        if (this.disposed) return
        if (state === 'SUBSCRIBED') {
          if (this.everConnected && this.view.race && this.view.race.phase !== 'results') {
            this.update({ hostLost: true, error: this.view.language === 'es' ? 'La conexión se interrumpió. Vuelve al lobby para una carrera justa.' : 'Connection interrupted. Return to the lobby for a fair race.' })
          }
          this.everConnected = true
          this.update({ connection: 'connected' })
          await channel.track(this.me)
          this.send('player_joined', { player: this.me })
          if (this.isHost) this.broadcastSnapshot('room_state')
          else this.send('request_state', {})
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') {
          this.update({ connection: 'disconnected', error: this.view.language === 'es' ? 'Conexión perdida. Intentando reconectar…' : 'Connection lost. Reconnecting…' })
        }
      })
    this.joinTimeout = setTimeout(() => {
      if (!this.disposed && (!this.view.hostId || (!this.isHost && !this.view.players.some(p => p.playerId === this.me.playerId)))) {
        this.update({ error: this.view.language === 'es' ? 'La sala no existe, está llena o la partida ya comenzó. Verifica el código.' : 'Room not found, full, or race already started. Check the code.' })
      }
    }, 9000)
    this.timer = setInterval(() => this.tick(), 100)
  }
  private send(event: string, data: Record<string, unknown>) {
    if (this.view.connection !== 'connected') return
    void this.channel?.send({ type: 'broadcast', event, payload: { ...data, senderId: this.me.playerId } })
  }
  private syncPresence() {
    const raw = Object.values(this.channel?.presenceState<Player>() ?? {}).flat()
      .filter(p => typeof p.playerId === 'string' && typeof p.nickname === 'string' && Number.isFinite(p.joinedAt))
    const humans = [...new Map(raw.map(p => [p.playerId, p])).values()].sort((a, b) => Number(b.isHost) - Number(a.isHost) || a.joinedAt - b.joinedAt || a.playerId.localeCompare(b.playerId))
    this.connectedIds = new Set(humans.map(p => p.playerId))
    const originalHost = humans.find(p => p.isHost)
    if (originalHost && !this.view.hostId) this.update({ hostId: originalHost.playerId })
    if (originalHost?.playerId === this.view.hostId) this.seenHost = true
    if (this.view.hostId && this.seenHost && !this.connectedIds.has(this.view.hostId)) {
      this.update({ hostLost: true, error: this.view.language === 'es' ? 'El anfitrión se desconectó. Regresa al lobby para crear una nueva ronda.' : 'The host disconnected. Return to the lobby to start a new round.' })
      return
    }
    if (this.isHost) {
      const colors = new Map(this.view.players.map(p => [p.playerId, p.color]))
      const taken = new Set(humans.filter(p => colors.has(p.playerId)).map(p => colors.get(p.playerId)!))
      const players = humans.slice(0, 5).map(p => {
        let color = colors.get(p.playerId)
        if (!color) { color = COLORS.find(c => !taken.has(c)) ?? COLORS[0]; taken.add(color) }
        return { playerId: p.playerId, nickname: p.nickname.slice(0, 18), ready: Boolean(p.ready), joinedAt: p.joinedAt, isHost: p.playerId === this.me.playerId, color }
      })
      this.update({ players })
      this.broadcastSnapshot('room_state')
      if (humans.length > 5) humans.slice(5).forEach(p => this.send('join_rejected', { targetId: p.playerId, reason: 'full' }))
    }
  }
  private snapshot(): RoomSnapshot { return { players: this.view.players, hostId: this.view.hostId, language: this.view.language, race: this.view.race, time: Date.now() } }
  private broadcastSnapshot(event = 'monster_state') { this.send(event, { snapshot: this.snapshot(), raceId: this.view.race?.id }) }
  private receive(event: string, data: Envelope) {
    if (!data || typeof data.senderId !== 'string' || this.disposed) return
    this.update({ received: this.view.received + 1 })
    if (this.isHost) {
      if (event === 'player_joined' || event === 'request_state') {
        if (this.view.race && !this.view.race.racers.some(p => p.playerId === data.senderId)) this.send('join_rejected', { targetId: data.senderId, reason: 'started' })
        else this.broadcastSnapshot('room_state')
      }
      if (event === 'progress' && this.view.race && data.playerId === data.senderId && this.connectedIds.has(data.senderId)) {
        this.acceptProgress(data as unknown as Progress)
      }
    }
    if (data.senderId !== this.view.hostId) return
    if (event === 'join_rejected' && data.targetId === this.me.playerId) {
      this.update({ error: this.view.language === 'es' ? 'Esta sala está llena o la carrera ya comenzó.' : 'Room full or race already started.' })
      return
    }
    if (data.snapshot && typeof data.snapshot === 'object') {
      const snapshot = data.snapshot as RoomSnapshot
      if (snapshot.hostId !== this.view.hostId || !Array.isArray(snapshot.players)) return
      const admitted = snapshot.players.some(p => p.playerId === this.me.playerId)
      if (snapshot.race && !snapshot.race.racers.some(p => p.playerId === this.me.playerId)) {
        this.update({ error: this.view.language === 'es' ? 'La carrera ya comenzó. Espera la siguiente ronda.' : 'Race already started. Wait for the next round.' })
        return
      }
      if (admitted && this.joinTimeout) clearTimeout(this.joinTimeout)
      if (snapshot.race) this.lastRaceId = snapshot.race.id
      this.update({ players: snapshot.players, language: snapshot.language, race: snapshot.race,
        timeOffset: snapshot.time - Date.now(), error: admitted ? '' : this.view.error })
    }
  }
  private acceptProgress(progress: Progress) {
    const race = this.view.race
    if (!race) return
    const next = applyProgress(race, progress, Date.now())
    if (next === race) return
    const before = race.racers.find(p => p.playerId === progress.playerId)!
    const after = next.racers.find(p => p.playerId === progress.playerId)!
    this.update({ race: next })
    if (after.status === 'escaped' && before.status !== 'escaped') this.broadcastSnapshot('player_escaped')
    if (after.stumbleAt !== before.stumbleAt) this.send('player_stumble', { playerId: after.playerId, raceId: race.id })
    if (next.phase === 'results') this.broadcastSnapshot('race_finished')
  }
  progress(chars: number, keystrokes: number) {
    if (!this.view.race || this.view.hostLost || this.view.connection !== 'connected') return
    const progress = { playerId: this.me.playerId, raceId: this.view.race.id, chars, keystrokes }
    if (this.isHost) this.acceptProgress(progress)
    this.send('progress', progress)
  }
  private tick() {
    if (!this.isHost || this.disposed || this.view.hostLost || this.view.connection !== 'connected') return
    const now = Date.now()
    if (this.view.race && this.view.race.phase !== 'results') {
      const before = this.view.race
      const next = tickRace(before, now, this.connectedIds)
      if (before !== next) {
        this.update({ race: next })
        if (next.racers.some((p, i) => p.status === 'caught' && before.racers[i].status !== 'caught')) this.broadcastSnapshot('player_caught')
        if (next.phase === 'results') this.broadcastSnapshot('race_finished')
      }
    }
    if (now - this.lastSnapshot > (this.view.race?.phase === 'racing' || this.view.race?.phase === 'countdown' ? 200 : 1500)) {
      this.broadcastSnapshot(this.view.race ? 'monster_state' : 'room_state')
      this.lastSnapshot = now
    }
  }
  setReady() {
    this.me = { ...this.me, ready: !this.me.ready }
    void this.channel?.track(this.me)
    this.send('player_ready', { ready: this.me.ready })
  }
  setLanguage(language: Language) {
    if (!this.isHost || this.view.race) return
    this.update({ language }); this.broadcastSnapshot('room_state')
  }
  start() {
    if (!this.isHost || this.view.race || this.view.players.length < 2 || this.view.players.length > 5 || !this.view.players.every(p => p.ready)) return
    const race = createRace(this.view.players, this.view.language, Date.now())
    this.lastRaceId = race.id
    this.update({ race }); this.broadcastSnapshot('race_start')
  }
  rematch() {
    if (!this.isHost || this.view.race?.phase !== 'results') return
    this.lastRaceId = this.view.race.id
    this.update({ race: null }); this.broadcastSnapshot('rematch')
  }
  async dispose() {
    this.disposed = true
    if (this.timer) clearInterval(this.timer)
    if (this.joinTimeout) clearTimeout(this.joinTimeout)
    this.listeners.clear()
    if (this.channel && supabase) { await this.channel.untrack(); await supabase.removeChannel(this.channel) }
  }
}
