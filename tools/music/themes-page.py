"""Une page d'écoute de musiques : « garder » et « copier mes choix ».

    .venv/bin/python tools/music/themes-page.py <page.json> <dossier des sons> <page.html>

page.json : { "titre", "cle", "intro", "groupes": [{ "id", "titre", "texte", "boucle",
"versions": [["a", nom, texte, fichier]] }], "liens" : le chemin des sons depuis la page,
pour ne pas les mettre dedans (facultatif) } ; « Garder » par version, une par groupe.
"""

import base64
import html
import json
import sys
from pathlib import Path

PAGE = json.loads(Path(sys.argv[1]).read_text())
SOUNDS = Path(sys.argv[2])


def data(name, kind):
    if PAGE.get("liens"):
        return html.escape(f"{PAGE['liens']}/{name}")
    raw = base64.b64encode((SOUNDS / name).read_bytes()).decode()
    return f"data:audio/{kind};base64,{raw}"


parts = []
for group in PAGE["groupes"]:
    key, title = group["id"], html.escape(group["titre"])
    loop = "loop" if group.get("boucle") else ""
    cards = "".join(
        f'<article data-v="{v}" data-nom="{html.escape(n)}"><h3>{v.upper()}. {html.escape(n)}</h3>'
        f'<p>{html.escape(d)}</p><audio controls preload="none" {loop} '
        f'aria-label="{title}, {html.escape(n)}" src="{data(file, "mp4")}"></audio>'
        f'<button type="button" class="garder" aria-pressed="false">Garder</button></article>'
        for v, n, d, file in group["versions"])
    parts.append(f'<section data-id="{key}" data-nom="{title}"><h2>{title}</h2><p>{html.escape(group["texte"])}</p>'
                 f'<div class="cartes">{cards}</div><input type="text" aria-label="Une remarque sur {title}" '
                 'placeholder="Une remarque ?"></section>')

Path(sys.argv[3]).write_text(f"""<!doctype html><html lang="fr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(PAGE["titre"])}</title><style>
*{{box-sizing:border-box}}body{{font:16px/1.5 system-ui;background:#14181f;color:#e9eef4;margin:0}}
main{{max-width:900px;margin:auto;padding:24px 16px 120px}}h1{{font-size:26px;margin:0 0 6px}}h2{{font-size:20px;margin:0}}
h3{{font-size:16px;margin:0;color:#ffcf6b}}p{{margin:0 0 10px;color:#b9c3cf}}section{{margin:32px 0}}
.cartes{{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}}
article{{background:#1b2029;border-radius:8px;padding:14px;display:flex;flex-direction:column}}article p{{flex:1}}
audio{{width:100%;display:block}}button{{font:inherit;min-height:44px;padding:8px 16px;margin-top:10px;border-radius:6px;
border:1px solid #465061;background:#262d39;color:inherit;cursor:pointer}}button[aria-pressed=true]{{background:#1f6b45;border-color:#46b17c}}
:focus-visible{{outline:2px solid #8fc7ff;outline-offset:2px}}input,textarea{{font:inherit;width:100%;min-height:44px;margin-top:12px;
padding:8px 12px;border-radius:6px;border:1px solid #465061;background:#10141a;color:inherit}}textarea{{height:150px}}
ul{{list-style:none;padding:0}}li{{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:12px;align-items:center;margin:8px 0}}
footer{{position:fixed;inset:auto 0 0;background:#0f1319;border-top:1px solid #2c3442;padding:10px 16px}}
footer div{{max-width:900px;margin:auto;display:flex;gap:12px;align-items:center;justify-content:space-between}}
#copier{{background:#2b62a8;border-color:#5b93dc;margin:0}}</style>
<main><h1>{html.escape(PAGE["titre"])}</h1><p>{html.escape(PAGE["intro"])}</p>
{''.join(parts)}
</main>
<footer><div><span id="compte" role="status"></span><button type="button" id="copier">Copier mes choix</button></div></footer>
<script>
const CLE="roam-riders.{PAGE["cle"]}",sections=[...document.querySelectorAll("section[data-id]")];let choix={{}};
try{{choix=JSON.parse(localStorage.getItem(CLE))||{{}}}}catch{{}}
const compte=document.getElementById("compte");
function montrer(){{let n=0;for(const s of sections){{const c=choix[s.dataset.id]||{{}};if(c.v)n++;for(const a of s.querySelectorAll("article")){{
const oui=c.v===a.dataset.v,b=a.querySelector("button");b.setAttribute("aria-pressed",oui);b.textContent=oui?"Gardée":"Garder"}}}}compte.textContent=n+" sur "+sections.length+" choisis"}}
function noter(id,v){{choix[id]={{...choix[id],...v}};try{{localStorage.setItem(CLE,JSON.stringify(choix))}}catch{{}}montrer()}}
for(const s of sections){{const id=s.dataset.id,i=s.querySelector("input");i.value=(choix[id]||{{}}).mot||"";i.oninput=()=>noter(id,{{mot:i.value}});
for(const a of s.querySelectorAll("article"))a.querySelector("button").onclick=()=>noter(id,{{v:(choix[id]||{{}}).v===a.dataset.v?"":a.dataset.v}})}}
const sons=[...document.querySelectorAll("audio")];for(const s of sons)s.onplay=()=>sons.forEach(a=>a!==s&&a.pause());
document.getElementById("copier").onclick=async()=>{{const t="Mes choix, {PAGE["cle"]} :\\n"+sections.map(s=>{{const c=choix[s.dataset.id]||{{}},a=c.v&&s.querySelector('[data-v="'+c.v+'"]');
return"- "+s.dataset.nom+" : "+(a?c.v.toUpperCase()+" "+a.dataset.nom:"aucune")+(c.mot?" ("+c.mot+")":"")}}).join("\\n");
try{{await navigator.clipboard.writeText(t);compte.textContent="Copié, colle-le dans la conversation"}}catch{{let z=document.querySelector("textarea");
if(!z){{z=document.createElement("textarea");z.setAttribute("aria-label","Mes choix à copier");document.querySelector("main").append(z)}}z.value=t;z.focus();z.select()}}}};
montrer();
</script></html>""")
