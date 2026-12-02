// Local-only check of the voice message path without a microphone:
// signs in as a seeded local test user, uploads a 1-second WAV and posts it.
// Usage: node scripts/local-voice-check.mjs [audio file]  (needs .env.local and the local stack)
// With a file (mp3, m4a, webm, ogg or wav) it is sent as the voice message instead of a tone.
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const url = env.VITE_SUPABASE_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) throw new Error('local stack only');
const db = createClient(url, env.VITE_SUPABASE_ANON_KEY);

const { data: auth, error } = await db.auth.signInWithPassword({ email: 'mum@test.local', password: 'garden2026' });
if (error) throw error;
const uid = auth.user.id;
const { data: fm } = await db.from('family_members').select('family_id').eq('user_id', uid).single();

const n = 8000;
const buf = Buffer.alloc(44 + n * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(8000, 24);
buf.writeUInt32LE(16000, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36);
buf.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 8) * 2000), 44 + i * 2);

const file = process.argv[2];
const ext = file ? file.split('.').pop().toLowerCase() : 'wav';
const types = { mp3: 'audio/mpeg', m4a: 'audio/mp4', webm: 'audio/webm', ogg: 'audio/ogg', wav: 'audio/wav' };
const audio = file ? readFileSync(file) : buf;
const path = `${fm.family_id}/${uid}/${crypto.randomUUID()}.${ext}`;
const up = await db.storage.from('chat-voice').upload(path, audio, { contentType: types[ext] ?? 'audio/wav' });
console.log('upload:', up.error ? up.error.message : 'ok');
const ins = await db.from('chat_messages').insert({ family_id: fm.family_id, voice_path: path, voice_ms: file ? 4000 : 1000 });
console.log('message:', ins.error ? ins.error.message : 'ok');
const other = await db.storage.from('chat-voice').upload(`${fm.family_id}/someone-else/x.wav`, buf, { contentType: 'audio/wav' });
console.log('upload into another member folder refused:', Boolean(other.error));
