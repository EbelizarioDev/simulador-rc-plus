import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const OUT = 'design/inicio-taller-hud';
mkdirSync(OUT, { recursive: true });
const img = n => 'data:image/jpeg;base64,' + readFileSync(`build/diseno/${n}.jpg`).toString('base64');

const PLANES = [
  { id: 'ranger', name: 'Ranger V2', kind: 'Entrenador · ala alta', span: 1220, len: 947, mass: 1090, stall: 26, cruise: 49, tw: 0.93, gear: 'Triciclo', flaps: 'No', mod: true },
  { id: 'pa18', name: 'PA-18 Super Cub', kind: 'Clásico · ala alta', span: 1700, len: 1136, mass: 2100, stall: 27, cruise: 58, tw: 0.9, gear: 'Rueda de cola', flaps: 'Sí' },
  { id: 'j3', name: 'Cub clásico', kind: 'Clásico · ala alta', span: 1300, len: 860, mass: 1050, stall: 25, cruise: 39, tw: 0.6, gear: 'Rueda de cola', flaps: 'No' },
  { id: 't28', name: 'Warbird T-28', kind: 'Warbird · ala baja', span: 1400, len: 1185, mass: 2450, stall: 35, cruise: 70, tw: 0.95, gear: 'Triciclo', flaps: 'Sí' },
  { id: 'extra', name: 'Acrobático', kind: 'Acrobacia · ala baja', span: 2000, len: 1830, mass: 5400, stall: 34, cruise: 84, tw: 1.5, gear: 'Rueda de cola', flaps: 'No' },
];
const ACTS = [
  ['Entrenamiento', 'Aprende y practica sin puntuación', [
    ['Aprende los controles', '4 ejercicios sin despegar', 'Todos los aviones'],
    ['Lecciones de pilotaje', '5 lecciones guiadas', 'Solo Ranger'],
    ['Escuela de maniobras', 'Aterrizaje, rizo, tonel y eslalon', 'Solo Ranger'],
    ['Aterrizaje guiado', '4 puertas y diana', 'Todos los aviones'],
    ['Aros de práctica', 'Pasada de precisión y eslalon', 'Todos los aviones'],
    ['Emergencias', 'Corte de motor y fallos', 'Todos los aviones'],
  ]],
  ['Arcade', 'Partidas cortas para divertirse', [
    ['Limbo', 'Pasa bajo una barra cada vez más baja', 'Todos los aviones'],
    ['Revienta globos', '12 globos contra el reloj', 'Todos los aviones'],
    ['Bombardeo de saquito', '5 saquitos sobre la diana', 'Todos los aviones'],
  ]],
  ['Competencia', 'Puntos, récords y rivales', [
    ['Contrarreloj', '10 aros, +3 s por fallo', 'Todos los aviones'],
    ['Concurso de toma', '5 aterrizajes puntuados', 'Todos los aviones'],
    ['Carrera multijugador', '3 vueltas entre pilones', 'Ranger · en sala'],
  ]],
];
const COLORS = [['Rojo','#e61920'],['Naranja','#ff791a'],['Amarillo','#ffce18'],['Verde','#69d629'],['Turquesa','#00cfbf'],['Azul','#2783ff'],['Violeta','#aa63ff'],['Rosa','#ff4792']];

