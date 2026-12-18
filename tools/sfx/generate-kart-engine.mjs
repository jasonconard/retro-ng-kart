// Génère les variantes du son moteur de kart avec ElevenLabs (effets sonores).
// Lancement depuis la racine : node --env-file=.env tools/sfx/generate-kart-engine.mjs
// Les variantes sont dans kart-engine-variants.json ; seules celles sans .mp3 sont générées.
// La clé ELEVENLABS_API_KEY est lue depuis .env (jamais écrite dans le code).
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, 'out', 'kart-engine');
const VARIANTS = JSON.parse(readFileSync(join(HERE, 'kart-engine-variants.json'), 'utf8'));

const client = new ElevenLabsClient();
mkdirSync(OUT_DIR, { recursive: true });

const todo = VARIANTS.filter((v) => !existsSync(join(OUT_DIR, `${v.id}.mp3`)));
if (!todo.length) console.log('Rien à générer.');

await Promise.all(
  todo.map(async (v) => {
    const audio = await client.textToSoundEffects.convert({
      text: v.text,
      modelId: 'eleven_text_to_sound_v3',
      durationSeconds: v.duration ?? 4,
      promptInfluence: v.promptInfluence ?? 0.6,
      loop: true,
    });
    const stream = typeof audio.pipe === 'function' ? audio : Readable.fromWeb(audio);
    await pipeline(stream, createWriteStream(join(OUT_DIR, `${v.id}.mp3`)));
    console.log(`✓ ${v.id}.mp3`);
  }),
);
