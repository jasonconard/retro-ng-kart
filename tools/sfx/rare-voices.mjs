/**
 * La page d'écoute des voix des animaux rares : les versions faites par rare-voices.py,
 * à choisir à l'oreille, en un seul fichier à ouvrir.
 *   node tools/sfx/rare-voices.mjs  ->  tools/sfx/out/animaux-rares.html
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const LEAVES = "Il s'en va";
/** [id, nom, où et quand, ses sons] */
const ANIMALS = [
  ["mouton-nuage", "Mouton nuage", "Vexé, il remonte au ciel", [["leave", LEAVES]]],
  ["yeti-timide", "Yéti timide", "Surpris derrière son sapin", [["leave", "« Ouh ! »"]]],
  ["macareux-pirate", "Macareux pirate", "Il lâche sa pièce", [["leave", LEAVES], ["coin", "Pièce ramassée"]]],
  ["bebe-dinosaure", "Bébé dinosaure", "Il suit le kart, puis rentre", [["call", "Il t'appelle"], ["leave", LEAVES]]],
  ["pigeon-dore", "Pigeon doré", "Il part le dernier de la volée", [["leave", LEAVES]]],
  ["dragon-bambou", "Dragon de bambou", "Il redevient une tige", [["leave", LEAVES]]],
  ["cerf-spores", "Cerf aux mille spores", "Il se dissout en spores", [["leave", LEAVES]]],
  ["ours-moussu", "Ours moussu", "Il redevient une butte", [["leave", "Il soupire"]]],
  ["mammouth-fantome", "Mammouth fantôme", "Il s'efface dans le blizzard", [["leave", LEAVES]]],
  ["phenix-cendre", "Phénix de cendre", "Quand on le regarde", [["call", "Il s'embrase"], ["leave", "Le feu retombe"]]],
  ["dragon-cascade", "Dragon de cascade", "Il retombe en gerbe", [["leave", LEAVES]]],
  ["singe-musicien", "Singe d'or musicien", "S'entend de deux fois plus loin", [["call", "Son air de flûte"], ["leave", "Il salue"]]],
  ["axolotl-lanterne", "Axolotl lanterne", "Il plonge dans sa mare", [["leave", LEAVES]]],
  ["baleine-etoiles", "Baleine aux étoiles", "Son chant, au large", [["leave", "Elle plonge"]]],
  ["bernard-kart", "Bernard-l'ermite au kart", "Il rentre dans sa coque", [["leave", LEAVES]]],
  ["tortue-ile", "Tortue-île", "Tu l'as réveillée", [["call", "Elle s'éveille"], ["leave", "Elle plonge"]]],
  ["perroquet-fantome", "Perroquet fantôme", "Il imite ton moteur", [["call", "Il imite le kart"], ["leave", "Il rit"]]],
];

const out = root + "tools/sfx/out/";
const register = JSON.parse(readFileSync(out + "rares/registre.json", "utf8"));
const base64 = (file) => readFileSync(file).toString("base64");
const from = (one) =>
  [...new Set(one.sources.map((s) => (s.url ? "vraie prise" : "fabriqué")))].join(" + ");

const cards = ANIMALS.map(([id, name, when, sounds]) => `<article>
  <header><img src="data:image/png;base64,${base64(`${root}src/assets/img/emblems/rares/${id}.png`)}" alt="" />
  <div><h2>${name}</h2><p>${when}</p></div></header>
  ${sounds.map(([kind, label]) => `<section data-sound="${id}-${kind}" data-name="${name}, ${label}" data-far="${kind === "coin" ? 0 : id === "singe-musicien" ? 520 : 260}">
    <h3>${label}</h3>
    ${register[`${id}-${kind}`].map((one, k) => `<div class="version"><button class="play" data-k="${"abc"[k]}" data-src="${base64(out + "rares/" + one.file)}">Version ${"ABC"[k]}<small>${from(one)}, ${one.long.toLocaleString("fr")} s</small></button><button class="keep" data-k="${"abc"[k]}" aria-pressed="false" aria-label="Garder la version ${"ABC"[k]} : ${name}, ${label}">Garder</button></div>`).join("\n    ")}
    <div class="version"><input type="text" placeholder="Une remarque ?" aria-label="Remarque : ${name}, ${label}" /><button class="keep none" data-k="aucune" aria-pressed="false" aria-label="Aucune version : ${name}, ${label}">Aucune</button></div>
  </section>`).join("\n  ")}
</article>`).join("\n");

