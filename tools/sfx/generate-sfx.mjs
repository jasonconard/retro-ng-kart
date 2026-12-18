// Génère les effets sonores du catalogue sfx-catalog.json avec ElevenLabs (SFX v3).
// Lancement depuis la racine : node --env-file=.env tools/sfx/generate-sfx.mjs [catégorie]
// Seuls les sons sans .mp3 sont générés (out/<catégorie>/<id>.mp3).
// La clé ELEVENLABS_API_KEY est lue depuis .env (jamais écrite dans le code).
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const only = process.argv[2];
const catalog = JSON.parse(readFileSync(join(HERE, 'sfx-catalog.json'), 'utf8'));
const fileOf = (s) => join(HERE, 'out', s.cat, `${s.id}.mp3`);
const todo = catalog.filter((s) => s.generated !== false && (!only || s.cat === only) && !existsSync(fileOf(s)));

const client = new ElevenLabsClient();
const before = await client.user.subscription.get();

const one = async (s) => {
  for (let attempt = 1; ; attempt++) {
    try {
      const audio = await client.textToSoundEffects.convert({
        text: s.text,
        modelId: 'eleven_text_to_sound_v3',
        durationSeconds: s.duration,
        promptInfluence: s.promptInfluence ?? 0.6,
        loop: !!s.loop,
      });
      mkdirSync(dirname(fileOf(s)), { recursive: true });
      const stream = typeof audio.pipe === 'function' ? audio : Readable.fromWeb(audio);
      await pipeline(stream, createWriteStream(fileOf(s)));
      console.log(`✓ ${s.cat}/${s.id}.mp3`);
      return;
    } catch (e) {
      if (attempt >= 4) { console.log(`✗ ${s.id} : ${e.message}`); return; }
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
};

// Trois à la fois, pour rester sous la limite de requêtes simultanées.
const queue = [...todo];
await Promise.all([1, 2, 3].map(async () => { while (queue.length) await one(queue.shift()); }));

const after = await client.user.subscription.get();
console.log(`${todo.length} sons demandés, ${after.characterCount - before.characterCount} crédits utilisés, ${after.characterLimit - after.characterCount} restants.`);
