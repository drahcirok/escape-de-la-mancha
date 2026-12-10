import { useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { configured, supabase } from './supabase'

type Player = { playerId: string; nickname: string; color: string; ready: boolean; joinedAt: number }
export default function App() {
  const [nickname, setNickname] = useState('')
  const [code, setCode] = useState(new URLSearchParams(location.search).get('room') || '')
  const [room, setRoom] = useState('')
  const [status, setStatus] = useState('Sin conectar')
  const [players, setPlayers] = useState<Player[]>([])
  const [progress, setProgress] = useState<Record<string, number>>({})
  const channel = useRef<RealtimeChannel | null>(null)
  const playerId = useRef(crypto.randomUUID()).current
  useEffect(() => () => { if (channel.current) void supabase?.removeChannel(channel.current) }, [])
  async function join(create = false) {
    if (!supabase || !nickname.trim()) return
    const roomCode = create ? Math.random().toString(36).slice(2, 8).toUpperCase() : code.trim().toUpperCase()
    if (!/^[A-Z0-9]{6}$/.test(roomCode)) return setStatus('Introduce un código de seis caracteres')
    if (channel.current) await supabase.removeChannel(channel.current)
    setStatus('Conectando…')
    const ch = supabase.channel(`mancha:${roomCode}`, { config: { presence: { key: playerId }, broadcast: { self: false } } })
    channel.current = ch
    ch.on('presence', { event: 'sync' }, () => setPlayers(Object.values(ch.presenceState<Player>()).flat()))
      .on('broadcast', { event: 'progress' }, ({ payload }) => setProgress(p => ({ ...p, [payload.playerId]: payload.progress })))
      .subscribe(async state => {
        setStatus(state === 'SUBSCRIBED' ? 'Realtime conectado' : state)
        if (state === 'SUBSCRIBED') {
          setRoom(roomCode)
          await ch.track({ playerId, nickname: nickname.trim().slice(0, 18), color: '#b9f76a', ready: true, joinedAt: Date.now() })
        }
      })
  }
  function advance() {
    const value = Math.min(1, (progress[playerId] || 0) + 0.1)
    setProgress(p => ({ ...p, [playerId]: value }))
    void channel.current?.send({ type: 'broadcast', event: 'progress', payload: { playerId, progress: value } })
  }
  return <main><p className="eyebrow">MULTIJUGADOR EN TIEMPO REAL</p><h1>Escape de<br /><span>La Mancha</span></h1><p>Escribe para sobrevivir.</p><section className="panel"><label>Tu nombre<input value={nickname} onChange={e => setNickname(e.target.value)} placeholder="Nombre del corredor" maxLength={18} /></label><button disabled={!configured || !nickname.trim()} onClick={() => void join(true)}>Crear sala privada →</button><label>Código de sala<input value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="ABC123" /></label><button disabled={!configured || !nickname.trim()} onClick={() => void join()}>Unirse con código</button><p role="status">{configured ? status : 'Configura .env.local para conectar Supabase'}</p>{room && <><h2>Sala {room}</h2><p>Presence · {players.length} jugadores conectados</p>{players.map(p => <div key={p.playerId}>{p.nickname}<progress max={1} value={progress[p.playerId] || 0} /></div>)}<button onClick={advance}>Probar Broadcast · avanzar 10%</button></>}</section><footer>SUPABASE REALTIME · PRESENCE + BROADCAST</footer></main>
}