const page = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Cris des animaux rares</title>
<style>
:root { color-scheme: dark; --line: #2b5470; --gold: #ffc83d; --azure: #4fdcff; }
* { box-sizing: border-box; }
body { margin: 0; background: #0b1826; color: #eaf4fb; font: 16px/1.35 system-ui, sans-serif; }
.bar { position: sticky; top: 0; z-index: 1; background: #0b1826; border-bottom: 1px solid var(--line); padding: 12px 20px; display: flex; flex-wrap: wrap; gap: 8px 28px; align-items: center; }
h1 { margin: 0; font-size: 22px; color: var(--gold); }
label { display: flex; align-items: center; gap: 10px; }
output { min-width: 5ch; font-variant-numeric: tabular-nums; }
main { padding: 20px; columns: 340px; column-gap: 14px; }
article { break-inside: avoid; margin: 0 0 14px; background: #12283b; border: 1px solid var(--line); border-radius: 10px; padding: 14px; }
article header { display: flex; gap: 12px; align-items: center; }
img { width: 56px; height: 56px; image-rendering: pixelated; }
h2 { margin: 0; font-size: 18px; } p { margin: 0; color: #a5c0d2; font-size: 14px; }
section { margin-top: 14px; display: grid; gap: 6px; }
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
<div class="bar"><h1>Cris des animaux rares</h1>
<label>Distance <input id="far" type="range" min="0" max="250" step="10" value="0" /><output id="farOut"></output></label>
<label>Volume <input id="vol" type="range" min="0" max="100" value="70" /><output id="volOut"></output></label>
<span id="count" role="status"></span><button id="copy">Copier mes choix</button></div>
<main>${cards}</main>
<script>
const KEY = "choix-cris-animaux-rares-2", $ = (id) => document.getElementById(id);
let picks = {}; try { picks = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const sections = [...document.querySelectorAll("section")], buffers = new Map();
let ctx, playing;
const show = () => { $("farOut").textContent = $("far").value + " px"; $("volOut").textContent = $("vol").value + " %"; };
$("far").oninput = $("vol").oninput = show; show();
const stop = () => { if (playing) { playing.source.onended = null; playing.source.stop(); playing.button.classList.remove("on"); playing = null; } };
async function play(button, reach) {
  ctx ||= new AudioContext(); ctx.resume();
  if (!buffers.has(button)) buffers.set(button, await ctx.decodeAudioData(Uint8Array.from(atob(button.dataset.src), (c) => c.charCodeAt(0)).buffer));
  const again = playing && playing.button === button; stop(); if (again) return;
  // (comme en jeu : plus fort de près, muet hors de portée)
  const near = reach ? Math.max(0, 1 - $("far").value / reach) ** 2 : 1;
  const gain = ctx.createGain(); gain.gain.value = near * $("vol").value / 100; gain.connect(ctx.destination);
  const source = ctx.createBufferSource(); source.buffer = buffers.get(button); source.connect(gain); source.start();
  button.classList.add("on"); playing = { source, button }; source.onended = stop;
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {} };
const count = () => { $("count").textContent = sections.filter((s) => picks[s.dataset.sound]?.k).length + " sur " + sections.length + " choisis"; };
for (const section of sections) {
  const pick = (picks[section.dataset.sound] ||= {}), text = section.querySelector("input");
  const draw = () => { section.classList.toggle("done", !!pick.k); for (const b of section.querySelectorAll(".keep")) b.setAttribute("aria-pressed", b.dataset.k === pick.k); count(); };
  text.value = pick.text || ""; text.oninput = () => { pick.text = text.value; save(); }; draw();
  section.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.classList.contains("play")) return play(b, +section.dataset.far);
    pick.k = pick.k === b.dataset.k ? "" : b.dataset.k; draw(); save();
  };
}
$("copy").onclick = () => {
  const lines = sections.map((s) => { const p = picks[s.dataset.sound]; return "- " + s.dataset.sound + " : " + (p.k || "pas choisi") + (p.text ? " (" + p.text + ")" : ""); });
  const area = document.createElement("textarea"); area.value = "Mes choix de cris\\n" + lines.join("\\n");
  document.body.append(area); area.select(); const done = document.execCommand("copy"); area.remove();
  $("copy").textContent = done ? "Copié !" : "Copie impossible"; setTimeout(() => ($("copy").textContent = "Copier mes choix"), 1500);
};
</script></body></html>`;
writeFileSync(out + "animaux-rares.html", page);
console.log("tools/sfx/out/animaux-rares.html", Math.round(page.length / 1024) + " Ko");
