import { writeFileSync } from 'node:fs'; import { homedir } from 'node:os';
import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
const pasos=[
['1','Las palancas','Este es tu avión, listo en la pista. Con estos mandos lo controlas.','Señala las teclas','Señala las dos palancas','Toca <b>Entendido</b>'],
['2','Acelera','Sube el gas poco a poco hasta el máximo.','Mantén <b>W</b>','Palanca izquierda hacia arriba','El gas pasa del 80 %'],
['3','Mantén el rumbo','Si se va de lado, corrige con toques cortos.','<b>A</b> y <b>D</b>','Palanca izquierda, a los lados','El avión toma velocidad'],
['4','Despega','¡Ya tiene velocidad! Levanta el morro con suavidad.','Mantén <b>↓</b> un poco','Palanca derecha hacia ti','Llega a 10 m de altura'],
['5','Nivela y baja el gas','Ya vuelas. Suelta la palanca y deja el gas a la mitad.','<b>S</b> para bajar gas','Palanca izquierda a la mitad','Vuela nivelado 3 segundos'],
['6','Gira','Inclina un poco las alas, suelta y tira apenas del morro.','<b>←</b> o <b>→</b>, luego <b>↓</b>','Palanca derecha, de lado','Da media vuelta'],
['7','Cuando viene hacia ti','Ahora izquierda y derecha se ven al revés. Truco: mueve la palanca hacia el ala que está baja.','<b>←</b> <b>→</b>','Palanca derecha','Nivela las alas viniendo de frente'],
['8','Si algo sale mal','Con este botón pausas y con este vuelves a la pista. Pruébalo: pausa y continúa.','<b>Espacio</b> y <b>R</b>','Botones <b>Pausa</b> y <b>Volver a la pista</b>','Pausa y continúa. Sigue en el aire'],
];
const tarj=([n,t,m,k,d,ok])=>`<div class="paso"><div class="cab"><i>${n}</i><h3>${t}</h3></div><p class="msg">«${m}»</p><dl><dt>Teclado</dt><dd>${k}</dd><dt>Celular</dt><dd>${d}</dd></dl><p class="ok">Avanza cuando: ${ok}</p></div>`;
const html=`<!doctype html><meta charset="utf-8"><title>Tutorial del primer vuelo libre</title><style>
*{box-sizing:border-box}body{margin:0;background:#f3f6f8;color:#14232f;font:16px/1.4 system-ui,sans-serif;padding:32px 40px;width:1600px}
h1{margin:0;font-size:32px}.sub{margin:4px 0 24px;color:#4a6070;font-size:18px}h2{font-size:18px;margin:26px 0 10px;color:#2d4656}
.fila{display:flex;align-items:center;gap:12px}.caja{background:#fff;border:2px solid #9fb4c2;border-radius:12px;padding:12px 16px;flex:1}.caja b.l{color:#0c7f66;margin-right:4px}
.f{font-size:26px;color:#5c7687}.preg{border-color:#0c7f66;background:#e8f7f2;flex:1.7}.bot{display:inline-block;border-radius:8px;padding:6px 14px;margin:8px 8px 0 0;background:#0c7f66;color:#fff;font-weight:600}.bot.s{background:#fff;color:#14232f;border:1px solid #9fb4c2}
.no{margin-top:10px;padding:10px 16px;border-left:4px solid #9fb4c2;color:#33495a}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:26px 34px}.paso{background:#fff;border:2px solid #9fb4c2;border-radius:12px;padding:14px 16px;position:relative;display:flex;flex-direction:column}
.paso:not(:nth-child(4n)):after{content:"→";position:absolute;right:-29px;top:42%;font-size:26px;color:#5c7687}.paso:last-child:after{display:none}
.cab{display:flex;gap:10px;align-items:center}.cab i{font-style:normal;background:#14232f;color:#fff;border-radius:50%;width:30px;height:30px;display:grid;place-items:center;font-weight:700}h3{margin:0;font-size:19px}
.msg{margin:10px 0;font-size:17px;flex:1}dl{display:grid;grid-template-columns:76px 1fr;margin:0;gap:3px 6px;font-size:15px}dt{color:#5a7080}dd{margin:0}.ok{margin:10px 0 0;padding-top:8px;border-top:1px solid #d6e0e6;color:#0a6c57;font-size:15px}
.vuelo{position:relative;height:300px;border-radius:14px;overflow:hidden;background:linear-gradient(#8fc3e6 0 62%,#7fa65a 62%)}.barra{position:absolute;top:16px;right:24px;display:flex;gap:10px}.barra span{background:#14232fdd;color:#fff;border-radius:8px;padding:9px 16px}.barra .foco{outline:4px solid #5cf0c5}
.globo{position:absolute;top:84px;right:24px;width:390px;background:#fff;border-radius:14px;padding:14px 18px;box-shadow:0 6px 20px #0004;font-size:17px}.globo:before{content:"";position:absolute;top:-14px;right:62px;border:14px solid transparent;border-top:0;border-bottom-color:#fff}
.avion{position:absolute;left:760px;top:70px;font-size:64px;color:#fff;transform:rotate(-20deg)}.pista{position:absolute;left:640px;bottom:0;width:150px;height:112px;background:#777;clip-path:polygon(42% 0,58% 0,100% 100%,0 100%)}.nota{position:absolute;left:24px;bottom:20px;width:480px;background:#fffd;border-radius:10px;padding:12px 16px}
.tres{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}.choque{border-color:#d08a1d;background:#fff6e6}
</style><h1>Tutorial del primer vuelo libre</h1><p class="sub">Versión 3, aprobada por el piloto con el globo final. Para cambiar algo, dime la letra o el número.</p>
<h2>Cómo empieza</h2><div class="fila"><div class="caja"><b class="l">A</b>Elige su avión y su control. Si es difícil, se le sugiere el Ranger, sin obligarlo</div><span class="f">→</span><div class="caja"><b class="l">B</b>Entra a vuelo libre por primera vez. El avión espera en la pista, en pausa</div><span class="f">→</span><div class="caja preg"><b class="l">C</b>«Veo que es tu primera vez aquí. ¿Quieres un tutorial guiado?»<br><span class="bot">Sí, vamos</span><span class="bot s">Ahora no</span></div><span class="f">→</span><div class="caja"><b class="l">D</b>Se quita el viento y se activa el modo suave mientras aprende</div></div>
<div class="no"><b>Ahora no:</b> vuela normal y no se vuelve a preguntar. El tutorial queda en el menú para cuando lo quiera.</div>
<h2>Los ocho pasos: un mensaje corto cada vez, y avanza al hacer la acción</h2><div class="grid">${pasos.map(tarj).join('')}</div>
<h2>Cómo sigue y qué pasa si falla</h2><div class="tres"><div class="caja choque"><b class="l">E</b><b>Si choca:</b> «No pasa nada, a todos nos pasa». Repite solo ese paso. Si ya volaba, reaparece en el aire.</div><div class="caja"><b class="l">F</b><b>Siempre a la vista:</b> en qué paso va (3 de 8) y un botón <b>Saltar tutorial</b>. Entre pasos importantes el vuelo se pausa para que lea con calma.</div><div class="caja preg"><b class="l">G</b><b>Al terminar, todavía en el aire:</b> «¡Ya sabes volar!» y aparece el globo H.</div></div>
<h2>El globo final, sobre la pantalla de vuelo</h2><div class="vuelo"><div class="barra"><span>?</span><span>Ⅱ Pausa</span><span class="foco">☰ Opciones</span></div>
<div class="globo"><b class="l">H</b>Aquí tienes más tutoriales: aterrizar, taller y actividades. Entra cuando quieras.<br><span class="bot">Entendido</span></div><div class="pista"></div><div class="avion">✈</div>
<div class="nota">El vuelo sigue detrás del globo. Se cierra con <b>Entendido</b> o solo, al abrir ese menú.<br>Los tutoriales estarán en <b>Opciones → Práctica → Tutoriales</b>.</div></div>`;
writeFileSync('primer-vuelo.html',html);
const b=await chromium.launch({executablePath:homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'});
const p=await b.newPage({viewport:{width:1600,height:900}});await p.setContent(html);await p.screenshot({path:'primer-vuelo.png',fullPage:true});await b.close();
