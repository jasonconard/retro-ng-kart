/**
 * @schema 2.11
 * @input modules: number = 25
 * @input ink: color = #0A0A12
 * @input paper: color = #F5F2FA
 */
const m = Math.max(21, Math.floor(pencil.input.modules));
const s = Math.min(pencil.width, pencil.height) / (m + 2);
const out = [{type:"rectangle",name:"QR Paper",x:0,y:0,width:pencil.width,height:pencil.height,fill:pencil.input.paper,cornerRadius:s}];
const finder = (cx, cy) => (x, y) => { const dx = x - cx, dy = y - cy; if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return null; const e = dx === 0 || dy === 0 || dx === 6 || dy === 6; const c = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4; return e || c; };
const fs = [finder(0,0), finder(m-7,0), finder(0,m-7)];
for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
  let on = null;
  for (const f of fs) { const r = f(x, y); if (r !== null) on = r; }
  const sep = (x <= 7 && y <= 7) || (x >= m-8 && y <= 7) || (x <= 7 && y >= m-8);
  if (on === null) on = sep ? false : (y === 6 || x === 6) ? (x + y) % 2 === 0 : Math.random() < 0.5;
  if (on) out.push({type:"rectangle",name:"M",x:(x+1)*s,y:(y+1)*s,width:s+0.3,height:s+0.3,fill:pencil.input.ink});
}
return out;