# Escape de La Mancha

Juego de mecanografía multijugador: escribe una microhistoria de terror antes de que La Mancha de Tinta te alcance. Creado desde cero durante el hackathon con Vite, React, TypeScript, CSS y **Supabase Realtime**.

- **Jugar:** https://escape-de-la-mancha.vercel.app
- **Código público:** https://github.com/drahcirok/escape-de-la-mancha

![Carrera real con dos jugadores y estela de racha](docs/gameplay.png)

## Demo en un minuto

1. Abre el juego en dos navegadores o pestañas.
2. Escribe tu nombre y crea una sala privada. Comparte el enlace o el código de seis caracteres.
3. El segundo jugador entra con el código. Ambos aparecen mediante **Presence**.
4. Ambos pulsan **Estoy preparado**. El anfitrión comienza.
5. Escribe con el teclado: cada letra correcta avanza y se comparte mediante **Broadcast**. Ignora mayúsculas, tildes y puntuación. Tras un error, pulsa la tecla correcta; no necesitas Backspace.
6. El primero que termina escapa. La ronda sigue, La Mancha acelera y el ranking aparece cuando todos escapan o son capturados.

Para probar inmediatamente sin otro humano, pulsa **Jugar con bots**: crea una ronda contra cuatro bots y comienza la cuenta regresiva. **Partida rápida** busca una sala pública del mismo idioma y, tras diez segundos, completa los espacios con bots. En salas privadas, únicamente el anfitrión puede añadir o quitar bots.

## Desarrollo local

Requisitos: Node.js 22.18+ y npm. No se necesitan tablas, Auth ni una clave service_role.

```sh
npm install
cp .env.example .env.local
# Completa las dos variables de .env.local
npm run dev
```

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

En PowerShell puedes copiar la plantilla con `Copy-Item .env.example .env.local`. Las claves `anon` y `sb_publishable_...` son públicas. Nunca utilices claves secretas, `service_role` ni una clave de IA en variables `VITE_`. `.env.local` está excluido de Git.

La app utiliza canales públicos de Broadcast/Presence. Si cambiaste la configuración de Realtime para permitir solo canales privados, habilita canales públicos para esta demo.

## Comprobaciones

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
node scripts/bots-e2e.mjs
node scripts/rooms-e2e.mjs
npm run test:solo
npm run test:lobby
```

Las pruebas de navegador usan Chrome cuando está instalado; también se puede configurar Chromium mediante `BROWSER_CHANNEL=chromium`. Ejecuta Vite antes de las pruebas. Para probar producción, define `TEST_URL=https://escape-de-la-mancha.vercel.app`.

Las pruebas reales de dos pestañas verifican Presence, la misma historia, Broadcast, errores, escape sin terminar prematuramente la ronda, captura, resultados, revancha y desconexión del anfitrión. Las pruebas de bots comprueban matchmaking, relleno, sincronización y una ronda privada completa. Las capturas y reportes se generan en `test-results/`, excluido de Git.

## Realtime y autoridad

Cada sala utiliza `mancha:CODIGO`. Presence guarda `playerId`, `nickname`, `color`, `ready`, `joinedAt` e `isHost`. El anfitrión asigna cinco colores distintos y controla admisión, historia, inicio, bots, monstruo y resultados.

- Los jugadores envían `progress` aproximadamente cada **120 ms** si han escrito.
- El anfitrión publica el estado compartido aproximadamente cada **200 ms** durante la carrera y cada 1.5 s en el lobby.
- Eventos: `player_joined`, `player_ready`, `race_start`, `progress`, `player_stumble`, `player_escaped`, `player_caught`, `monster_state`, `race_finished`, `rematch`.
- `room_state` y `request_state` recuperan el estado inicial; `join_rejected` informa salas llenas o carreras iniciadas.
- El directorio público usa Presence en `mancha:directory:es` y `mancha:directory:en`. Las salas desaparecen cuando su anfitrión sale. No requiere persistencia.

El servidor Supabase transmite los mensajes; la simulación del MVP vive en el navegador del anfitrión. Los resultados no se presentan como una competición protegida contra trampas. Si el anfitrión se desconecta durante la carrera, esta se interrumpe y cada jugador puede volver a un lobby nuevo. No hay migración de autoridad durante una ronda.

## Reglas

- 2–5 corredores, contando bots, y cuenta regresiva de 3 segundos.
- Microhistorias locales en español e inglés: 25–30 palabras, 140–180 caracteres.
- Cinco segundos de ventaja. Sin furia, La Mancha llega a la meta alrededor del segundo 57.
- Cada escape añade **12%** de velocidad, después de una advertencia de un segundo. Las capturas no aumentan la furia.
- WPM: `(caracteres correctos / 5) / minutos transcurridos`.
- Precisión: `caracteres correctos / teclas pulsadas`.
- Escapados ordenados por llegada; capturados por progreso alcanzado.
- Bots con tres niveles: Tranquilo (35–65 WPM), Rápido (65–100 WPM, predeterminado) y Pesadilla (95–135 WPM). Los niveles altos tienen menos errores y pausas más breves. Están identificados como BOT.
- Una racha de diez letras correctas enciende una estela del color del corredor; aumenta con la racha y se apaga al cometer un error. Se comparte por Realtime.

## Despliegue

Importa el repositorio en Vercel con preset **Vite**, build `npm run build` y salida `dist`. Añade las dos variables públicas a Production y Preview antes de desplegar. `vercel.json` ya incluye la configuración y el fallback de navegación.

No se ha configurado un proveedor de IA. Se utilizan historias locales para garantizar partidas disponibles; no se presenta texto local como generado por IA. Los gráficos CSS son originales y no dependen de imágenes, fuentes ni recursos externos.

## Archivos principales

- `src/game.ts`: reglas puras, normalización, métricas y ranking.
- `src/room.ts`: Presence, Broadcast, autoridad, matchmaking y bots.
- `src/App.tsx`: inicio, lobby, carrera, teclado y resultados.
- `src/styles.css`: bosque, personajes y criatura construidos con CSS.
- `supabase/schema.sql`: alcance de datos del MVP.
- `tests/game.test.ts`: invariantes de las reglas.

El historial Git conserva los hitos de desarrollo, incluida la primera prueba mínima de Presence/Broadcast desplegada antes de construir el juego.
