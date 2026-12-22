import { criaCena, FORA, RAIO0, suave, mix } from './cena.js';
const $ = s => document.querySelector(s), palco = $('#palco'), chapa = $('.chapa'), nome = $('#nome'), conta = $('#conta'), site = $('.site');
const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const tempo = 2600;
let chao = 'agua', luz = 'chega', vez = 0, cena = null, pular = false, visivel = true, pronto = false;
const TOTAL = 63, espera = ms => new Promise(ok => setTimeout(ok, ms));
new IntersectionObserver(([e]) => { visivel = e.isIntersecting; }).observe(palco);

const estado = { e: 0, sobe: 0, fora: 1, lamp: 0, piso: 0, projeta: 0, giro: 0, t: 0, dt: 0 };
const raioPx = () => Math.min(palco.clientHeight * .43, palco.clientWidth * (palco.clientWidth < 560 ? .47 : .4));
function pinta() { cena?.poe({ ...estado, raioPx: raioPx() }); cena?.pinta(); }
// Laço de repouso: anéis giram devagar.
let antes = 0;
requestAnimationFrame(function volta(t) { const dt = Math.min(.05, (t - antes) / 1000); antes = t; if (visivel && cena && estado.vivo) { estado.dt = dt; if (!calmo.matches) { estado.t += dt; estado.giro += dt * .06; } pinta(); } requestAnimationFrame(volta); });

function anima(ms, passo) {
  const minha = vez;
  return new Promise(ok => { const t0 = performance.now(); (function q(t) { if (minha !== vez) return; const k = pular || calmo.matches ? 1 : Math.min(1, Math.max(0, (t - t0) / ms)); passo(k); k < 1 ? requestAnimationFrame(q) : ok(); })(t0); });
}

// A chapa vista de cima: 6 gomos com o mesmo metal, 7 emendas em círculo (as bordas dos anéis) e o globo no meio.
function montaChapa() {
  const W = palco.clientWidth, H = palco.clientHeight, px = raioPx() / FORA, cx = W / 2, cy = H / 2, longe = Math.hypot(W, H);
  const raios = [1, ...Array.from({ length: 8 }, (_, i) => RAIO0 - .0175 + i * .205)];
  let svg = '';
  for (const r of raios) svg += `<circle cx="${cx}" cy="${cy + 1}" r="${r * px}" stroke="#fff" stroke-opacity=".4"/><circle cx="${cx}" cy="${cy}" r="${r * px}" stroke="#30363b" stroke-opacity=".62"/>`;
  for (let i = 0; i < 6; i++) { const a = (i / 6 + 1 / 12) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); svg += `<path d="M${cx + 1} ${cy + 1}L${cx + x * longe + 1} ${cy + y * longe + 1}" stroke="#fff" stroke-opacity=".35"/><path d="M${cx} ${cy}L${cx + x * longe} ${cy + y * longe}" stroke="#30363b" stroke-opacity=".62"/>`; }
  // rebites nas emendas de fora
  for (let i = 0; i < 6; i++) for (let k = 0; k < 9; k++) { const a = (i / 6 + 1 / 12) * Math.PI * 2, d = (FORA + .22 + k * .32) * px; for (const s of [-1, 1]) svg += `<circle cx="${cx + Math.cos(a) * d - Math.sin(a) * 9 * s}" cy="${cy + Math.sin(a) * d + Math.cos(a) * 9 * s}" r="2" fill="#4a5156" stroke="#fff" stroke-opacity=".35" stroke-width=".7"/>`; }
  chapa.innerHTML = Array.from({ length: 6 }, (_, i) => {
    const a = i / 6 * Math.PI * 2, p = [-1, 1].map(s => a + s * (Math.PI / 6 + .0006)).map(b => `${cx + Math.cos(b) * longe}px ${cy + Math.sin(b) * longe}px`);
    return `<div class="gomo" data-a="${a}" style="--corte:polygon(${cx}px ${cy}px,${p[0]},${p[1]})"><i></i><svg fill="none">${svg}</svg></div>`;
  }).join('');
}

