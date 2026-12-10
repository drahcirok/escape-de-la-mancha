import { execFileSync } from 'node:child_process'
const input = 'protocol=https\nhost=github.com\n\n'
let credential
try {
  credential = execFileSync('git', ['credential', 'fill'], { input, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' }, stdio: ['pipe', 'pipe', 'ignore'], timeout: 10000 })
} catch { console.log('GITHUB_LOGIN_REQUIRED'); process.exit(2) }
const token = credential.split('\n').find(s => s.startsWith('password='))?.slice(9)
if (!token) { console.log('GITHUB_LOGIN_REQUIRED'); process.exit(2) }
const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' }
const userResponse = await fetch('https://api.github.com/user', { headers })
if (!userResponse.ok) throw new Error(`GitHub authentication: ${userResponse.status}`)
const user = await userResponse.json()
const name = 'escape-de-la-mancha'
const response = await fetch('https://api.github.com/user/repos', { method: 'POST', headers, body: JSON.stringify({ name, description: 'Multiplayer horror typing race built with React, Vite and Supabase Realtime. Hackathon MVP.', private: false, auto_init: false }) })
if (!response.ok && response.status !== 422) throw new Error(`GitHub create repository: ${response.status}`)
const url = `https://github.com/${user.login}/${name}.git`
const remotes = execFileSync('git', ['remote'], { encoding: 'utf8' })
if (!remotes.trim()) execFileSync('git', ['remote', 'add', 'origin', url])
execFileSync('git', ['push', '-u', 'origin', 'HEAD:main'], { stdio: 'inherit' })
console.log(`PUBLIC_REPOSITORY=https://github.com/${user.login}/${name}`)
