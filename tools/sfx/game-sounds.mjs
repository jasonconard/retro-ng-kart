/**
 * La page d'écoute des bruitages qui manquent au jeu : les versions de game-sounds.py, à
 * choisir à l'oreille, en un seul fichier à ouvrir.
 *   node tools/sfx/game-sounds.mjs    ->  tools/sfx/out/bruitages.html
 *   node tools/sfx/game-sounds.mjs 2  ->  tools/sfx/out/bruitages-2.html (3 et 4 : les suivantes)
 *   node tools/sfx/game-sounds.mjs 5  ->  tools/sfx/out/roi-champignon.html (6 : titan-lave.html, 7 : colosse-capitaine.html,
 *                                         8 : dj-neon.html ;
 *                                         10 : carpe-celeste.html ; 11 : sons-lieux.html ; 12 : cratere.html ; 13 : quatre-lieux.html ; 14 : objets.html, après item-alerts.py)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const PAGE = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14"].includes(process.argv[2]) ? `-${process.argv[2]}` : "";
const out = root + "tools/sfx/out/";
const own = { "-5": ["roi-champignon", "du Roi champignon"], "-6": ["titan-lave", "du Titan de lave"], "-7": ["colosse-capitaine", "du Colosse et du Capitaine"],
  "-8": ["dj-neon", "de DJ Néon et de la moto"],
  "-9": ["moissonneuse", "de la Moissonneuse"],
  "-10": ["carpe-celeste", "de la Carpe céleste"],
  "-11": ["sons-lieux", "des nouveaux lieux (premier lot)"],
  "-12": ["cratere", "du Cratère de la météorite"],
  "-13": ["quatre-lieux", "de l'aéroport, du stade, des montgolfières et du bayou"],
  "-14": ["objets", "des objets : alertes, OVNI, chocs"] }[PAGE];
const folder = own?.[0] ?? `jeu${PAGE}`;
const name = own?.[0] ?? `bruitages${PAGE}`;
const title = `Bruitages ${own?.[1] ?? "du jeu"}`;
const register = JSON.parse(readFileSync(out + `${folder}/registre.json`, "utf8"));
const base64 = (file) => readFileSync(file).toString("base64");
const groups = JSON.parse(readFileSync(root + `tools/sfx/game-sounds${PAGE}.json`, "utf8"));

const cards = groups.map((group) => `<h2 class="group">${group.group}</h2><div class="cards">
${group.sounds.map((sound) => `<section data-sound="${sound.id}" data-loop="${sound.loop ? 1 : ""}">
    <h3>${sound.name}</h3><p>${sound.when}${sound.loop ? ", en boucle" : ""}</p>
    ${register[sound.id].map((one, k) => `<div class="version"><button class="play" data-k="${"abc"[k]}" data-src="${base64(out + `${folder}/` + one.file)}">Version ${"ABC"[k]}<small>${one.long.toLocaleString("fr")} s</small></button>${one.air ? `<button class="play air" data-src="${base64(out + `${folder}/` + one.air)}" aria-label="L'air, version ${"ABC"[k]} : ${sound.name}">${sound.race ? "En jeu" : "L'air"}</button>` : ""}<button class="keep" data-k="${"abc"[k]}" aria-pressed="false" aria-label="Garder la version ${"ABC"[k]} : ${sound.name}">Garder</button></div>`).join("\n    ")}
    <div class="version"><input type="text" placeholder="Une remarque ?" aria-label="Remarque : ${sound.name}" /><button class="keep none" data-k="aucune" aria-pressed="false" aria-label="Aucune version : ${sound.name}">Aucune</button></div>
  </section>`).join("\n  ")}
</div>`).join("\n");

const page = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
:root { color-scheme: dark; --line: #2b5470; --gold: #ffc83d; --azure: #4fdcff; }
* { box-sizing: border-box; }
body { margin: 0; background: #0b1826; color: #eaf4fb; font: 16px/1.35 system-ui, sans-serif; }
.bar { position: sticky; top: 0; z-index: 1; background: #0b1826; border-bottom: 1px solid var(--line); padding: 12px 20px; display: flex; flex-wrap: wrap; gap: 8px 28px; align-items: center; }
h1 { margin: 0; font-size: 22px; color: var(--gold); }
label { display: flex; align-items: center; gap: 10px; }
output { min-width: 5ch; font-variant-numeric: tabular-nums; }
main { padding: 4px 20px 40px; }
.group { margin: 28px 0 12px; font-size: 22px; color: var(--gold); }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 14px; }
h2 { margin: 0; font-size: 18px; } p { margin: 0; color: #a5c0d2; font-size: 14px; }
section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; align-content: start; background: #12283b; border: 1px solid var(--line); border-radius: 10px; padding: 14px; }
h3 { margin: 0; font-size: 15px; color: var(--azure); }
section.done h3::after { content: " · choisi"; color: #46d483; }
.version { display: flex; gap: 6px; }
button { font: inherit; font-weight: 600; min-height: 46px; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--line); background: transparent; color: inherit; cursor: pointer; }
.play { flex: 1; min-width: 0; text-align: left; background: #1d4766; }
.play small { display: block; font-weight: 400; font-size: 13px; color: #b9d3e3; }
.play.on { background: var(--azure); color: #06202e; } .play.on small { color: #06202e; }
.keep { width: 92px; } .keep[aria-pressed="true"] { background: #46d483; color: #06210f; }
.none[aria-pressed="true"] { background: #ff8a5c; color: #2b0e02; }
input[type="text"] { flex: 1; min-width: 0; font: inherit; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--line); background: #0b1826; color: inherit; }
:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
#copy { background: var(--gold); color: #221800; border: 0; margin-left: auto; }
</style></head><body>
<div class="bar"><h1>${title}</h1>
<label><input id="motor" type="checkbox" /> Avec le moteur du kart</label>
<label>Volume <input id="vol" type="range" min="0" max="100" value="70" /><output id="volOut"></output></label>
<span id="count" role="status"></span><button id="copy">Copier mes choix</button></div>
<main>${cards}</main>
<script type="text/plain" id="engine">${base64(root + "src/assets/sfx/engine/kart.mp3")}</script>
<script>
const KEY = "choix-bruitages${PAGE || "-1"}", $ = (id) => document.getElementById(id);
let picks = {}; try { picks = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const sections = [...document.querySelectorAll("section")], buffers = new Map();
let ctx, playing;
const show = () => { $("volOut").textContent = $("vol").value + " %"; };
const level = () => $("vol").value / 100;
let motor;
async function engine() {
  ctx ||= new AudioContext(); ctx.resume();
  if (motor) { motor.stop(); motor = null; }
  if (!$("motor").checked) return;
  const bytes = Uint8Array.from(atob($("engine").textContent.trim()), (c) => c.charCodeAt(0)).buffer;
  const buffer = await ctx.decodeAudioData(bytes);
  if (!$("motor").checked || motor) return;
  // (son volume et son régime en jeu, à bonne allure)
  const gain = ctx.createGain(); gain.gain.value = 0.38; gain.connect(ctx.destination);
  motor = ctx.createBufferSource(); motor.buffer = buffer; motor.loop = true;
  motor.loopStart = 0.06; motor.loopEnd = buffer.duration - 0.06; motor.playbackRate.value = 1.1;
  motor.connect(gain); motor.start(0, 0.06);
}
$("vol").oninput = () => { show(); if (playing) playing.gain.gain.value = level(); }; show();
$("motor").onchange = engine;
const stop = () => { if (playing) { playing.source.onended = null; playing.source.stop(); playing.button.classList.remove("on"); playing = null; } };
async function play(button, loop) {
  ctx ||= new AudioContext(); ctx.resume();
  if (!buffers.has(button)) buffers.set(button, await ctx.decodeAudioData(Uint8Array.from(atob(button.dataset.src), (c) => c.charCodeAt(0)).buffer));
  const again = playing && playing.button === button; stop(); if (again) return;
  const gain = ctx.createGain(); gain.gain.value = level(); gain.connect(ctx.destination);
  const source = ctx.createBufferSource(); source.buffer = buffers.get(button); source.loop = loop; source.connect(gain); source.start();
  button.classList.add("on"); playing = { source, button, gain }; source.onended = stop;
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {} };
const count = () => { $("count").textContent = sections.filter((s) => picks[s.dataset.sound]?.k).length + " sur " + sections.length + " choisis"; };
for (const section of sections) {
  const pick = (picks[section.dataset.sound] ||= {}), text = section.querySelector("input");
  const draw = () => { section.classList.toggle("done", !!pick.k); for (const b of section.querySelectorAll(".keep")) b.setAttribute("aria-pressed", b.dataset.k === pick.k); count(); };
  text.value = pick.text || ""; text.oninput = () => { pick.text = text.value; save(); }; draw();
  section.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.classList.contains("play")) return play(b, !!section.dataset.loop);
    pick.k = pick.k === b.dataset.k ? "" : b.dataset.k; draw(); save();
  };
}
$("copy").onclick = () => {
  const lines = sections.map((s) => { const p = picks[s.dataset.sound]; return "- " + s.dataset.sound + " : " + (p.k || "pas choisi") + (p.text ? " (" + p.text + ")" : ""); });
  const area = document.createElement("textarea"); area.value = "Mes choix de bruitages\\n" + lines.join("\\n");
  document.body.append(area); area.select(); const done = document.execCommand("copy"); area.remove();
  $("copy").textContent = done ? "Copié !" : "Copie impossible"; setTimeout(() => ($("copy").textContent = "Copier mes choix"), 1500);
};
</script></body></html>`;
writeFileSync(out + `${name}.html`, page);
console.log(`tools/sfx/out/${name}.html`, Math.round(page.length / 1024) + " Ko");