function poeNome(classe) { nome.className = 'nome ' + classe; nome.style.transform = ''; }
// O nome sai do meio e vai para o lugar dele no site.
function levaNome(k) {
  const W = palco.clientWidth, H = palco.clientHeight, estreito = W < 560, w = nome.offsetWidth, h = nome.offsetHeight;
  const alvoL = estreito ? .46 * W : Math.min(.27 * W, 380), s = mix(1, alvoL / w, suave(k));
  const x = mix(-w / 2, (estreito ? 16 : .03 * W) - W / 2, suave(k)), y = mix(-h / 2, .05 * H - H / 2, suave(k));
  nome.style.transform = `translate(${x}px,${y}px) scale(${s})`;
  site.firstElementChild.style.top = .05 * H + h * s * (estreito ? 1 : 1.96) + 12 + 'px';
  // "Models" desce para a segunda linha no caminho.
  const m = nome.lastElementChild;
  if (!estreito) m.style.transform = `translate(${-m.offsetLeft * suave(Math.max(0, (k - .3) / .7))}px,${h * .96 * suave(Math.min(1, k * 1.8))}px)`; else m.style.transform = '';
}

const marca = () => { for (const [a, v] of [['c', chao], ['l', luz]]) document.querySelectorAll(`[data-${a}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset[a] === v)); };

// A câmera chegou: liga o projetor, depois o chão, depois a cúpula, de baixo para cima.
async function acende() {
  await anima(1700, k => {
    estado.lamp = suave(Math.min(1, k / .4)); estado.piso = Math.min(1, Math.max(0, (k - .1) / .6)); estado.projeta = Math.max(0, (k - .32) / .68);
  });
}

async function toca() {
  const minha = ++vez; pular = false; pronto = false; marca();
  site.classList.remove('on'); conta.style.opacity = 1; chapa.style.cssText = ''; chapa.innerHTML = '';
  const acesa = luz === 'ja' ? 1 : 0;
  Object.assign(estado, { e: 0, sobe: 0, fora: 1, lamp: acesa, piso: acesa, projeta: acesa, giro: 0, vivo: false });
  palco.style.setProperty('--p', 0); palco.style.setProperty('--a', '200deg');
  montaChapa(); poeNome('metal'); levaNome(0);
  if (cena) { await cena.poeChao(chao); if (minha !== vez) return; pinta(); }

  // Carregamento simulado: chega aos trancos, como arquivo de verdade.
  let feito = 0, mostrado = 0;
  const chega = (async () => { while (feito < TOTAL && minha === vez) { await espera(tempo / TOTAL * (.3 + 1.4 * Math.abs(Math.sin(feito * 2.3)))); feito++; } })();
  await new Promise(ok => (function q() {
    if (minha !== vez) return;
    mostrado += (feito - mostrado) * .12; if (TOTAL - mostrado < .15 && feito === TOTAL) mostrado = TOTAL;
    const p = mostrado / TOTAL; palco.style.setProperty('--p', p); palco.style.setProperty('--a', 200 + p * 360 + 'deg');
    const txt = `${Math.round(mostrado)} de ${TOTAL} imagens`; if (conta.textContent !== txt) conta.textContent = txt;
    mostrado < TOTAL || !cena ? requestAnimationFrame(q) : ok();
  })());
  await chega; if (minha !== vez) return;
  await espera(calmo.matches ? 0 : 220); if (minha !== vez) return;
  conta.style.opacity = 0; estado.vivo = true;

  await anima(1000, k => {
    // Primeiro uma fresta, depois os gomos correm para fora.
    const f = k < .22 ? suave(k / .22) * .012 : .012 + suave((k - .22) / .78) * .99, d = f * Math.hypot(palco.clientWidth, palco.clientHeight) * .62;
    chapa.querySelectorAll('.gomo').forEach(g => { const a = +g.dataset.a; g.style.transform = `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px)`; });
    if (k > .3 && !nome.classList.contains('branco')) nome.className = 'nome branco';
  });
  if (minha !== vez) return; chapa.innerHTML = '';
  // A luz do dia fica para trás enquanto a câmera desce.
  await anima(2900, k => {
    estado.sobe = Math.min(1, k / .34); estado.e = Math.max(0, (k - .18) / .82);
    estado.fora = 1 - suave(Math.min(1, Math.max(0, (k - .12) / .68))); levaNome(Math.min(1, Math.max(0, (k - .22) / .6)));
  });
  if (minha !== vez) return;
  site.classList.add('on'); pronto = true;                 // já dá para usar; a luz liga por cima
  if (luz === 'chega') { await espera(calmo.matches ? 0 : 220); if (minha !== vez) return; await acende(); }
}

document.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { luz = b.dataset.l; palco.scrollIntoView({ block: 'start' }); toca(); });
// Trocar o chão com a sala pronta não repete a entrada: apaga e acende de novo.
document.querySelectorAll('[data-c]').forEach(b => b.onclick = async () => {
  chao = b.dataset.c; marca(); palco.scrollIntoView({ block: 'start' });
  if (!pronto || !cena) return toca();
  const minha = ++vez; pular = false; await cena.poeChao(chao); if (minha !== vez) return;
  Object.assign(estado, { e: 1, sobe: 0, fora: 0, lamp: 0, piso: 0, projeta: 0, vivo: true }); await espera(200); if (minha === vez) await acende();
});
$('#denovo').onclick = () => { palco.scrollIntoView({ block: 'start' }); toca(); };
const nds = e => { const r = palco.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; };
palco.onclick = e => { if (!pronto) pular = true; else cena?.toca?.(...nds(e), true); };
palco.onpointermove = e => { if (pronto) cena?.toca?.(...nds(e), false); };
let L = 0; new ResizeObserver(() => { const w = palco.clientWidth, h = palco.clientHeight; cena?.tamanho(w, h); if (w !== L) { L = w; toca(); } else pinta(); }).observe(palco);
criaCena($('canvas')).then(async c => { cena = c; c.tamanho(palco.clientWidth, palco.clientHeight); await c.poeChao(chao); c.aquece(); pinta(); window.pronta = true; }).catch(e => {
  // Sem WebGL: a sala parada, em foto, no lugar do 3D.
  console.warn(e); cena = { poe() {}, pinta() {}, tamanho() {}, async poeChao() {} }; palco.classList.add('sem3d'); window.pronta = true;
});

// Para teste: congela a cena num ponto da entrada. pose('final', 'agua')
const POSES = { cima: { e: 0, sobe: 0, fora: 1 }, alto: { e: 0, sobe: 1, fora: .9 }, meio: { e: .55, sobe: 1, fora: .35 }, escuro: { e: 1 }, acendendo: { e: 1, lamp: 1, piso: .5, projeta: .25 }, final: { e: 1, lamp: 1, piso: 1, projeta: 1 } };
window._load = { estado, pinta, para() { vez++; }, async pose(p, c = chao, giro = .5, t = 3) {
  vez++; chao = c; marca(); await cena.poeChao(c); chapa.innerHTML = ''; conta.style.opacity = 0; pronto = p === 'final'; site.classList.toggle('on', POSES[p].e === 1); poeNome('branco'); levaNome(POSES[p].e);
  Object.assign(estado, { sobe: 0, fora: 0, lamp: 0, piso: 0, projeta: 0, giro, t, dt: 1 / 60, vivo: false }, POSES[p]); pinta();
}, quadros(n = 60) { for (let i = 0; i < n; i++) { estado.t += 1 / 60; estado.giro += .001; cena.poe({ ...estado, raioPx: raioPx() }); } pinta(); } };