const BASE = `
:root{--glass:rgb(9 24 35 / 94%);--ice:#b3c9d6;--mint:#73f4ce;--line:1px solid #ffffff26;--edge:clamp(10px,1.5vw,24px);--ui:system-ui,sans-serif}
*{box-sizing:border-box;margin:0}
html,body{height:100%}
body{background:#0b1b28;color:white;font:14px/1.45 var(--ui);overflow:hidden}
button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}
button:focus-visible{outline:3px solid white;outline-offset:2px}
[hidden]{display:none!important}
.screen{position:absolute;inset:0;display:none;overflow:hidden}
body[data-screen=inicio] .inicio,body[data-screen=actividades] .actividades,body[data-screen=taller] .taller,body[data-screen=vuelo] .vuelo{display:block}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.brand{font-weight:800;letter-spacing:2px;font-size:14px;display:flex;gap:10px;align-items:center}
.brand b{color:var(--mint);border:1px solid;border-radius:4px;font-size:11px;padding:2px 6px}
.cta{background:var(--mint);color:#10242c;font-weight:800;border-radius:12px}
.ghost{background:#102635f5;border:1px solid #57707f;border-radius:12px;font-weight:700}
.ghost:hover{border-color:var(--mint)}
.dim{color:var(--ice)}
.arrow{width:64px;height:64px;border-radius:50%;background:var(--glass);border:1px solid #57707f;font-size:30px;line-height:1;display:grid;place-items:center}
.arrow:hover{border-color:var(--mint);color:var(--mint)}
.bar{height:6px;border-radius:4px;background:#ffffff26;overflow:hidden}
.bar i{display:block;height:100%;background:var(--mint);transition:width .25s}
.opts{display:flex;flex-wrap:wrap;gap:6px}
.opts button{min-height:40px;padding:8px 13px;border-radius:9px;border:1px solid #57707f;background:#102635f5;font-weight:600}
.opts button[aria-pressed=true]{background:#21453f;border-color:var(--mint);color:var(--mint)}
.sw{display:flex;flex-wrap:wrap;gap:8px}
.sw button{width:36px;height:36px;border-radius:50%;background:var(--c);border:2px solid transparent}
.sw button[aria-pressed=true]{border-color:white;box-shadow:0 0 0 3px #142837}
.menu{position:absolute;inset:0;background:#0b1b28cc;display:grid;place-items:center;z-index:9}
.menu>div{background:#0b212f;border:var(--line);border-radius:13px;padding:22px;width:min(330px,92vw);display:grid;gap:8px;max-height:96vh;overflow:auto}
.menu h2{font-size:20px}
.menu button{min-height:46px;text-align:left;padding:0 16px}
.sticks{display:none}
.big{font-size:27px;font-weight:800;line-height:1.05;font-variant-numeric:tabular-nums}
.horizon{width:56px;height:56px;border-radius:50%;border:2px solid #57707f;background:linear-gradient(#2783ff 50%,#8a5a35 50%)}
@media (max-width:960px){
  .sticks{display:block}
  .sticks i{position:absolute;bottom:16px;width:118px;height:118px;border-radius:50%;border:2px solid #ffffff70;background:#0918234d}
  .sticks i:after{content:'';position:absolute;inset:0;margin:auto;width:30px;height:30px;border-radius:50%;background:var(--mint)}
  .sticks i:first-child{left:18px}.sticks i:last-child{right:18px}
  .arrow{width:50px;height:50px}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

const partsMarkup = `
  <div data-mod>
    <h3>Versión</h3><div class="opts" data-group="ver"><button aria-pressed="false">850 mm</button><button aria-pressed="true">1220 mm</button><button aria-pressed="false">1800 mm</button></div>
    <h3>Tren</h3><div class="opts" data-group="tren"><button aria-pressed="true">Triciclo</button><button aria-pressed="false">Rueda de cola</button></div>
    <h3>Flaps</h3><div class="opts" data-group="flaps"><button aria-pressed="true">Sin flaps</button><button aria-pressed="false">Kit de flaps</button></div><p class="dim note" data-flapnote hidden>El de 1800 mm los trae de fábrica.</p>
    <h3>Estructura</h3><div class="opts" data-group="est"><button aria-pressed="true">Espuma EPO</button><button aria-pressed="false">Balsa</button></div>
    <h3>Motor</h3><div class="opts" data-group="mot"><button aria-pressed="true">Eléctrico</button><button aria-pressed="false">Nitro</button></div>
    <h3>Color</h3><div class="sw">${COLORS.map(([n, c], i) => `<button aria-label="${n}" title="${n}" aria-pressed="${!i}" style="--c:${c}"></button>`).join('')}</div>
  </div>
  <p class="dim" data-nomod hidden>Este avión se vuela tal como viene. Las piezas empiezan con el Ranger.</p>`;

const menuMarkup = `
  <div class="menu" hidden role="dialog" aria-modal="true" aria-label="Menú de vuelo"><div>
    <h2>En pausa</h2>
    <button class="cta" data-menu="close">Continuar</button>
    <button class="ghost" data-menu="close">Volver a la pista</button>
    <button class="ghost" data-go="taller">Cambiar avión</button>
    <button class="ghost" data-go="actividades">Actividades</button>
    <button class="ghost" data-go="inicio">Volver al inicio</button>
  </div></div>`;
const sticks = '<div class="sticks" aria-hidden="true"><i></i><i></i></div>';
const extra = `<div class="extra" hidden><div class="horizon" role="img" aria-label="Horizonte artificial, alas niveladas"></div><div><small>Ascenso</small><div class="big">0.0</div><small>m/s</small></div><div><small>Rumbo</small><div class="big">000°</div><small>norte</small></div></div>`;

const JS = first => `
const P=${JSON.stringify(PLANES)},IMG=${JSON.stringify(Object.fromEntries(PLANES.map(p => [p.id, img('hangar-' + p.id)])))};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
let i=0;
const max=k=>Math.max(...P.map(p=>p[k]));
function go(s){document.body.dataset.screen=s;const m=$('.menu');if(m)m.hidden=true;const f=$('.'+s+' [data-focus]');if(f)f.focus({preventScroll:true});}
function render(){
  const p=P[i];
  $$('[data-img]').forEach(e=>{e.src=IMG[p.id];e.alt=p.name+' visto en el taller'});
  $$('[data-f]').forEach(e=>{const k=e.dataset.f;e.textContent=k==='count'?(i+1)+' de '+P.length:k==='full'?p.name+' · '+p.span+' mm':k==='mass'?(p.mass/1000).toFixed(2)+' kg':k==='tw'?p.tw.toFixed(2):p[k]});
  $$('[data-b]').forEach(e=>e.style.width=100*p[e.dataset.b]/max(e.dataset.b)+'%');
  $$('[data-mod]').forEach(e=>e.hidden=!p.mod);$$('[data-nomod]').forEach(e=>e.hidden=!!p.mod);
  $$('[data-pick]').forEach((e,n)=>e.setAttribute('aria-pressed',n===i));
  $$('.undefined').forEach(e=>e.hidden=true);
  if(p.mod)size();
}
function size(){
  const v=$('[data-group=ver] [aria-pressed=true]');if(!v||!P[i].mod)return;
  const base=v.textContent==='1220 mm';
  $$('[data-pending]').forEach(e=>e.hidden=base);
  const big=v.textContent==='1800 mm';
  $$('[data-group=flaps] button').forEach(b=>b.disabled=big);
  $$('[data-group=flaps]').forEach(e=>e.style.opacity=big?.5:1);
  $$('[data-flapnote]').forEach(e=>e.hidden=!big);
}
function step(n){i=(i+n+P.length)%P.length;$$('[data-pending]').forEach(e=>e.hidden=true);render()}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.go)go(d.go);
  if(d.step)step(+d.step);
  if('pick' in d){i=+d.pick;$$('[data-pending]').forEach(e=>e.hidden=true);render()}
  if(d.menu)$('.menu').hidden=d.menu==='close';
  if(d.menu==='open')$('.menu button').focus();
  if('more' in d){const x=$('.extra');x.hidden=!x.hidden;b.setAttribute('aria-expanded',!x.hidden)}
  if('tab' in d){$$('[data-tab]').forEach(t=>t.setAttribute('aria-pressed',t===b));$$('[data-sec]').forEach(s=>s.hidden=s.dataset.sec!==d.tab)}
  const g=b.closest('[data-group],.sw');
  if(g){$$('button',g).forEach(x=>x.setAttribute('aria-pressed',x===b));size()}
});
document.addEventListener('keydown',e=>{
  const s=document.body.dataset.screen;
  if((s==='taller'||(s==='inicio'&&document.body.dataset.garage))&&(e.key==='ArrowLeft'||e.key==='ArrowRight'))step(e.key==='ArrowLeft'?-1:1);
  if(e.key==='Escape'){if(s==='vuelo'){const m=$('.menu');m.hidden=!m.hidden}else go('inicio')}
});
render();go(${JSON.stringify(first)});
`;
const pending = '<p class="dim note" data-pending hidden>Las cifras de este tamaño se calculan al crear el modelo. Se muestran las del 1220.</p>';
const act = (a, cls = '') => `<button class="act ${cls}" data-go="vuelo"><strong>${a[0]}</strong><span class="dim">${a[1]}</span><small>${a[2]}</small></button>`;
const stat = (label, key, unit, bar = key) => `<div class="stat"><span class="dim">${label}</span><b><span data-f="${key}"></span>${unit}</b><div class="bar"><i data-b="${bar}"></i></div></div>`;
const facts = `<p class="dim facts"><span data-f="span"></span> mm de envergadura · <span data-f="gear"></span> · Flaps: <span data-f="flaps"></span></p>`;
const START = img('start-ranger');
const FLY = { desk: img('flight'), phone: img('phone') };

/* ---------- 1. Pista: la portada actual, con la acción clara ---------- */
const A = fly => ({ css: `
.inicio:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#051421fc 0%,#061725ef 26%,#061725ad 42%,transparent 68%)}
.home{position:absolute;z-index:1;inset:0 auto 0 0;width:min(430px,56vw);padding:4vh 0 4vh 6vw;display:flex;flex-direction:column;justify-content:center;gap:12px}
.home h1{font-size:clamp(28px,4vw,54px);line-height:1.03;letter-spacing:-.045em;margin:2vh 0 1vh}
.home .cta{font-size:22px;padding:20px 22px;text-align:left}.home .cta small{display:block;font-size:13px;font-weight:600}
.home .ghost{padding:14px 20px;text-align:left;font-size:16px}.home .ghost small{display:block;font-weight:400;color:var(--ice);font-size:13px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.corner{position:absolute;z-index:1;right:var(--edge);bottom:var(--edge);background:var(--glass);border-radius:12px;padding:12px 16px;display:flex;gap:18px;align-items:center}
.corner b{display:block}
.actividades{background:#0b212f}
.wrap{position:absolute;inset:0;overflow:auto;padding:28px clamp(16px,6vw,90px)}
.top{display:flex;align-items:center;gap:16px;margin-bottom:20px}.top h1{font-size:30px}.top .ghost,.gtop .ghost{padding:10px 16px;min-height:44px}
.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:28px}
.cols h2{font-size:20px}.act{display:block;width:100%;text-align:left;padding:13px 0;border-top:var(--line)}
.act strong{display:block;font-size:16px}.act span{display:block}.act small{color:var(--mint);font-size:12px}.act:hover strong{color:var(--mint)}
.cols h2+p{margin-bottom:12px}
.gtop{position:absolute;z-index:2;left:var(--edge);right:var(--edge);top:var(--edge);display:flex;justify-content:space-between;align-items:start}
.title{position:absolute;z-index:1;top:74px;left:0;right:320px;text-align:center}.title h1{font-size:clamp(24px,3.4vw,44px);letter-spacing:-.03em;line-height:1.1}
.taller .bg{width:calc(100% - 320px)}
.taller .arrow{position:absolute;top:46%;z-index:2}.taller .l{left:22px}.taller .r{right:342px}
.panel{position:absolute;right:0;top:0;bottom:0;width:320px;background:#0b212f;padding:22px;overflow:auto}
.panel h2{font-size:18px;margin-bottom:6px}.panel h3{font-size:13px;color:var(--ice);margin:14px 0 6px}
.stats{position:absolute;z-index:1;left:22px;right:342px;bottom:20px;display:grid;grid-template-columns:repeat(4,1fr) auto;gap:18px;align-items:end;background:var(--glass);border-radius:13px;padding:14px 18px}
.stat b{display:block;font-size:19px}.stats .cta{padding:15px 24px;font-size:16px}
.note{font-size:12px;margin-top:6px}.facts{margin-top:2px}
.hud{position:absolute;left:50%;transform:translateX(-50%);bottom:18px;background:var(--glass);border-radius:13px;padding:10px 18px;display:flex;gap:26px;align-items:center}
.hud small,.extra small{color:var(--ice);font-size:12px}.extra{display:flex;gap:22px;align-items:center;border-left:var(--line);padding-left:22px}
.hud .ghost{min-height:44px;padding:0 14px}
.vtop{position:absolute;top:14px;left:14px;right:14px;display:flex;justify-content:space-between}.vtop button{min-height:44px;padding:0 18px}
@media(max-width:960px){
 .home{padding:12px 0 12px 22px;gap:8px;width:52vw}.home h1{display:none}.home .cta{padding:11px 16px;font-size:18px}.home .ghost{padding:9px 14px;font-size:14px}
 .cols{gap:16px}.wrap{padding:14px 18px}.top{margin-bottom:10px}.top h1{font-size:22px}
 .panel{width:250px;padding:12px}.panel h3{margin:8px 0 4px}.taller .bg{width:calc(100% - 250px)}.title{top:16px;right:250px}.title h1{font-size:22px}.taller .r{right:264px}.taller .l{left:12px}
 .stats{left:12px;right:262px;bottom:10px;padding:8px 12px;gap:10px}.stat b{font-size:15px}.stats .cta{padding:11px 14px}.gtop{right:auto}
 .hud{top:8px;bottom:auto;padding:5px 12px;gap:14px}.hud .big{font-size:18px}.hud small{font-size:11px}.extra{gap:12px;padding-left:12px}.extra .horizon{width:38px;height:38px}
 .vtop{top:8px;left:8px;right:8px}.vtop button{padding:0 13px}
}`, body: `
<main class="screen inicio"><img class="bg" src="${START}" alt="Ranger en la pista de césped"><div class="home">
  <div class="brand">SIMULADOR RC <b>PLUS</b></div><h1>¿Listo para volar?</h1>
  <button class="cta" data-go="vuelo" data-focus>▶ Vuelo libre<small><span data-f="full"></span> en Club del Valle</small></button>
  <button class="ghost" data-go="actividades">Actividades<small>Entrenamiento, arcade y competencia</small></button>
  <button class="ghost" data-go="taller">Taller<small>Elige y modifica tu avión</small></button>
  <div class="row"><button class="ghost">Multijugador</button><button class="ghost">Campo</button></div>
  </div><div class="corner"><div><small class="dim">Controlas con</small><b>Teclado</b></div><button class="ghost" style="padding:10px 14px">Cambiar</button></div></main>
<main class="screen actividades"><div class="wrap"><div class="top"><button class="ghost" data-go="inicio" data-focus>← Inicio</button><h1>Actividades</h1></div>
  <div class="cols">${ACTS.map(([t, d, l]) => `<section><h2>${t}</h2><p class="dim">${d}</p>${l.map(a => act(a)).join('')}</section>`).join('')}</div></div></main>
<main class="screen taller"><img class="bg" data-img><div class="gtop"><button class="ghost" data-go="inicio" data-focus>← Inicio</button></div>
  <div class="title" aria-live="polite"><h1 data-f="name"></h1><p class="dim"><span data-f="kind"></span> · <span data-f="count"></span></p></div>
  <button class="arrow l" data-step="-1" aria-label="Avión anterior">‹</button><button class="arrow r" data-step="1" aria-label="Avión siguiente">›</button>
  <div class="stats">${stat('Crucero', 'cruise', ' km/h')}${stat('Pérdida', 'stall', ' km/h')}${stat('Empuje/peso', 'tw', '')}${stat('Peso', 'mass', '')}<button class="cta" data-go="vuelo">Volar</button></div>
  <aside class="panel" aria-label="Modificaciones"><h2>Modificaciones</h2>${facts}${pending}${partsMarkup}</aside></main>
<main class="screen vuelo"><img class="bg" src="${fly}" alt="Vista de vuelo detrás del Ranger"><div class="vtop"><button class="ghost" data-menu="open" data-focus>☰ Menú</button><button class="ghost" data-menu="open">Pausa</button></div>${sticks}
  <div class="hud"><div><small>Velocidad</small><div class="big">49 <small>km/h</small></div></div><div><small>Altura</small><div class="big">40 <small>m</small></div></div><div><small>Motor</small><div class="big">50 <small>%</small></div></div>${extra}<button class="ghost" data-more aria-expanded="false" aria-label="Más instrumentos">Más</button></div>${menuMarkup}</main>` });

/* ---------- 2. Garaje: el taller es la portada ---------- */
const B = fly => ({ garage: true, css: `
.inicio .bg,.taller .bg{object-position:50% 40%}
.taller .bg{height:calc(100% - 236px);object-position:50% 62%}.taller .veil{display:none}.ghost{white-space:nowrap}
.veil{position:absolute;inset:0;background:linear-gradient(#0b1b28cc 0,transparent 24%,transparent 56%,#0b1b28f2 88%)}
.head{position:absolute;top:24px;left:28px;right:28px;display:flex;justify-content:space-between;align-items:center}.head button{min-height:44px;padding:0 16px}
.name{position:absolute;top:82px;left:0;right:0;text-align:center}.name h1{font-size:clamp(30px,5.4vw,70px);line-height:1;letter-spacing:-.045em}
.arrow{position:absolute;top:45%;z-index:2}.l{left:28px}.r{right:28px}
.dock{position:absolute;left:28px;right:28px;bottom:26px;display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:20px}
.dock .cta{font-size:26px;padding:22px 58px}.dock .ghost{min-height:56px;padding:0 20px;font-size:16px}
.mini{display:flex;gap:24px}.mini b{display:block;font-size:22px}.right{display:flex;gap:10px;justify-content:flex-end}
.tabs{display:flex;gap:4px;justify-content:center}.tabs button{min-height:44px;padding:0 20px;font-weight:700;color:var(--ice);border-bottom:3px solid transparent}.tabs button[aria-pressed=true]{color:var(--mint);border-color:var(--mint)}
.shop{position:absolute;left:0;right:0;bottom:0;background:var(--glass);padding:14px 28px 20px;display:grid;grid-template-columns:270px 1fr auto;gap:28px;align-items:center}
.shop h3{font-size:12px;color:var(--ice);margin-bottom:5px}.shop [data-mod]{display:grid;grid-template-columns:repeat(3,auto);grid-auto-flow:row;gap:4px 22px;justify-content:start}
.shop [data-mod] h3{grid-row:auto}.shop .stat{display:grid;grid-template-columns:86px 1fr;align-items:center;gap:0 8px}.shop .stat .bar{grid-column:1/3;margin-bottom:6px}
.shop .cta{padding:18px 32px;font-size:18px}.note{font-size:12px}
.actividades{background:#0b1b28}.awrap{position:absolute;inset:0;overflow:auto;padding:24px 28px}.awrap .head{position:static;margin-bottom:22px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;max-width:1080px;margin:18px auto}
.act{text-align:left;background:#102635f5;border:1px solid #57707f;border-radius:13px;padding:22px 20px;min-height:140px;display:flex;flex-direction:column;gap:4px}
.act:hover{border-color:var(--mint)}.act strong{font-size:20px;line-height:1.2}.act small{margin-top:auto;color:var(--mint)}.lead{text-align:center;margin-top:14px}
.hudl,.hudr{position:absolute;bottom:22px;text-shadow:0 1px 4px #0b1b28,0 0 14px #0b1b28}.hudl{left:28px}.hudr{right:28px;text-align:right}
.hudl .big,.hudr .big{font-size:46px}.throttle{position:absolute;left:28px;top:36%;height:190px;width:12px;border-radius:7px;background:#0b1b28b3;overflow:hidden}.throttle i{position:absolute;bottom:0;width:100%;height:50%;background:var(--mint)}
.tl{position:absolute;left:46px;top:calc(36% + 78px);font-weight:700;text-shadow:0 1px 4px #0b1b28}
.vtop{position:absolute;top:16px;left:28px;right:28px;display:flex;justify-content:space-between}.vtop button{min-height:44px;padding:0 16px}
.extra{position:absolute;left:50%;transform:translateX(-50%);bottom:20px;display:flex;gap:22px;background:var(--glass);border-radius:13px;padding:10px 18px;align-items:center}
@media(max-width:960px){
 .head{top:10px;left:14px;right:14px}.name{top:14px;pointer-events:none}.name h1{font-size:26px}.name p{font-size:12px}.l{left:14px}.r{right:14px}
 .dock{left:14px;right:14px;bottom:12px;gap:10px}.dock .cta{font-size:19px;padding:13px 30px}.dock .ghost{min-height:46px;padding:0 12px;font-size:14px}.mini{gap:12px}.mini b{font-size:15px}.mini div:nth-child(3){display:none}
 .shop{left:auto;top:0;width:264px;padding:12px;grid-template-columns:1fr;gap:10px;overflow:auto;align-content:start}.shop .st{order:3}.shop .cta{padding:12px;order:-1}.shop [data-mod]{display:block}.shop [data-mod]>div{margin-bottom:8px}.taller .bg{height:100%;width:calc(100% - 264px)}.taller .name{right:264px}.taller .r{right:278px}
 .dock .ghost{padding:0 10px}
 .grid{gap:8px}.act{min-height:96px;padding:11px}.act strong{font-size:15px}.act span{font-size:12px}.awrap{padding:10px 14px}.awrap .head{margin-bottom:4px}.lead{margin-top:4px}
 .hudl,.hudr{bottom:auto;top:62px}.hudl{left:14px}.hudr{right:14px}.hudl .big,.hudr .big{font-size:26px}.throttle{left:150px;top:auto;bottom:18px;height:112px}.tl{left:168px;top:auto;bottom:20px}
 .vtop{top:8px;left:12px;right:12px}.extra{top:8px;bottom:auto;padding:4px 12px;gap:14px}.extra .big{font-size:17px}.extra .horizon{width:38px;height:38px}
}`, body: `
<main class="screen inicio"><img class="bg" data-img><div class="veil"></div>
  <div class="head"><div class="brand">SIMULADOR RC <b>PLUS</b></div><button class="ghost">Control: Teclado</button></div>
  <div class="name" aria-live="polite"><h1 data-f="name"></h1><p class="dim"><span data-f="kind"></span> · <span data-f="count"></span></p></div>
  <button class="arrow l" data-step="-1" aria-label="Avión anterior">‹</button><button class="arrow r" data-step="1" aria-label="Avión siguiente">›</button>
  <div class="dock"><div class="mini"><div><small class="dim">Envergadura</small><b><span data-f="span"></span> mm</b></div><div><small class="dim">Crucero</small><b><span data-f="cruise"></span> km/h</b></div><div><small class="dim">Peso</small><b data-f="mass"></b></div></div>
   <button class="cta" data-go="vuelo" data-focus>▶ Vuelo libre</button>
   <div class="right"><button class="ghost" data-go="taller">Modificar</button><button class="ghost" data-go="actividades">Actividades</button><button class="ghost">En línea</button></div></div></main>
<main class="screen actividades"><div class="awrap"><div class="head"><button class="ghost" data-go="inicio" data-focus>← Inicio</button><div class="tabs">${ACTS.map(([t], n) => `<button data-tab="${n}" aria-pressed="${!n}">${t}</button>`).join('')}</div><span class="dim" data-f="full"></span></div>
  ${ACTS.map(([, d, l], n) => `<section data-sec="${n}" ${n ? 'hidden' : ''}><p class="dim lead">${d}</p><div class="grid">${l.map(a => act(a)).join('')}</div></section>`).join('')}</div></main>
<main class="screen taller"><img class="bg" data-img><div class="veil"></div><div class="head"><button class="ghost" data-go="inicio" data-focus>← Inicio</button><span></span></div>
  <div class="name" aria-live="polite"><h1 data-f="name"></h1><p class="dim"><span data-f="kind"></span></p></div>
  <button class="arrow l" data-step="-1" aria-label="Avión anterior">‹</button><button class="arrow r" data-step="1" aria-label="Avión siguiente">›</button>
  <div class="shop"><div class="st">${stat('Crucero', 'cruise', ' km/h')}${stat('Pérdida', 'stall', ' km/h')}${stat('Empuje', 'tw', ' × peso')}${stat('Peso', 'mass', '')}</div><div>${partsMarkup.replace(/<h3>(.*?)<\/h3>(<div class="(?:opts|sw)".*?<\/div>)/g, '<div><h3>$1</h3>$2</div>')}${pending}</div><button class="cta" data-go="vuelo">Volar</button></div></main>
<main class="screen vuelo"><img class="bg" src="${fly}" alt="Vista de vuelo detrás del Ranger"><div class="vtop"><button class="ghost" data-menu="open" data-focus>☰ Menú</button><button class="ghost" data-more aria-expanded="false">Instrumentos</button></div>${sticks}
  <div class="hudl"><div class="big">49</div>km/h</div><div class="hudr"><div class="big">40</div>m de altura</div><div class="throttle"><i></i></div><div class="tl">50 %<br>motor</div>${extra}${menuMarkup}</main>` });

/* ---------- 3. Tablero: todo a la vista ---------- */
const C = fly => ({ css: `
.inicio,.actividades,.taller{background:#0b1b28}
.board{position:absolute;inset:0;padding:22px 28px;display:grid;grid-template:auto 1.25fr 1fr/1.5fr 1fr 1fr;gap:14px}
.board header{grid-column:1/4;display:flex;justify-content:space-between;align-items:center}.board header button{min-height:44px;padding:0 16px}
.tile{position:relative;border-radius:13px;overflow:hidden;text-align:left;border:1px solid #57707f;display:flex;flex-direction:column;justify-content:flex-end;padding:20px;background:#102635f5}
.tile:hover{border-color:var(--mint)}.tile .bg{z-index:0}.tile:has(.bg):after{content:'';position:absolute;inset:40% 0 0;background:linear-gradient(transparent,#0b1b28)}
.tile>*:not(.bg){position:relative;z-index:1}.tile strong{font-size:22px;line-height:1.15}.fly{grid-row:2/4}.fly strong{font-size:clamp(34px,4.6vw,60px);letter-spacing:-.04em}
.fly .go{align-self:start;margin-top:14px;font-size:20px;padding:15px 30px}.shopt{grid-column:2/4}
.sec{justify-content:flex-start}.sec ul{list-style:none;padding:0;margin-top:8px;color:var(--ice)}
.sec li{line-height:1.7}.lower{grid-column:2/4;display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.wrap{position:absolute;inset:0;overflow:auto;padding:22px 28px}.top{display:flex;gap:16px;align-items:center;margin-bottom:16px}.top button{min-height:44px;padding:0 16px}.top h1{font-size:28px}
.list h2{font-size:15px;color:var(--mint);margin:16px 0 4px}.act{display:grid;grid-template-columns:240px 1fr 150px;gap:16px;width:100%;text-align:left;padding:11px 14px;border-top:var(--line);align-items:center;min-height:44px}.act strong{font-size:16px}.act small{text-align:right;color:var(--ice)}.act:hover{background:#0b212f}
.split{position:absolute;inset:80px 0 0;display:grid;grid-template-columns:380px 1fr 310px}
.rail{padding:0 0 0 28px;overflow:auto}.rail button{display:grid;grid-template-columns:1fr auto auto;gap:14px;width:100%;text-align:left;padding:15px 14px;border-top:var(--line);align-items:center}.rail button b{font-size:16px}.rail button small{display:block;color:var(--ice);font-weight:400}
.rail button[aria-pressed=true]{background:#21453f;color:var(--mint)}.rail .hd{display:grid;grid-template-columns:1fr auto auto;gap:14px;padding:0 14px 6px;color:var(--ice);font-size:12px}
.view{position:relative;overflow:hidden}.view .bg{object-fit:contain;background:linear-gradient(#2b3439 32%,#3d566e 60%);transform:scale(1.12)}.view .cta{position:absolute;left:50%;transform:translateX(-50%);bottom:22px;padding:15px 44px;font-size:18px}.view .arrow{position:absolute;top:44%}.view .l{left:12px}.view .r{right:12px}
.side{padding:0 24px 20px;overflow:auto}.side h2{font-size:22px}.side h3{font-size:13px;color:var(--ice);margin:13px 0 5px}.note{font-size:12px;margin-top:6px}
.strip{position:absolute;top:0;left:0;right:0;background:var(--glass);display:flex;align-items:center;gap:30px;padding:6px 16px;min-height:56px}.strip .big{font-size:22px;display:inline}.strip button{min-height:44px;padding:0 16px}.strip .mid{display:flex;gap:30px;margin:0 auto;align-items:center}.strip small{color:var(--ice)}
.extra{display:flex;gap:22px;align-items:center}.extra>div:not(.horizon){display:flex;gap:6px;align-items:baseline}.extra .horizon{width:40px;height:40px}
@media(max-width:960px){
 .board{padding:10px 14px;gap:8px}.board header button{min-height:40px}.tile{padding:11px}.tile strong{font-size:16px}.fly strong{font-size:30px}.fly .go{padding:10px 22px;margin-top:6px;font-size:17px}.lower{gap:8px}.sec ul{display:none}.sec .dim{font-size:12px}
 .wrap{padding:10px 14px}.top{margin-bottom:4px}.act{grid-template-columns:190px 1fr 120px}
 .split{inset:58px 0 0;grid-template-columns:240px 1fr 226px}.rail{padding-left:12px}.rail button{padding:8px;gap:8px}.rail button small{display:none}.rail button b{font-size:14px}.side{padding:0 12px 12px}.side h2{font-size:17px}.view .cta{bottom:8px;padding:11px 26px}.view .arrow{display:none}
 .strip{gap:10px;padding:2px 8px;min-height:48px}.strip .mid{gap:16px}.strip .big{font-size:18px}.strip button{padding:0 12px}.extra{gap:12px}.extra .horizon{width:34px;height:34px}.extra small:first-child{display:none}
}`, body: `
<main class="screen inicio"><div class="board"><header><div class="brand">SIMULADOR RC <b>PLUS</b></div><button class="ghost">Control: Teclado</button></header>
  <button class="tile fly" data-go="vuelo" data-focus><img class="bg" src="${START}" alt="" style="object-position:86% 50%"><strong>Vuelo libre</strong><span><span data-f="full"></span> en Club del Valle</span><span class="cta go">▶ Volar ahora</span></button>
  <button class="tile shopt" data-go="taller"><img class="bg" data-img><strong>Taller</strong><span class="dim">5 aviones. Cambia de modelo y ponle piezas</span></button>
  <div class="lower">${ACTS.map(([t, d, l]) => `<button class="tile sec" data-go="actividades"><strong>${t}</strong><span class="dim">${d}</span><ul>${l.slice(0, 6).map(a => `<li>${a[0]}</li>`).join('')}</ul></button>`).join('')}</div></div></main>
<main class="screen actividades"><div class="wrap"><div class="top"><button class="ghost" data-go="inicio" data-focus>← Inicio</button><h1>Actividades</h1></div><div class="list">${ACTS.map(([t, , l]) => `<section><h2>${t}</h2>${l.map(a => act(a)).join('')}</section>`).join('')}</div></div></main>
<main class="screen taller"><div class="wrap" style="bottom:auto"><div class="top"><button class="ghost" data-go="inicio" data-focus>← Inicio</button><h1>Taller</h1></div></div>
  <div class="split"><nav class="rail" aria-label="Aviones"><div class="hd"><span>Avión</span><span>Crucero</span><span>Peso</span></div>${PLANES.map((p, n) => `<button data-pick="${n}" aria-pressed="${!n}"><b>${p.name}<small>${p.span} mm · ${p.kind}</small></b><span>${p.cruise} km/h</span><span>${(p.mass / 1000).toFixed(2)} kg</span></button>`).join('')}</nav>
  <div class="view"><img class="bg" data-img><button class="arrow l" data-step="-1" aria-label="Avión anterior">‹</button><button class="arrow r" data-step="1" aria-label="Avión siguiente">›</button><button class="cta" data-go="vuelo">Volar</button></div>
  <aside class="side" aria-label="Modificaciones"><h2 data-f="name" aria-live="polite"></h2>${facts}${pending}${partsMarkup}</aside></div></main>
<main class="screen vuelo"><img class="bg" src="${fly}" alt="Vista de vuelo detrás del Ranger">${sticks}<div class="strip"><button class="ghost" data-menu="open" data-focus>☰ Menú</button><div class="mid"><span><small>Vel </small><span class="big">49</span> <small>km/h</small></span><span><small>Alt </small><span class="big">40</span> <small>m</small></span><span><small>Motor </small><span class="big">50</span> <small>%</small></span>${extra}</div><button class="ghost" data-more aria-expanded="false">Más</button></div>${menuMarkup}</main>` });

const page = (t, d, first) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t}</title><style>${BASE}${d.css}</style></head><body data-screen="${first}"${d.garage ? ' data-garage="1"' : ''}>${d.body}<script>${JS(first)}</script></body></html>\n`;
const boards = [
  ['01-pista', 'Pista', A, 'Se parece a la portada de hoy y tiene un solo botón enorme para volar. El avión se elige en otra pantalla.'],
  ['02-garaje', 'Garaje', B, 'La portada ya es el garaje: avión al centro y flechas, como Need for Speed Underground. Es la más vistosa; las actividades quedan un paso más atrás.'],
  ['03-tablero', 'Tablero', C, 'Todo a la vista y aviones fáciles de comparar en una lista. Es la más práctica, pero la menos emocionante.'],
];
const manifest = { feature: 'odd/tasks/selector-y-piezas.md', title: 'Inicio, taller y HUD', brief: 'Menú de inicio con Vuelo libre claro y Actividades (entrenamiento, arcade, competencia), taller de aviones con flechas, estadísticas y piezas, y HUD despejado que no tape el avión en celular.', artboards: [] };
for (const [f, t, make, tradeoff] of boards) {
  writeFileSync(`${OUT}/${f}.html`, page(t, make(FLY.desk), 'inicio'));
  manifest.artboards.push({ file: `${f}.html`, title: t, tradeoff, width: 1280, height: 800 });
}
for (const [f, t, make] of boards) {
  const g = f.replace(/^0(\d)/, (_, n) => '0' + (+n + 3)) + '-celular';
  writeFileSync(`${OUT}/${g}.html`, page(t + ' · celular', make(FLY.phone), 'vuelo'));
  manifest.artboards.push({ file: `${g}.html`, title: `${t} · celular`, tradeoff: 'Mismo diseño en un celular horizontal, abierto en vuelo. El menú lleva a las demás pantallas.', width: 844, height: 390 });
}
writeFileSync(`${OUT}/design.json`, JSON.stringify(manifest, null, 2) + '\n');
