// "Dentro da cúpula": a maquete é o projetor, a cúpula é a tela.
//
// Como a conta funciona: cada parada é descrita em PIXELS da tela (onde fica o planeta, a faixa, a borda
// de baixo do anel). A inclinação da câmera sai de "quero o anel nesta altura", e cada vértice projetado
// é um raio da câmera até a esfera. Assim o enquadramento vale para qualquer largura, sem número mágico.
import * as THREE from 'three';
import { criaMaquete, luzDeVitrine } from '../maquete.js';
import { criaPista } from '../pista.js';

/* ---------- constantes da sala ---------- */
const RAD = Math.PI / 180;
const TAN = Math.tan(31 * RAD);          // metade do campo de visão vertical (62°)
const DOMO = 9, DIST = 4;                // raio da cúpula; distância do olho ao projetor
const OLHO = 2.65 * RAD;                 // o centro da maquete fica pouco abaixo do olho
const RAIO = 2.82;                       // borda de fora do 7º anel, em raios do globo
const TOMBO = .24;                       // anéis tombados para quem está sentado conseguir ver e pegar
const FOTOS = 40, PASSO = Math.PI * 2 / FOTOS;
const GOMO = Math.PI / 3;
const ASPECTO = 16 / 9;
const LINHAS = 8;                        // 7 jogos + o lugar do próximo
const PISTA = 1380 / 1190;               // proporção do desenho dos traçados
const VAO = 4;

/* ---------- contas puras ---------- */
const mod = (n, m) => ((n % m) + m) % m;
const limita = (n, a, b) => Math.min(b, Math.max(a, n));
const mix = (a, b, t) => a + (b - a) * t;
const inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// Mistura dois objetos de mesmo formato (números e listas de números).
function mistura(a, b, t) {
  const o = {};
  for (const k in b) o[k] = Array.isArray(b[k]) ? b[k].map((v, i) => mix(a[k][i], v, t)) : mix(a[k], b[k], t);
  return o;
}

// Mola criticamente amortecida, solução exata: assenta sem quicar com qualquer dt.
const mola = (x, w) => ({ x, v: 0, alvo: x, w });
function passo(m, dt) {
  const d = m.x - m.alvo, c = m.v + m.w * d, e = Math.exp(-m.w * dt);
  m.x = m.alvo + (d + c * dt) * e;
  m.v = (m.v - m.w * c * dt) * e;
  if (Math.abs(m.x - m.alvo) < 5e-4 && Math.abs(m.v) < 5e-3) { m.x = m.alvo; m.v = 0; return false; }
  return true;
}

// Distância na faixa (s, em px a partir do meio) ↔ x na tela. A foto alarga para os lados no mesmo
// tanto em que a faixa abre na altura, para continuar 16:9.
const largo = v => v.abre / 3 * (1 + v.abre / 3) ** 2;
const deS = (s, W, v) => W / 2 + s * (1 + largo(v) * (2 * s / W) ** 2);
function paraS(x, W, v) {
  const alvo = x - W / 2, c = largo(v) * 4 / (W * W);
  let s = alvo;
  for (let i = 0; i < 8; i++) s -= (s + c * s * s * s - alvo) / (1 + 3 * c * s * s);
  return s;
}
// A faixa abraça a sala: sobe e cresce para os lados. Na corrida ela vira uma bacia em volta do traçado.
function curvaY(y, x, W, v) {
  const q = (2 * x / W - 1) ** 2;
  return y + ((y - (v.y0 + v.y1) / 2) * v.abre - v.sobe) * q;
}
// Escolhe a bacia pelas alturas que a faixa deve ter na borda da tela.
function bacia(v, alto, baixo) {
  v.abre = (baixo - alto) / (v.y1 - v.y0) - 1;
  v.sobe = (v.y0 + v.y1 - alto - baixo) / 2;
}
function retaY(y, x, W, v) {
  const q = (2 * x / W - 1) ** 2;
  return (y + v.sobe * q + (v.y0 + v.y1) / 2 * v.abre * q) / (1 + v.abre * q);
}

/* ---------- textos ---------- */
const TXT = {
  pt: {
    partes: { corrida: 'Corrida', orbitarium: 'Orbitarium', pedidos: 'Pedidos', arquivo: 'Arquivo' },
    zonas: ['Orla', 'Falésia', 'Vila', 'Bosque'],
    inicio: 'Os mesmos pedidos, 13 projetos.', convite: 'Gire o globo ou os anéis.',
    corrida: 'Sete jogos no mesmo trecho da volta.', orbitarium: 'Seis autores. Gire o globo para trocar.',
    pedidos: 'O texto que os modelos recebem.', arquivo: 'Os projetos de hoje, os antigos e o lugar dos próximos.',
    planeta: 'A Terra dele, no Orbitarium', abreTerra: 'Ver a Terra dele', e: 'e', meio: 'Metade esquerda e metade direita, a mesma Terra.',
    duas: 'No mesmo trecho da volta.', inventou: 'Cada um inventou uma pista.', subida: 'm de subida', jogar: 'Jogar', abrir: 'Abrir', codigo: 'Código', pedido: 'O que foi pedido', comparar: 'Comparar com…', parar: 'Parar de comparar',
    proxJogo: 'Próximo jogo', proxModelo: 'Próximo modelo', antigos: 'Antigos', antigo: 'execução antiga',
    girarAneis: 'Girar os anéis: posição na volta', girarGlobo: 'Girar o globo: autor projetado', cima: 'Jogos de cima', baixo: 'Jogos de baixo',
    inteiro: 'Ler o pedido inteiro', original: 'No original:', mapa: 'Partes do site', trecho: 'Trecho da volta', autores: 'Autores do globo', idioma: 'Idioma',
    pd: [
      'Um jogo de corrida 3D contra 5 adversários de IA, num único circuito de litoral, no fim da tarde ou à noite, que pareça e se jogue como um jogo comercial de PC ou console.',
      'Crie um observatório 3D do Sistema Solar imersivo, bem-acabado e interativo, que rode direto no navegador.'],
    quem: ['Opus 5.5 recebeu o V3.4. GPT-6.2 Sol e Gemini 4 Neon receberam o V3.5.', 'Os seis Orbitariums de hoje são da geração V2.'],
  },
  en: {
    partes: { corrida: 'Racing', orbitarium: 'Orbitarium', pedidos: 'Prompts', arquivo: 'Archive' },
    zonas: ['Shore', 'Cliff', 'Village', 'Forest'],
    inicio: 'The same prompts, 13 projects.', convite: 'Spin the globe or the rings.',
    corrida: 'Seven games at the same point of the lap.', orbitarium: 'Six authors. Spin the globe to switch.',
    pedidos: 'The text the models receive.', arquivo: 'Current projects, older ones and room for the next.',
    planeta: 'Its Earth, in the Orbitarium', abreTerra: 'See its Earth', e: 'and', meio: 'Left half and right half, the same Earth.',
    duas: 'At the same point of the lap.', inventou: 'Each one invented its own track.', subida: 'm of climb', jogar: 'Play', abrir: 'Open', codigo: 'Code', pedido: 'What was asked', comparar: 'Compare with…', parar: 'Stop comparing',
    proxJogo: 'Next game', proxModelo: 'Next model', antigos: 'Older', antigo: 'older run',
    girarAneis: 'Spin the rings: position on the lap', girarGlobo: 'Spin the globe: projected author', cima: 'Games above', baixo: 'Games below',
    inteiro: 'Read the full prompt', original: '', mapa: 'Site sections', trecho: 'Lap section', autores: 'Globe authors', idioma: 'Language',
    pd: [], quem: ['Opus 5.5 received V3.4. GPT-6.2 Sol and Gemini 4 Neon received V3.5.', 'The six current Orbitariums belong to the V2 generation.'],
  },
};
// Trechos exatos de racing-v4.md §0 e frontier-v2.md §01.
const ORIGINAL = [
  'a 3D racing game against 5 AI opponents, on a single coastal circuit playable at Golden Hour or Night, that looks and plays like a commercial PC/console game in real gameplay screenshots and video.',
  'Create an immersive, polished, interactive 3D Solar System observatory that runs directly inside the browser.',
];
const REPO = 'https://github.com/bielxdh3/frontiers-models/tree/main/benchmarks/';
const PROMPTS = ['racing/prompts/racing-v4/racing-v4.md', 'solar-system/prompts/frontier-v2.md'];
const casa = s => `https://${s}.biel.dev.br/`;
// [endereço, pasta do código]
const VAI = {
  racing: {
    opus: ['racing-opus-5.5', 'opus-5.5-v3.4'], fable: ['racing-fable-5.2-v4', 'fable-5.2-v4'], sol: ['racing-gpt-6.2-sol', 'gpt-6.2-sol-v3.5'],
    neon: ['racing-gemini-4-neon', 'gemini-4-neon-v3.5'], kimi: ['racing-kimi-k3.1-pro', 'kimi-k3.1-pro-v4'],
    astrap: ['racing-gpt-6.3-astra-persistent', 'gpt-6.3-astra-persistent-v4'], astram: ['racing-gpt-6.3-astra-max', 'gpt-6.3-astra-max-v4'],
  },
  orbit: {
    sol61: ['orbitarium-gpt-6.1-sol', 'gpt-6.1-sol'], grok: ['orbitarium-grok-4.7', 'grok-4.7'], argon: ['orbitarium-gemini-4-argon', 'gemini-4-argon'],
    fable: ['orbitarium-fable-5.2', 'fable-5.2'], astram: ['orbitarium-gpt-6.3-astra-max', 'gpt-6.3-astra-max'], astrap: ['orbitarium-gpt-6.3-astra-persistent', 'gpt-6.3-astra-persistent'],
  },
};
// Execuções antigas do arquivo: [nome, versão, metade, endereço ou null, pasta]
const ANTIGOS = [
  ['Fable 5.2', 'V3.4.1', 0, casa('racing-fable-5.2'), 'fable-5.2-v3.4.1'],
  ['GPT-6.2 Astra', 'V3.4.1', 0, casa('racing-gpt-6.2-astra'), 'gpt-astra-6.2-v3.4.1'],
  ['GPT-6 Astra', 'V3.4', 0, casa('racing-gpt-6-astra'), 'gpt-6-astra-v3.4'],
  ['GPT-6.1 Sol', 'V3.4', 0, casa('racing-gpt-6.1-sol'), 'gpt-6.1-sol-v3.4'],
  ['Gemini 4 Argon', 'V3.4', 0, casa('racing-gemini-4-argon'), 'gemini-4-argon-v3.4'],
  ['Gemini 4 Hydrogen', 'V3.4', 0, casa('racing-gemini-4-hydrogen'), 'gemini-4-hydrogen-v3.4'],
  ['Sonnet 5.5', 'V3.4', 0, casa('racing-sonnet-5.5'), 'sonnet-5.5-v3.4'],
  ['Gemini 3.8 Flash', 'V3.4', 0, null, 'gemini-3.8-v3.4'],
  ['GPT-6.1 Sol', 'V2.6', 0, null, 'gpt-6.1-sol'],
  ['Gemini 3.8 Flash', 'V2.6', 0, null, 'gemini-3.8-flash'],
  ['GPT-6 Astra', 'V2.6', 0, null, 'gpt-6-astra'],
  ['GPT-5.6 Sol', 'V2', 1, casa('orbitarium-gpt-5.6-sol-v2'), 'gpt-5.6-sun-max/rebuild'],
  ['GPT-5.6 Sol', 'V1', 1, null, 'gpt-5.6-sun-max/original'],
  ['Grok 4.6', 'V2', 1, 'https://grok-4-6-solar-system.vercel.app', 'grok-4.6/frontier-v2'],
  ['GPT-6 Astra', 'V2', 1, casa('orbitarium-gpt-6-astra'), 'gpt-6-astra-max/frontier-v2'],
  ['Fable 5.1', 'V2', 1, 'https://fable-solar-system.vercel.app', 'fable/frontier-v2'],
];

/* ---------- desenho das projeções (tudo por conta, nítido em qualquer tamanho) ---------- */
const TONS = ['#e6e7e7', '#c9cccd', '#dadcdc', '#b7bbbd'];
const TONS_DISCO = ['#d9dbdc', '#b4b8bb', '#cdd0d1', '#a9adb0', '#e2e3e3', '#bfc3c5'];
const cor = h => new THREE.Color(h);

const GLSL = /* glsl */`
  uniform vec3 uTons[4]; uniform vec3 uTraco;
  // X de canto a canto com espessura em pixel
  float xis(vec2 p, vec2 fw){
    float g = max(length(fw), 1e-5);
    float d = min(abs(p.x - p.y), abs(p.x + p.y - 1.)) / g;
    return 1. - smoothstep(.5, 1.5, d);
  }
  float borda(vec2 p, vec2 fw, float px){
    vec2 d = min(p, 1. - p) / max(fw, vec2(1e-5));
    return 1. - smoothstep(px - .5, px + .5, min(d.x, d.y));
  }`;

const matProjecao = (uniforms, vertexShader, fragmentShader) => new THREE.ShaderMaterial({
  uniforms: { uTons: { value: TONS.map(cor) }, uTraco: { value: cor('#8f9498') }, ...uniforms },
  vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});

// Malha solta: as posições são refeitas por raio a cada quadro.
function malha(nVert, indices, atributos, material, ordem) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nVert * 3), 3).setUsage(THREE.DynamicDrawUsage));
  for (const [nome, lista, n] of atributos) g.setAttribute(nome, new THREE.BufferAttribute(lista, n));
  g.setIndex(indices);
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false; m.renderOrder = ordem;
  return m;
}
// Índices de uma grade de (c+1)×(l+1) vértices começando em `base`.
function grade(c, l, base = 0, saida = []) {
  for (let j = 0; j < l; j++) for (let i = 0; i < c; i++) {
    const a = base + j * (c + 1) + i, b = a + c + 1;
    saida.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return saida;
}

function semPlaca() {
  if (window.FORCA3D) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const nome = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|software|basic render/i.test(nome);
  } catch { return true; }
}

/* ================================================================== */

export default function cupula(root) {
  const FM = window.FM, jogos = FM.racing, autores = FM.orbit;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  // eleito: o jogo cujo traçado está projetado na corrida.
  // parada: inicio | corrida | orbitarium | planeta | pedidos | arquivo. linha >= 0 abre a tela larga.
  const S = { parada: 'inicio', linha: -1, com: -1, comAutor: -1, pedido: 0, antigo: -1, jan: 0, eleito: 1, lingua: 'pt' };
  const modo = () => S.parada === 'corrida' && S.linha >= 0 ? 'tela' : S.parada;
  const PAI = { tela: 'corrida', planeta: 'orbitarium' };

  /* ---------- HTML ---------- */
  root.innerHTML = `
    <canvas class="cena" aria-hidden="true"></canvas>
    <img class="reserva" alt="" hidden>
    <canvas class="plano" aria-hidden="true" hidden></canvas>
    <div class="cabeca">
      <button type="button" class="volta"><span aria-hidden="true">←</span> <span class="para"></span></button>
      <h2 class="titulo" tabindex="-1"></h2>
      <p class="linha" aria-live="polite"></p>
      <p class="convite"></p>
    </div>
    <div class="lingua" role="group"><button type="button" lang="pt" data-l="pt">PT</button><button type="button" lang="en" data-l="en">EN</button></div>
    <div class="mao mao-globo" role="slider" tabindex="0" aria-valuemin="1" aria-valuemax="6"></div>
    <div class="mao mao-aneis" role="slider" tabindex="0" aria-valuemin="1" aria-valuemax="${FOTOS}"></div>
    <button type="button" class="autor"><b></b><span></span></button>
    <div class="nomes">${jogos.map((j, i) => `<button type="button" data-i="${i}">${j.name}</button>`).join('')}<span class="vaga"></span></div>
    <div class="paginas"><button type="button" data-d="-1"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 13l6-6 6 6"/></svg></button><button type="button" data-d="1"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7l6 6 6-6"/></svg></button></div>
    <div class="autores" role="group">${autores.map((a, i) => `<button type="button" data-i="${i}"><i style="--tom:${TONS_DISCO[i]}"></i>${a.name}</button>`).join('')}<span class="vaga"></span></div>
    <div class="tracado"></div>
    <div class="dados"><b></b><span class="medida"></span><span class="frase"></span></div>
    <div class="pedido">
      <div class="fichas" role="group"><button type="button" data-p="0"></button><button type="button" data-p="1"></button></div>
      <blockquote><p class="grande"></p></blockquote>
      <p class="original"><span></span> <q lang="en"></q></p>
      <p class="quem"></p>
      <a class="botao" target="_blank" rel="noopener"></a>
    </div>
    <div class="arq" tabindex="-1"></div>
    <div class="rodape">
      <div class="zonas" role="group">${[0, 1, 2, 3].map(z => `<button type="button" data-z="${z}"></button>`).join('')}</div>
      <div class="acoes">
        <a class="botao forte" target="_blank" rel="noopener"></a><a class="botao codigo" target="_blank" rel="noopener"></a>
        <button type="button" class="botao pediu"></button>
        <span class="escolhe"><select></select></span>
      </div>
    </div>
    <nav class="console">${Object.keys(TXT.pt.partes).map(p => `<button type="button" data-p="${p}"></button>`).join('')}</nav>
    <div class="dica" aria-hidden="true" hidden></div>`;
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const tela = $('.cena'), topo = $('.cabeca'), titulo = $('.titulo'), linhaTxt = $('.linha'), dica = $('.dica');
  const consola = $('.console'), rodape = $('.rodape'), rotAutor = $('.autor'), nomes = $$('.nomes > *'), arq = $('.arq');
  const maoGlobo = $('.mao-globo'), maoAneis = $('.mao-aneis'), seletor = $('.escolhe select');
  const listaAutores = $('.autores'), paginas = $('.paginas'), caixaPedido = $('.pedido');

  const pista = criaPista({ escolhido: jogos[S.eleito].k, aoEscolher: k => {
    const i = jogos.findIndex(j => j.k === k);
    if (modo() === 'tela') ir('corrida:' + i); else { elege(i); acorda(); }
  } });
  const caixaPista = $('.tracado'), dados = $('.dados');
  caixaPista.append(pista.el);
  // O traçado, os dados e a fileira maior são sempre do mesmo jogo.
  function elege(i) {
    clearTimeout(quaseEleito);
    if (i === S.eleito) return;
    S.eleito = i; pista.escolhe(jogos[i].k);
    if (M?.estreito && (i < S.jan || i > S.jan + 2)) { S.jan = limita(i - 1, 0, 4); viaja(500); }
    escreve(); pede();
  }
  let quaseEleito = 0;

  const autor = () => mod(Math.round(globo.x), autores.length);
  const zona = () => Math.floor(mod(Math.round(volta.x), FOTOS) / 10);

  /* ---------- eixos que a mão gira ---------- */
  const volta = mola(15, 5.5);                                      // foto de frente (0..40, sem limite)
  const globo = mola(0, 7);                                         // autor de frente
  const arrasto = Float64Array.from({ length: 7 }, () => 15);       // cada anel segue a volta com um atraso próprio
  let pego = 3;                                                     // anel que puxa os outros
  const ergueAnel = jogos.map(() => mola(0, 16)), ergueGomo = autores.map(() => mola(0, 12));
  const cresce = Array.from({ length: LINHAS }, () => mola(0, 14)), infla = mola(0, 14);
  const palco = jogos.map(() => mola(0, 9));                        // fileira aberta: só a foto da frente fica acesa
  const tomba = mola(0, 9), acesas = mola(0, 9), espiaX = mola(0, 5), espiaY = mola(0, 5);
  const molas = [volta, globo, ...ergueAnel, ...ergueGomo, ...cresce, ...palco, infla, tomba, acesas, espiaX, espiaY];

  /* ---------- medidas e paradas ---------- */
  let M = null, vista = null, viagem = null;

  function medir() {
    const W = root.clientWidth, H = root.clientHeight;
    if (!W || !H) return false;
    const estreito = W < 860;
    root.classList.toggle('estreito', estreito);
    const f = H / 2 / TAN;
    // Largura da maquete na tela → escala da peça no mundo.
    const mw = estreito ? Math.min(.88 * W, .56 * H) : Math.min(.34 * W, .66 * H);
    const k = mw * DIST / (2 * RAIO * f);
    const ym = -Math.tan(OLHO) * DIST;
    // Pontos da borda de fora do anel, no mundo: servem para enquadrar.
    const giro = new THREE.Euler(TOMBO, 0, -.24), aro = [];
    for (let i = 0; i < 48; i++) {
      const t = i / 48 * Math.PI * 2;
      aro.push(new THREE.Vector3(Math.cos(t) * RAIO, 0, Math.sin(t) * RAIO).applyEuler(giro).multiplyScalar(k).add(new THREE.Vector3(0, ym, -DIST)));
    }
    M = { W, H, estreito, f, mw, k, ym, aro, chao: ym - 2.18 * k };
    return true;
  }

  // Inclinação que põe a borda de baixo do anel em `y` px. A altura na tela só depende de y/z do ponto,
  // então o ponto mais baixo é o de menor tangente, seja qual for a inclinação.
  function inclinacao(px, py, pz, y) {
    let t = Infinity;
    for (const p of M.aro) t = Math.min(t, (p.y - py) / (pz - p.z));
    return Math.atan(t) - Math.atan((M.H / 2 - y) / M.f);
  }

  // Altura em px de cada linha da faixa, conforme a janela e o que está aberto.
  function alturas(total, { abertas = [], resto = 26, vaga = 0 } = {}) {
    const h = Array(LINHAS).fill(0);
    let vis = M.estreito ? [0, 1, 2].map(i => i + S.jan) : [0, 1, 2, 3, 4, 5, 6].concat(vaga ? 7 : []);
    if (abertas.length) {
      if (M.estreito) {
        const meio = limita(abertas[0], 1, 5);
        vis = [...new Set([...abertas, meio - 1, meio, meio + 1])];
      } else vis = vis.filter(i => i < 7);
      const fechadas = vis.filter(i => !abertas.includes(i));
      for (const i of fechadas) h[i] = resto;
      for (const i of abertas) h[i] = (total - fechadas.length * resto) / abertas.length;
      return h;
    }
    const cheias = vis.filter(i => M.estreito || i < 7);
    for (const i of cheias) h[i] = (total - (M.estreito ? 0 : vaga)) / cheias.length;
    if (!M.estreito && vaga) h[7] = vaga;
    return h;
  }

  function enquadra() {
    const { W, H, estreito: E, mw } = M, m = modo();
    const T = topo.offsetTop + topo.offsetHeight;
    const base = H - consola.offsetHeight - (E ? rodape.offsetHeight : 0);
    const v = {
      cx: 0, cy: 0, cz: 0, pitch: 0, plx: W / 2, ply: 0, pld: 0, pla: 1,
      y0: 0, y1: 0, sobe: .015 * H, abre: .06, alt: Array(LINHAS).fill(0), luz: 0, arq: 0,
      fx: W / 2, fy: 0, fw: 0, fh: 0, fr: 1, fa: 1,
      frx: W / 2, ganho: .22,                        // onde fica a foto da frente; quanto cresce a fileira apontada
      px: W / 2, py: 0, pw: .2 * W, pa: 0,           // traçado das pistas: centro, largura, presença
    };
    let anel = base;                                 // onde fica a borda de baixo do anel, em px
    const redondo = () => { v.fx = v.plx; v.fy = v.ply; v.fw = v.fh = v.pld; v.fr = 1; };
    const quadrado = (x, y, w, h) => { v.fx = x; v.fy = y; v.fw = w; v.fh = h; v.fr = 0; };
    // Na corrida o planeta não some: fica pequeno no alto, como uma lua, e leva de volta ao espaço.
    const lua = () => {
      if (E) { v.pld = .23 * W; v.plx = .57 * W; v.ply = .02 * W; }
      else if (m === 'tela') { v.pld = .085 * W; v.plx = .82 * W; v.ply = .024 * W; }
      else { v.pld = .105 * W; v.plx = .315 * W; v.ply = Math.max(.19 * H, T + v.pld / 2 + 2); }
    };
    const fina = (y1, h) => { v.y1 = y1; v.y0 = y1 - h; v.alt = alturas(h); if (!E) { v.abre = .5; v.sobe = .035 * H; } };

    if (m === 'inicio') {
      anel = base - (E ? 16 : 6);
      v.y1 = E ? anel - .51 * mw + 18 : base - .06 * H;
      v.y0 = v.y1 - (E ? limita(.18 * H, 132, 190) : Math.max(147, .22 * H));
      v.alt = alturas(v.y1 - v.y0);
      if (!E) { v.abre = .42; v.sobe = .055 * H; }
      const pe = v.y0 - (E ? 10 : .016 * H);
      v.pld = E ? Math.min(.78 * W, pe / .8) : Math.min(.42 * W, .8 * H);
      v.plx = E ? W - .28 * W : W / 2;
      v.ply = pe - v.pld / 2;
      redondo();
    } else if (m === 'corrida') {
      v.cz = -.3; anel = base + (E ? .1 : .12) * H;
      const ph = E ? limita((W > 600 ? .44 : .38) * (base - T), 176, .54 * W / PISTA) : .4 * H;
      v.pa = 1; v.pw = ph * PISTA;
      v.px = E ? 14 + v.pw / 2 : W / 2; v.py = (E ? T + 6 : 12) + ph / 2;
      v.y0 = v.py + ph / 2 + 8; v.y1 = base - (E ? .1 : .095) * H;
      v.ganho = E ? .6 : 1;
      v.alt = alturas(v.y1 - v.y0, { vaga: 30 });
      if (E) bacia(v, v.y0 - .055 * H, v.y1 + .01 * H); else bacia(v, T + 14, v.y1 + 14);
      lua();
      Object.assign(dados.style, E ? { left: 28 + v.pw + 'px', top: T + 16 + 'px', right: '14px' } : { left: v.px + v.pw / 2 + 26 + 'px', top: .13 * H + 'px', right: '' });
      v.fx = v.px; v.fy = v.py; v.fw = v.pw * .86; v.fh = ph * .8;
    } else if (m === 'tela') {
      const abertas = [S.linha, ...(S.com >= 0 ? [S.com] : [])], resto = E ? 34 : 24;
      const fechadas = (E ? 2 + abertas.length - 1 : 7) - (E ? 0 : abertas.length);
      v.cz = -.55; anel = base + (E ? .19 : .14) * H; v.pa = 1;
      let h;
      if (E) {
        // Celular: traçado em cima, foto no meio, a maquete só espia atrás das ações.
        const ph = Math.max(172, .36 * (base - T));
        v.pw = ph * PISTA; v.px = W / 2; v.py = T + 6 + ph / 2;
        v.y0 = v.py + ph / 2 + 10;
        h = Math.min(.94 * W / ASPECTO, (base - 22 - v.y0 - fechadas * resto) / abertas.length);
      } else {
        // Largo: a foto da frente vai para a direita e o traçado é projetado sobre a vizinha apagada.
        v.y0 = T + 26;
        h = Math.min(.62 * W / ASPECTO, 470, (base - 118 - v.y0 - fechadas * resto) / abertas.length);
        const w = h * ASPECTO;
        v.pw = Math.min(h * PISTA * (abertas.length > 1 ? 1.1 : .97), .3 * W);
        const sobra = W - v.pw - w;
        v.frx = W - limita(sobra * .3, 16, .13 * W) - w / 2;
        const foto = v.frx - w / 2;
        v.px = limita(216 + v.pw / 2, foto / 2, foto - 14 - v.pw / 2);     // à direita da etiqueta com o nome
      }
      const total = h * abertas.length + fechadas * resto;
      v.y1 = v.y0 + total;
      v.alt = alturas(total, { abertas, resto });
      v.sobe = .01 * H; v.abre = .04;
      lua();
      let y = v.y0; for (let i = 0; i < S.linha; i++) y += v.alt[i];
      h = v.alt[S.linha];
      if (!E) v.py = y + h / 2; else anel = Math.max(anel, y + h + .62 * mw);   // o globo não cobre a foto
      quadrado(v.frx, y + h / 2, h * ASPECTO, h);
    } else if (m === 'orbitarium') {
      v.cz = -.45; anel = base + (E ? .04 : .06) * H;
      fina(base - (E ? .03 : .04) * H, .1 * H);
      if (E) {
        const L = listaAutores.offsetHeight;
        v.pld = Math.min(.74 * W, Math.max(150, base - T - L - .3 * mw - 28));
        v.plx = W / 2; v.ply = T + 10 + v.pld / 2;
        listaAutores.style.top = v.ply + v.pld / 2 + 12 + 'px';
        anel = Math.max(anel, v.ply + v.pld / 2 + 12 + L + .5 * mw);
      } else {
        const pe = v.y0 - 14;
        v.pld = Math.min(.5 * W, pe - 22); v.plx = .57 * W; v.ply = pe - v.pld / 2;
        listaAutores.style.top = T + 18 + 'px';
      }
      redondo();
    } else if (m === 'planeta') {
      v.cz = .3; anel = base + (E ? .1 : .14) * H;
      fina(base - 6, .05 * H);
      if (E) { v.pld = Math.min(1.1 * W, base - T - 20); v.plx = W / 2; v.ply = T + 8 + v.pld / 2; }
      else { v.plx = .62 * W; v.pld = Math.min(1.14 * H, 2 * (v.plx - (W < 1200 ? 300 : 400))); v.ply = .46 * H; }
      redondo();
    } else if (m === 'pedidos') {
      v.cz = .5; anel = base + .15 * H;
      fina(base - 6, .05 * H);
      v.pld = (E ? .42 : .24) * W; v.plx = (E ? .95 : .87) * W; v.ply = E ? .06 * H : .24 * H;
      caixaPedido.style.top = T + (E ? 14 : 22) + 'px';
      quadrado(caixaPedido.offsetLeft + caixaPedido.offsetWidth / 2, caixaPedido.offsetTop + caixaPedido.offsetHeight / 2, caixaPedido.offsetWidth, caixaPedido.offsetHeight);
    } else {
      v.cz = .8; anel = base + .13 * H;
      const pe = base - (E ? Math.max(.05 * H, .19 * mw) : .1 * H);
      arq.style.top = T + 8 + 'px'; arq.style.bottom = H - pe + 'px';
      fina(base, 0); v.alt.fill(0);
      v.luz = 1; v.arq = 1; v.pla = 0; v.fa = 0;
      // O planeta projetado encolhe até o lugar do autor dele no arquivo.
      const r = placas.find(p => p.tipo === 1 && p.i === autor())?.el.getBoundingClientRect(), q = root.getBoundingClientRect();
      if (r) { v.plx = r.left - q.left + r.width / 2; v.ply = r.top - q.top + r.height / 2; v.pld = r.width; }
      quadrado(W / 2, H * .4, W * .6, H * .4);
    }
    v.pitch = inclinacao(v.cx, v.cy, v.cz, anel);
    // Com a peça na mão a câmera espera: só a projeção muda. Ela anda quando a pessoa solta.
    if (mao && vista) { for (const k of ['cx', 'cy', 'cz', 'pitch']) v[k] = vista[k]; camPresa = true; }
    M.T = T; M.base = base;
    return v;
  }

  // Rótulo do autor no início: encosta na curva do planeta, sem cobrir.
  function poeAutor(v) {
    if (modo() !== 'inicio') return;
    const s = rotAutor.style;
    if (M.estreito) { s.left = ''; s.top = 'auto'; s.bottom = M.H - v.y0 + 14 + 'px'; s.maxWidth = .36 * M.W + 'px'; return; }
    const a = 26 * RAD, x = v.plx + v.pld / 2 * Math.cos(a) + 22;
    s.left = x + 'px'; s.top = v.ply + v.pld / 2 * Math.sin(a) - 34 + 'px'; s.bottom = 'auto'; s.maxWidth = M.W - x - 28 + 'px';
  }

  let camPresa = false;
  function viaja(ms) {
    if (!M && !medir()) return;
    curvaArquivo();
    const para = enquadra();
    poeAutor(para);
    if (!vista || !ms || calmo.matches) { vista = para; viagem = null; }
    else viagem = { de: vista, para, t: 0, ms, longe: Math.abs(vista.cz - para.cz) + Math.abs(vista.pitch - para.pitch) * 2 };
    pede();
  }

  /* ---------- textos por estado ---------- */
  const t = () => TXT[S.lingua];
  const km = n => (n / 1000).toLocaleString(S.lingua === 'pt' ? 'pt-BR' : 'en', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' km';
  const nomeAutor = i => autores[i].name;
  let ultimo = '';

  function escreve() {
    const x = t(), m = modo(), a = autor();
    root.dataset.modo = m;
    root.lang = S.lingua === 'pt' ? 'pt-BR' : 'en';
    root.classList.toggle('acesa', m === 'arquivo');
    $('.volta .para').textContent = PAI[m] ? x.partes[PAI[m]] : 'Frontier Models';
    const j = jogos[S.linha];
    const T = {
      inicio: ['Frontier Models', x.inicio], corrida: [x.partes.corrida, x.corrida], orbitarium: [x.partes.orbitarium, x.orbitarium],
      pedidos: [x.partes.pedidos, x.pedidos], arquivo: [x.partes.arquivo, x.arquivo],
      planeta: S.comAutor >= 0 ? [`${nomeAutor(a)} ${x.e} ${nomeAutor(S.comAutor)}`, x.meio] : [nomeAutor(a), x.planeta],
      tela: j && (S.com >= 0 ? [`${j.name} ${x.e} ${jogos[S.com].name}`, x.duas] : [j.name, `${j.track}, ${km(j.len)}, ${j.climb} ${x.subida}. Racing ${j.prompt}`]),
    }[m];
    const velho = ANTIGOS[S.antigo];
    if (m === 'arquivo' && velho) T[1] = `${velho[0]} ${velho[1]}, ${x.partes[velho[2] ? 'orbitarium' : 'corrida']}, ${x.antigo}.`;
    if (titulo.textContent !== T[0]) titulo.textContent = T[0];
    if (linhaTxt.textContent !== T[1]) linhaTxt.textContent = T[1];
    $('.convite').textContent = x.convite;
    const e = jogos[S.eleito];
    dados.children[0].textContent = e.track; dados.children[1].textContent = `${km(e.len)}, ${e.climb} ${x.subida}`; dados.children[2].textContent = x.inventou;
    rotAutor.firstChild.textContent = nomeAutor(a); rotAutor.lastChild.textContent = x.abreTerra;

    $$('.lingua button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === S.lingua));
    $('.lingua').setAttribute('aria-label', x.idioma);
    consola.setAttribute('aria-label', x.mapa);
    $$('.console button').forEach(b => {
      const aqui = b.dataset.p === S.parada || (b.dataset.p === 'orbitarium' && S.parada === 'planeta');
      b.textContent = x.partes[b.dataset.p]; b.toggleAttribute('data-aqui', aqui);
      aqui ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
    });
    nomes[7].textContent = x.proxJogo; $('.autores .vaga').textContent = x.proxModelo;
    nomes.slice(0, 7).forEach((b, i) => b.setAttribute('aria-pressed', m === 'corrida' ? i === S.eleito : i === S.linha || i === S.com));
    listaAutores.setAttribute('aria-label', x.autores);
    $$('.autores button').forEach((b, i) => b.setAttribute('aria-pressed', i === a));
    paginas.children[0].setAttribute('aria-label', x.cima); paginas.children[1].setAttribute('aria-label', x.baixo);
    paginas.children[0].disabled = S.jan === 0; paginas.children[1].disabled = S.jan === 4;
    $('.zonas').setAttribute('aria-label', x.trecho);
    $$('.zonas button').forEach((b, i) => { b.textContent = x.zonas[i]; b.setAttribute('aria-pressed', i === zona()); });
    maoAneis.setAttribute('aria-label', x.girarAneis); maoGlobo.setAttribute('aria-label', x.girarGlobo);

    // Ações do que está aberto
    const p = m === 'tela' ? VAI.racing[j.k] : m === 'planeta' ? VAI.orbit[autores[a].k] : null;
    const [forte, codigo] = root.querySelectorAll('.acoes a');
    root.classList.toggle('escolhido', !!p || (m === 'arquivo' && !!velho));
    const jogo = m === 'tela' || (velho && !velho[2]);
    forte.textContent = jogo ? x.jogar : x.abrir; codigo.textContent = x.codigo; $('.pediu').textContent = x.pedido;
    if (p) {
      forte.href = casa(p[0]); codigo.href = `${REPO}${m === 'tela' ? 'racing' : 'solar-system'}/runs/${p[1]}`;
      const lista = m === 'tela' ? jogos : autores, eu = m === 'tela' ? S.linha : a, com = m === 'tela' ? S.com : S.comAutor;
      seletor.innerHTML = `<option value="-1">${com >= 0 ? x.parar : x.comparar}</option>` + lista.map((o, i) => i === eu ? '' : `<option value="${i}">${o.name}</option>`).join('');
      seletor.value = com; seletor.setAttribute('aria-label', x.comparar);
    } else if (velho) { if (velho[3]) forte.href = velho[3]; codigo.href = `${REPO}${velho[2] ? 'solar-system' : 'racing'}/runs/${velho[4]}`; }
    forte.hidden = !p && !velho?.[3];
    $('.pediu').hidden = $('.escolhe').hidden = !p;

    // Pedido
    $$('.fichas button').forEach((b, i) => { b.textContent = i ? 'Orbitarium V2' : 'Racing V4'; b.setAttribute('aria-pressed', i === S.pedido); });
    const pt = S.lingua === 'pt';
    $('.grande').textContent = pt ? x.pd[S.pedido] : ORIGINAL[S.pedido]; $('.grande').lang = pt ? 'pt-BR' : 'en';
    $('.original').hidden = !pt; $('.original span').textContent = x.original; $('.original q').textContent = ORIGINAL[S.pedido];
    $('.quem').textContent = x.quem[S.pedido];
    const le = $('.pedido .botao'); le.textContent = x.inteiro; le.href = REPO.replace('/tree/', '/blob/') + PROMPTS[S.pedido];

    if (ultimo !== S.lingua) { ultimo = S.lingua; montaArquivo(); }
    arq.querySelectorAll('[data-velho]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.velho === S.antigo));
  }

  /* ---------- arquivo: o HTML diz onde, a cúpula projeta ---------- */
  let placas = [], sobrePlaca = -1;
  function montaArquivo() {
    const x = t();
    const item = (nome, cls, dado) => `<button type="button" class="${cls}" ${dado}><i></i><span>${nome}</span></button>`;
    const vaga = (nome, cls) => `<span class="${cls} livre"><i></i><span>${nome}</span></span>`;
    arq.innerHTML = `
      <section class="fila"><h3>${x.partes.orbitarium}</h3>${autores.map((a, i) => item(a.name, 'disco', `data-orbit="${i}"`)).join('')}${vaga(x.proxModelo, 'disco').repeat(2)}</section>
      <section class="fila"><h3>${x.partes.corrida}</h3>${jogos.map((a, i) => item(a.name, 'foto', `data-jogo="${i}"`)).join('')}${vaga(x.proxJogo, 'foto')}</section>
      <section class="velhos"><h3>${x.antigos}</h3><div>${ANTIGOS.map((a, i) => item(`${a[0]} <small>${a[1]}</small>`, 'velho' + (a[2] ? ' disco' : ''), `data-velho="${i}"`)).join('')}</div></section>`;
    placas = [...arq.querySelectorAll('i')].map((el, n) => {
      const b = el.parentElement, disco = b.classList.contains('disco');
      const i = +(b.dataset.orbit ?? b.dataset.jogo ?? b.dataset.velho ?? -1);
      b.dataset.n = n;
      return { el, i, tipo: (disco ? 1 : 0) + (b.classList.contains('livre') ? 2 : 0), velho: 'velho' in b.dataset };
    });
    if (cena) cena.placas();
  }
  // As filas acompanham a cúpula: as pontas sobem um pouco.
  function curvaArquivo() {
    if (modo() !== 'arquivo') return;
    arq.querySelectorAll('.disco, .foto, .velho, h3').forEach(el => {
      const q = (2 * (arq.offsetLeft + el.offsetLeft + el.offsetWidth / 2) / M.W - 1) ** 2;
      el.style.translate = M.estreito ? '' : `0 ${(-.055 * M.H * q).toFixed(1)}px`;
    });
  }

  /* ---------- a cena ---------- */
  let cena = null, perdido = false;

  function criaCena() {
    const r = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .1, 40);
    sc.background = new THREE.Color('#3b3f43');
    cam.rotation.order = 'YXZ';

    // Cúpula: painéis de 15° como num planetário; a luz da sala é um uniform.
    const domo = new THREE.Mesh(new THREE.SphereGeometry(DOMO, 72, 40, 0, Math.PI * 2, 0, Math.PI * .57), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uLuz: { value: 0 }, uCor: { value: ['#64696d', '#3d4145', '#b6babc', '#9da2a5'].map(cor) } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`
        varying vec3 vD; uniform float uLuz; uniform vec3 uCor[4];
        float risco(float a){ float f = fract(a + .5) - .5; return 1. - smoothstep(.4, 1.3, abs(f) / max(fwidth(a), 1e-5)); }
        void main(){
          vec3 d = normalize(vD);
          float alto = smoothstep(-.05, .85, d.y);
          vec3 c = mix(mix(uCor[0], uCor[1], alto), mix(uCor[2], uCor[3], alto), uLuz);
          float r = max(risco(atan(d.x, -d.z) / .2617994), risco(asin(clamp(d.y, -1., 1.)) / .2617994));
          c *= 1. - .16 * r;
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 400.;
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    domo.renderOrder = -12; domo.frustumCulled = false;
    const chao = new THREE.Mesh(new THREE.CircleGeometry(DOMO, 72), new THREE.MeshStandardMaterial({ color: 0x474b4f, roughness: .95, depthWrite: false }));
    chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; chao.renderOrder = -11;
    sc.add(domo, chao);

    // Projetor
    const mq = criaMaquete();
    mq.inclinado.rotation.x = TOMBO;
    sc.add(mq.raiz);
    const foco = luzDeVitrine(sc), ambiente = sc.children.find(o => o.isHemisphereLight);
    const luz0 = { foco: foco.position.clone(), forca: foco.intensity, amb: ambiente.intensity };

    // Encostos: silhueta na borda de baixo, com o corredor livre na frente do projetor.
    const forma = new THREE.Shape();
    // Encosto com ombros e apoio de cabeça: o recorte é que diz "poltrona".
    forma.moveTo(-.2, -.7); forma.lineTo(-.23, -.2); forma.quadraticCurveTo(-.235, -.1, -.15, -.095);
    forma.lineTo(-.125, -.09); forma.lineTo(-.125, -.03); forma.quadraticCurveTo(-.12, 0, -.08, 0);
    forma.lineTo(.08, 0); forma.quadraticCurveTo(.12, 0, .125, -.03); forma.lineTo(.125, -.09);
    forma.lineTo(.15, -.095); forma.quadraticCurveTo(.235, -.1, .23, -.2); forma.lineTo(.2, -.7);
    const geoCad = new THREE.ExtrudeGeometry(forma, { depth: .07, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 8 });
    const matCad = new THREE.MeshStandardMaterial({ color: 0x34393d, roughness: .9 });
    const cadeiras = Array.from({ length: 16 }, () => new THREE.Mesh(geoCad, matCad));
    sc.add(...cadeiras);

    /* Faixa: 8 linhas numa malha só */
    const C = 80, R = 3, vPorLinha = (C + 1) * (R + 1), idx = [];
    const uvF = new Float32Array(LINHAS * vPorLinha * 2), qual = new Float32Array(LINHAS * vPorLinha);
    for (let i = 0; i < LINHAS; i++) { grade(C, R, i * vPorLinha, idx); qual.fill(i, i * vPorLinha, (i + 1) * vPorLinha); }
    const uFaixa = { uSobre: { value: new THREE.Vector2(-1, 0) }, uGanho: { value: Array(LINHAS).fill(1) }, uFrente: { value: Array(LINHAS).fill(0) }, uPalco: { value: Array(LINHAS).fill(0) }, uAcesas: { value: 0 }, uApagada: { value: cor('#3c4044') } };
    const faixa = malha(LINHAS * vPorLinha, idx, [['aUv', uvF, 2], ['aLinha', qual, 1]], matProjecao(uFaixa,
      'attribute vec2 aUv; attribute float aLinha; varying vec2 vU; varying float vL; void main(){ vU = aUv; vL = aLinha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      GLSL + /* glsl */`
      varying vec2 vU; varying float vL; uniform vec2 uSobre; uniform float uGanho[${LINHAS}], uFrente[${LINHAS}], uPalco[${LINHAS}]; uniform vec3 uApagada; uniform float uAcesas;
      void main(){
        int l = int(vL + .5); vec2 fw = fwidth(vU);
        float cel = floor(vU.x); vec2 p = vec2(fract(vU.x), vU.y);
        if (l == 7) {                                     // lugar do próximo: só o contorno tracejado
          float b = borda(p, fw, 1.5);
          float emPe = step(min(p.x, 1. - p.x) / fw.x, min(p.y, 1. - p.y) / fw.y);
          float traco = step(.5, fract(mix(p.x * 7. + .25, p.y * 4. + .25, emPe)));
          gl_FragColor = vec4(uTons[0], b * traco * .9);
        } else {
          vec3 c = uTons[int(mod(mod(cel, 40.) * 7. + float(l) * 3., 4.) + .5) % 4];
          c = mix(c, uTraco, max(xis(p, fw), borda(p, fw, 1.)) * .8);
          if (uSobre.x == float(l) && uSobre.y == cel) c = mix(c, vec3(1.), .45);
          float vao = smoothstep(.012, .012 + fw.x, min(p.x, 1. - p.x));
          c = mix(c * uGanho[l], uApagada, uPalco[l] * .86 * smoothstep(.35 + uAcesas, .8 + uAcesas, abs(cel - uFrente[l])));
          gl_FragColor = vec4(c, vao);
        }
        #include <colorspace_fragment>
      }`), -8);

    /* Planeta: disco em anéis de vértices */
    const AN = 12, RD = 72, uvP = new Float32Array((AN * (RD + 1) + RD + 1) * 2), idP = grade(RD, AN);
    for (let j = 0; j <= AN; j++) for (let i = 0; i <= RD; i++) {
      const q = 2 * (j * (RD + 1) + i), a = i / RD * Math.PI * 2;
      uvP[q] = Math.cos(a) * j / AN; uvP[q + 1] = Math.sin(a) * j / AN;
    }
    const uPl = { uA: { value: cor(TONS_DISCO[0]) }, uB: { value: cor(TONS_DISCO[0]) }, uC: { value: cor(TONS_DISCO[0]) }, uMeio: { value: 0 }, uDe: { value: new THREE.Vector2(0, -1) }, uR: { value: 0 }, uAlfa: { value: 1 }, uGanho: { value: 1 } };
    const disco = malha(uvP.length / 2, idP, [['aP', uvP, 2]], matProjecao(uPl,
      'attribute vec2 aP; varying vec2 vP; void main(){ vP = aP; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      GLSL + /* glsl */`
      varying vec2 vP; uniform vec3 uA, uB, uC; uniform float uMeio, uR, uAlfa, uGanho; uniform vec2 uDe;
      void main(){
        float r = length(vP), w = max(fwidth(r), 1e-5);
        float dr = length(vP - uDe), wr = max(fwidth(dr), 1e-5);
        vec3 c = mix(uA, uB, 1. - smoothstep(uR - wr, uR + wr, dr));
        if (uMeio > .5) c = mix(c, uC, smoothstep(-w, w, vP.x));
        // X de meridianos: abre no meio como num globo
        vec2 q = vP / sqrt(max(1. - .32 * r * r, .1)) * sqrt(.68);
        float g = max(fwidth(q.x) + fwidth(q.y), 1e-5);
        float x = 1. - smoothstep(.4, 1.4, min(abs(q.x - q.y), abs(q.x + q.y)) / g);
        x = max(x, 1. - smoothstep(1., 2., (1. - r) / w));
        x = max(x, uMeio * (1. - smoothstep(1., 2., abs(vP.x) / w)));
        x = max(x, step(.01, uR) * (1. - smoothstep(1.5, 3., abs(dr - uR) / wr)));
        c = mix(c * (1. - .2 * r * r * r), uTraco, x * .8);
        gl_FragColor = vec4(c * uGanho, (1. - smoothstep(1. - w, 1., r)) * uAlfa);
        #include <colorspace_fragment>
      }`), -7);

    /* Facho: do globo até o contorno do que está projetado */
    const NF = 64, idFx = [], corF = new Float32Array((NF + 1) * 4);
    corF.set([1, 1, 1, .085]);
    for (let i = 0; i < NF; i++) { idFx.push(0, 1 + i, 1 + (i + 1) % NF); corF.set([1, 1, 1, .035], (i + 1) * 4); }
    const facho = malha(NF + 1, idFx, [['color', corF, 4]], new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), -5);
    sc.add(faixa, disco, facho);

    /* Placas do arquivo */
    const G = 4, vPorPlaca = (G + 1) ** 2;
    const uArq = { uAlfa: { value: 0 }, uCorte: { value: new THREE.Vector2() }, uSobre: { value: -1 } };
    const matArq = matProjecao(uArq,
      'attribute vec2 aUv; attribute vec3 aQue; varying vec2 vU; varying vec3 vQ; void main(){ vU = aUv; vQ = aQue; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      GLSL + /* glsl */`
      varying vec2 vU; varying vec3 vQ; uniform float uAlfa, uSobre; uniform vec2 uCorte;
      void main(){
        vec2 fw = fwidth(vU); vec2 q = vU * 2. - 1.; float r = length(q), w = max(fwidth(r), 1e-5);
        if (gl_FragCoord.y < uCorte.x || gl_FragCoord.y > uCorte.y) discard;
        float tipo = floor(vQ.x + .5); bool redondo = mod(tipo, 2.) > .5, livre = vQ.x > 1.5;
        float dentro = redondo ? 1. - smoothstep(1. - w, 1., r) : 1.;
        float b = redondo ? 1. - smoothstep(1.5, 2.5, (1. - r) / w) : borda(vU, fw, 2.);
        vec3 c = uTons[int(vQ.y + .5)]; float a = dentro;
        if (livre) {
          vec2 e = min(vU, 1. - vU) / fw;
          float ao = redondo ? atan(q.y, q.x) * 2.8648 : (e.x < e.y ? vU.y * 5. + .25 : vU.x * 8. + .25);
          c = uTraco * .25; a *= b * step(.5, fract(ao));
        } else c = mix(c, uTraco * .7, max(xis(vU, fw), b) * .8);
        if (abs(vQ.z - uSobre) < .5) c = mix(c, vec3(1.), .5);
        gl_FragColor = vec4(c, a * uAlfa);
        #include <colorspace_fragment>
      }`);
    let quadros = null;
    function refazPlacas() {
      if (quadros) { sc.remove(quadros); quadros.geometry.dispose(); }
      const n = placas.length, uv = new Float32Array(n * vPorPlaca * 2), que = new Float32Array(n * vPorPlaca * 3), id = [];
      placas.forEach((p, k) => {
        grade(G, G, k * vPorPlaca, id);
        for (let v = 0; v < vPorPlaca; v++) {
          uv.set([v % (G + 1) / G, Math.floor(v / (G + 1)) / G], (k * vPorPlaca + v) * 2);
          que.set([p.tipo, (k * 7) % 4, k], (k * vPorPlaca + v) * 3);
        }
      });
      quadros = malha(n * vPorPlaca, id, [['aUv', uv, 2], ['aQue', que, 3]], matArq, -6);
      quadros.visible = false;
      sc.add(quadros);
    }

    /* raio da câmera (sem a espiada do mouse) até a esfera */
    const P = { x: 0, y: 0, z: 0, c: 1, s: 0 };
    function noDomo(x, y, raio, vet, i) {
      const dx = (x - M.W / 2) / M.f, dy = (M.H / 2 - y) / M.f, n = 1 / Math.hypot(dx, dy, 1);
      const vx = dx * n, vy = (dy * P.c + P.s) * n, vz = (dy * P.s - P.c) * n;
      const b = P.x * vx + P.y * vy + P.z * vz, c = P.x * P.x + P.y * P.y + P.z * P.z - raio * raio;
      const d = Math.sqrt(b * b - c) - b;
      vet[i] = P.x + vx * d; vet[i + 1] = P.y + vy * d; vet[i + 2] = P.z + vz * d;
    }

    const loc = { o: new THREE.Vector3(), d: new THREE.Vector3() }, raio = new THREE.Raycaster(), ndc = new THREE.Vector2(), aux = new THREE.Vector3();

    return {
      r, cam, mq, placas: refazPlacas,
      tamanho() {
        r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
        r.setSize(M.W, M.H, false);
        cam.aspect = M.W / M.H; cam.updateProjectionMatrix();
        mq.raiz.position.set(0, M.ym, -DIST); mq.raiz.scale.setScalar(M.k);
        // A luz acompanha a escala da peça: mesma aparência em qualquer tela.
        foco.position.copy(luz0.foco).multiplyScalar(M.k).add(mq.raiz.position);
        foco.target.position.copy(mq.raiz.position);
        foco.intensity = luz0.forca * M.k * M.k;
        foco.shadow.camera.near = 2 * M.k; foco.shadow.camera.far = 14 * M.k; foco.shadow.normalBias = .02 * M.k;
        foco.shadow.camera.updateProjectionMatrix();
        chao.position.y = M.chao;
      },
      // Os encostos são postos com a câmera do início; nas outras paradas eles saem de quadro sozinhos.
      sala(pitch, base) {
        const z = 2.3, y = base - (M.estreito ? 26 : .068 * M.H);
        const alto = z * Math.tan(pitch + Math.atan((M.H / 2 - y) / M.f));
        const livre = M.estreito ? 0 : M.mw / 2 / M.f * z + .22;
        cadeiras.forEach((c, i) => {
          const x = (i - 7.5) * .53;
          c.visible = Math.abs(x) > livre;
          c.position.set(x, alto, -z); c.rotation.y = -x * .05;
        });
      },
      desenha(v, linhas, rev) {
        const arco = viagem ? Math.sin(Math.PI * Math.min(1, viagem.t / viagem.ms)) * Math.min(.14, viagem.longe * .16) : 0;
        P.x = v.cx; P.y = v.cy + arco; P.z = v.cz; P.c = Math.cos(v.pitch); P.s = Math.sin(v.pitch);
        // Espiada do mouse: o olho anda alguns centímetros mirando a cúpula, e a maquete desliza na frente.
        cam.position.set(P.x + espiaX.x, P.y + espiaY.x, P.z);
        cam.rotation.set(v.pitch - espiaY.x / DOMO, espiaX.x / DOMO, 0);
        domo.material.uniforms.uLuz.value = v.luz;
        ambiente.intensity = luz0.amb * (1 + .9 * v.luz);

        // Maquete
        for (let i = 0; i < 7; i++) {
          mq.aneis[i].rotation.y = (arrasto[i] - 10) * PASSO;
          mq.aneis[i].position.y = ergueAnel[i].x * .085;
          mq.gomos[i]?.position.copy(mq.gomos[i].userData.meio).multiplyScalar(ergueGomo[i].x * .3);
        }
        mq.globo.rotation.y = Math.PI / 2 - globo.x * GOMO;
        mq.manivela.rotation.y = (volta.x - 10) * PASSO * 2;
        mq.inclinado.rotation.z = -.24 + tomba.x;

        // Faixa
        const pos = faixa.geometry.attributes.position, uv = faixa.geometry.attributes.aUv, meia = M.W / 2 * 1.08, s0 = paraS(v.frx, M.W, v);
        linhas.forEach((l, i) => {
          for (let lado = 0; lado <= R; lado++) for (let j = 0; j <= C; j++) {
            const s = mix(-meia, meia, j / C), x = deS(s, M.W, v), n = i * vPorLinha + lado * (C + 1) + j;
            noDomo(x, curvaY(l.y + l.h * lado / R, x, M.W, v), DOMO * .99, pos.array, n * 3);
            uv.array[n * 2] = (i < 7 ? arrasto[i] : volta.x) + .5 - (s - s0) / Math.max(1, l.w);
            uv.array[n * 2 + 1] = 1 - lado / R;
          }
          if (i < 7) { uFaixa.uFrente.value[i] = arrasto[i]; uFaixa.uPalco.value[i] = palco[i].x; }
          uFaixa.uGanho.value[i] = .86 + .14 * cresce[i].x - (S.linha >= 0 && modo() === 'tela' && i !== S.linha && i !== S.com ? .28 : 0);
        });
        pos.needsUpdate = uv.needsUpdate = true;
        uFaixa.uAcesas.value = acesas.x;
        uFaixa.uSobre.value.set(sobre?.tipo === 'linha' ? sobre.i : -1, sobre?.cel ?? 0);

        // Planeta
        const pp = disco.geometry.attributes.position, rr = v.pld / 2 * (1 + .025 * infla.x);
        for (let n = 0; n < pp.count; n++) noDomo(v.plx + uvP[n * 2] * rr, v.ply - uvP[n * 2 + 1] * rr, DOMO * .985, pp.array, n * 3);
        pp.needsUpdate = true;
        disco.visible = v.pla > .01;
        uPl.uAlfa.value = v.pla; uPl.uGanho.value = .88 + .08 * infla.x;
        uPl.uA.value.set(TONS_DISCO[rev.de]); uPl.uB.value.set(TONS_DISCO[rev.para]);
        uPl.uDe.value.set(rev.x, rev.y); uPl.uR.value = rev.r;
        uPl.uMeio.value = S.parada === 'planeta' && S.comAutor >= 0 ? 1 : 0;
        if (S.comAutor >= 0) uPl.uC.value.set(TONS_DISCO[S.comAutor]);

        // Facho
        const pf = facho.geometry.attributes.position;
        pf.setXYZ(0, 0, M.ym + .2 * M.k, -DIST);
        for (let i = 0; i < NF; i++) {
          const a = i / NF * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s));
          noDomo(v.fx + v.fw / 2 * mix(c / m, c, v.fr), v.fy + v.fh / 2 * mix(s / m, s, v.fr), DOMO * .98, pf.array, (i + 1) * 3);
        }
        pf.needsUpdate = true;
        facho.material.opacity = v.fa; facho.visible = v.fa > .01;

        // Arquivo
        if (quadros) {
          quadros.visible = v.arq > .01;
          if (quadros.visible) {
            const q = root.getBoundingClientRect(), ra = arq.getBoundingClientRect(), dpr = r.getPixelRatio(), pq = quadros.geometry.attributes.position;
            uArq.uAlfa.value = v.arq; uArq.uSobre.value = sobrePlaca;
            uArq.uCorte.value.set((q.bottom - ra.bottom) * dpr, (q.bottom - ra.top) * dpr);
            placas.forEach((p, k) => {
              const b = p.el.getBoundingClientRect(), e = mix(.8, 1, v.arq) * (k === sobrePlaca ? 1.05 : 1);
              const mx = b.left - q.left + b.width / 2, my = b.top - q.top + b.height / 2;
              for (let n = 0; n < vPorPlaca; n++) {
                const a = n % (G + 1) / G - .5, o = Math.floor(n / (G + 1)) / G - .5;
                noDomo(mx + a * b.width * e, my - o * b.height * e, DOMO * .98, pq.array, (k * vPorPlaca + n) * 3);
              }
            });
            pq.needsUpdate = true;
          }
        }
        r.render(sc, cam);
      },
      // Centro e raio do globo na tela, com a câmera de verdade.
      globoNaTela() {
        aux.set(0, M.ym, -DIST); const d = -aux.applyMatrix4(cam.matrixWorldInverse).z;
        aux.set(0, M.ym, -DIST).project(cam);
        return { x: (aux.x + 1) / 2 * M.W, y: (1 - aux.y) / 2 * M.H, r: M.k * M.f / d };
      },
      // O que a maquete tem debaixo do ponteiro: gomo, anel ou nada.
      peca(x, y, folga) {
        raio.setFromCamera(ndc.set(x / M.W * 2 - 1, 1 - y / M.H * 2), cam);
        loc.o.copy(raio.ray.origin); loc.d.copy(raio.ray.origin).add(raio.ray.direction);
        mq.inclinado.worldToLocal(loc.o); mq.inclinado.worldToLocal(loc.d); loc.d.sub(loc.o).normalize();
        let achado = null, perto = Infinity;
        const b = loc.o.dot(loc.d), R = 1.02 + folga * .1, disc = b * b - loc.o.lengthSq() + R * R;
        if (disc > 0) {
          perto = -b - Math.sqrt(disc); aux.copy(loc.d).multiplyScalar(perto).add(loc.o);
          const g = Math.atan2(aux.z, -aux.x) - mq.globo.rotation.y;
          achado = { tipo: 'globo', i: mod(Math.round(g / GOMO), autores.length) };
        }
        const tp = -loc.o.y / loc.d.y;
        if (tp > 0 && tp < perto) {
          aux.copy(loc.d).multiplyScalar(tp).add(loc.o);
          const rr = Math.hypot(aux.x, aux.z);
          if (rr > 1.4 - folga * .1 && rr < RAIO + .04 + folga * .3) {
            // px que a mão anda por radiano de giro, na profundidade em que ela pegou
            const lado = aux.z >= 0 ? 1 : -1, x0 = aux.x / RAIO;
            const prof = -aux.applyMatrix4(mq.inclinado.matrixWorld).applyMatrix4(cam.matrixWorldInverse).z;
            achado = { tipo: 'anel', i: limita(Math.floor((rr - 1.42) / .205), 0, 6), porRad: lado * rr * M.k * M.f / prof, lado: x0 };
          }
        }
        return achado;
      },
    };
  }

  // Sem placa de vídeo: as mesmas projeções, no mesmo lugar, desenhadas em 2D sobre a imagem apagada.
  function pintaPlano(v) {
    const c = $('.plano'), x = c.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2), m = modo();
    c.hidden = m === 'inicio';
    if (c.hidden) return;
    if (c.width !== Math.round(M.W * dpr) || c.height !== Math.round(M.H * dpr)) { c.width = M.W * dpr; c.height = M.H * dpr; }
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, M.W, M.H);
    x.strokeStyle = '#8f9498'; x.lineWidth = 1.5;
    const s0 = paraS(v.frx, M.W, v);
    L.forEach((l, i) => {
      if (l.h < 3 || i > 6) return;
      const frente = arrasto[i], aberta = m === 'tela' && (i === S.linha || i === S.com), meio = Math.round(frente), n = Math.ceil(M.W / l.w) + 1;
      for (let k = meio - n; k <= meio + n; k++) {
        const a = deS(s0 + (frente - .5 - k) * l.w + 2, M.W, v), b = deS(s0 + (frente + .5 - k) * l.w - 2, M.W, v);
        if (b < 0 || a > M.W) continue;
        const p = [[a, l.y], [b, l.y], [b, l.y + l.h], [a, l.y + l.h]].map(([px, py]) => [px, curvaY(py, px, M.W, v)]);
        x.fillStyle = aberta && k !== meio ? '#4a4f53' : TONS[(mod(k, FOTOS) * 7 + i * 3) % 4];
        x.beginPath(); p.forEach(q => x.lineTo(...q)); x.closePath(); x.fill();
        if (!aberta || k === meio) { x.beginPath(); x.moveTo(...p[0]); x.lineTo(...p[2]); x.moveTo(...p[1]); x.lineTo(...p[3]); x.stroke(); }
      }
    });
    if (v.pla < .5) return;
    const R = v.pld / 2, d = R * Math.SQRT1_2;
    x.fillStyle = TONS_DISCO[autor()]; x.beginPath(); x.arc(v.plx, v.ply, R, 0, 7); x.fill();
    x.beginPath(); x.moveTo(v.plx - d, v.ply - d); x.lineTo(v.plx + d, v.ply + d); x.moveTo(v.plx + d, v.ply - d); x.lineTo(v.plx - d, v.ply + d); x.stroke();
  }

  /* ---------- troca de autor na projeção ---------- */
  const rev = { de: 0, para: 0, x: 0, y: -1, r: 0, t: 1 };
  function projeta(i) {
    if (i === rev.para) return;
    rev.de = rev.para; rev.para = i;
    if (S.comAutor === i) S.comAutor = -1;
    if (calmo.matches || !cena || !vista) { rev.de = i; rev.r = 0; rev.t = 1; }
    else {
      // O círculo nasce onde o gomo está: abaixo do disco, do lado de onde ele chegou.
      const g = cena.globoNaTela(), v = vista, lado = Math.sign(i === mod(rev.de + 1, 6) ? 1 : -1) * g.r * .5;
      const x = (g.x + lado - v.plx) / (v.pld / 2), y = -(g.y - v.ply) / (v.pld / 2), n = Math.max(1, Math.hypot(x, y) / 1.1);
      rev.x = x / n; rev.y = y / n; rev.t = 0; rev.r = 0;
    }
    escreve();
    if (modo() !== 'arquivo') realinha();
  }
  // Se o texto mudou de altura, o enquadramento acompanha.
  function realinha() {
    if (!M) return;
    const T = topo.offsetTop + topo.offsetHeight, base = M.H - consola.offsetHeight - (M.estreito ? rodape.offsetHeight : 0);
    if (T !== M.T || base !== M.base) viaja(350);
  }

  /* ---------- quadro a quadro ---------- */
  let sobre = null, mao = null, pedido = 0, antes = 0, visivel = true, tocou = -1e9, despertador = 0, zonaDita = -1, sessao = 0, L = [];

  function linhas(v) {
    let soma = 0; const h = v.alt.map((a, i) => { const q = a * (1 + v.ganho * cresce[i].x); soma += q; return q; });
    let y = v.y0; const esc = soma ? (v.y1 - v.y0) / soma : 0;
    return h.map(a => {
      const cheio = a * esc, alt = Math.max(0, cheio - Math.min(VAO, cheio * .16)), l = { y, h: alt, w: alt * ASPECTO };
      y += cheio; return l;
    });
  }

  const passeia = agora => !calmo.matches && !mao && agora - tocou > 8000 && ['inicio', 'corrida', 'orbitarium'].includes(modo())
    && !(sobre && (sobre.tipo === 'linha' || sobre.tipo === 'anel')) && cena && !perdido;

  function quadro(agora) {
    pedido = 0;
    if (!M || !vista) return;
    const dt = Math.min(.05, antes ? (agora - antes) / 1000 : .016); antes = agora;
    let segue = false;

    if (viagem) {
      viagem.t += dt * 1000;
      const q = Math.min(1, viagem.t / viagem.ms);
      vista = mistura(viagem.de, viagem.para, inOut(q));
      if (q >= 1) { vista = viagem.para; viagem = null; }
      segue = true;
    }
    if (rev.t < 1) {
      rev.t = Math.min(1, rev.t + dt / .45);
      rev.r = (1 - (1 - rev.t) ** 2.4) * (Math.hypot(rev.x, rev.y) + 1.05);
      if (rev.t >= 1) { rev.de = rev.para; rev.r = 0; }
      segue = true;
    }

    // Alvos que dependem do que a mão está fazendo
    const m = modo(), aberta = i => m === 'tela' && (i === S.linha || i === S.com);
    ergueAnel.forEach((a, i) => { a.alvo = (sobre?.i === i && (sobre.tipo === 'anel' || sobre.tipo === 'linha')) || aberta(i) ? 1 : 0; });
    const a0 = autor(), espaco = m === 'orbitarium' || m === 'planeta';
    ergueGomo.forEach((g, i) => { g.alvo = (sobre?.tipo === 'globo' && sobre.i === i ? .3 : 0) + (i === a0 ? (espaco ? .7 : sobre?.tipo === 'planeta' ? .3 : 0) : 0); });
    palco.forEach((p, i) => { p.alvo = aberta(i) ? 1 : 0; });
    cresce.forEach((c, i) => { c.alvo = m === 'corrida' ? (i === S.eleito ? 1 : 0) : i < 7 && m !== 'tela' && (sobre?.tipo === 'linha' || sobre?.tipo === 'anel') && sobre.i === i ? 1 : 0; });
    acesas.alvo = m === 'tela' && S.com >= 0 ? 1 : 0;            // comparando: também as vizinhas, para ver o trecho
    infla.alvo = sobre?.tipo === 'planeta' ? 1 : 0;
    tomba.alvo = mao?.tipo === 'anel' ? -.035 * mao.lado : 0;

    if (passeia(agora)) {
      volta.x += dt * 3 / 9; volta.alvo = volta.x; volta.v = 0; segue = true;
      // Sozinha no início, a sala troca de planeta de vez em quando: mostra o que o globo faz.
      if (m === 'inicio' && !sobre && (sessao += dt) > 7) { sessao = 0; globo.alvo = Math.round(globo.alvo) + 1; }
    } else sessao = 0;
    for (const o of molas) {
      if (mao && ((o === volta && mao.eixo === volta) || (o === globo && mao.eixo === globo))) continue;
      if (calmo.matches) { if (o.x !== o.alvo) { o.x = o.alvo; o.v = 0; } } else if (passo(o, dt)) segue = true;
    }
    // Os outros anéis vêm atrás do que foi pego, como peças que se arrastam.
    for (let i = 0; i < 7; i++) {
      const d = volta.x - arrasto[i];
      if (calmo.matches || Math.abs(d) < 5e-4) { arrasto[i] = volta.x; continue; }
      arrasto[i] += d * (1 - Math.exp(-dt * Math.max(9, 34 - 5 * Math.abs(i - pego)))); segue = true;
    }

    projeta(autor());
    const z = zona();
    if (z !== zonaDita) { zonaDita = z; $$('.zonas button').forEach((b, i) => b.setAttribute('aria-pressed', i === z)); }
    maoAneis.setAttribute('aria-valuenow', mod(Math.round(volta.x), FOTOS) + 1); maoAneis.setAttribute('aria-valuetext', t().zonas[z]);
    maoGlobo.setAttribute('aria-valuenow', autor() + 1); maoGlobo.setAttribute('aria-valuetext', nomeAutor(autor()));

    L = linhas(vista);
    if (cena && !perdido) {
      cena.desenha(vista, L, rev);
      const g = cena.globoNaTela(), w = M.mw / 2;
      maoGlobo.style.cssText = `left:${g.x - g.r}px;top:${g.y - g.r}px;width:${2 * g.r}px;height:${2 * g.r}px`;
      maoAneis.style.cssText = `left:${g.x - w}px;top:${g.y - .34 * w}px;width:${2 * w}px;height:${.68 * w}px`;
    } else pintaPlano(vista);
    // Traçado: a posição do anel é a posição do ponto na volta de verdade.
    const pa = vista.pa, some = pa < .02;
    if (caixaPista.hidden !== some) { caixaPista.hidden = some; if (some) pista.solta(); }
    if (!some) {
      caixaPista.style.opacity = pa;
      caixaPista.style.width = vista.pw + 'px';
      caixaPista.style.transform = `translate(${vista.px - vista.pw / 2}px, ${vista.py - vista.pw / PISTA / 2 - (1 - pa) * 40}px)`;
      if (arrasto[S.eleito] !== preso) pista.anel(preso = arrasto[S.eleito]);
    } else preso = null;

    const x = M.estreito ? 12 : 24;
    nomes.forEach((el, i) => {
      const l = L[i], some = l.h < 18;
      el.style.visibility = some ? 'hidden' : '';
      if (some) return;
      const y = M.estreito && l.h > 70 ? l.y + 24 : l.h > 130 ? l.y + 28 : l.y + l.h / 2;
      el.style.transform = `translate(${x}px, ${curvaY(y, x, M.W, vista).toFixed(1)}px) translateY(-50%)`;
    });
    if (mao) mostraDica(mao);

    if (segue) pede(); else antes = 0;
  }
  let preso = null;
  function pede() { if (!pedido && visivel && !document.hidden) pedido = requestAnimationFrame(quadro); }

  // Todo toque para o giro lento; ele volta sozinho depois de 8 s.
  function acorda() {
    const agora = performance.now();
    if (agora - tocou > 8000) volta.alvo = Math.round(volta.x);
    tocou = agora;
    clearTimeout(despertador); despertador = setTimeout(pede, 8050);
    pede();
  }

  /* ---------- a mão ---------- */
  function oQue(x, y, toque) {
    if (!cena || !vista) return null;
    const p = cena.peca(x, y, toque ? 1 : 0);
    if (p) return p;
    const v = vista, m = modo();
    if (v.pla > .5 && Math.hypot(x - v.plx, y - v.ply) < v.pld / 2) return { tipo: 'planeta' };
    if (m === 'arquivo') return null;
    const yr = retaY(y, x, M.W, v), i = L.findIndex(l => l.h > 5 && yr >= l.y && yr <= l.y + l.h + VAO);
    if (i < 0 || i > 6) return null;
    return { tipo: 'linha', i, w: L[i].w, cel: Math.floor(arrasto[i] + .5 - (paraS(x, M.W, v) - paraS(v.frx, M.W, v)) / L[i].w) };
  }
  const onde = e => { const r = tela.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  function mostraDica(h, x = dica.x, y = dica.y) {
    const n = !h ? '' : h.tipo === 'globo' ? nomeAutor(mao?.andou ? autor() : h.i) : h.tipo === 'planeta' ? (mao?.andou ? nomeAutor(autor()) : modo() === 'planeta' ? '' : t().abreTerra)
      : mao?.andou ? t().zonas[zona()] : jogos[h.i].name;
    dica.x = x; dica.y = y;
    // Perto da etiqueta da fileira o nome já está escrito.
    dica.hidden = !n || (h.tipo === 'linha' && x < 320 && !M.estreito && !mao?.andou);
    if (dica.hidden) return;
    if (dica.textContent !== n) dica.textContent = n;
    const w = dica.offsetWidth / 2 + 8;
    dica.style.transform = `translate(${limita(x, w, M.W - w)}px, ${Math.max(44, y - (dica.dedo ? 54 : 20))}px) translate(-50%, -100%)`;
  }

  tela.addEventListener('pointerdown', e => {
    if (e.button || !vista) return;
    acorda();
    const [x, y] = onde(e), h = oQue(x, y, e.pointerType !== 'mouse');
    if (!h) return;
    dica.dedo = e.pointerType !== 'mouse';
    const g = cena.globoNaTela();
    mao = { ...h, id: e.pointerId, x, x0: x, y0: y, t: e.timeStamp, v: 0, andou: false, alvo: h, lado: h.lado || 0 };
    // Quanto o eixo anda por pixel: o ponto agarrado acompanha o dedo.
    if (h.tipo === 'globo') { mao.eixo = globo; mao.k = -1 / (g.r * GOMO); }
    else if (h.tipo === 'planeta') { mao.eixo = globo; mao.k = -1 / (vista.pld * .45); }
    else if (h.tipo === 'anel') { mao.eixo = volta; mao.k = 1 / (h.porRad * PASSO); pego = h.i; }
    else { mao.eixo = volta; mao.k = 1 / h.w; pego = h.i; }
    mao.eixo.v = 0; mao.eixo.alvo = mao.eixo.x;
    sobre = h;
    tela.setPointerCapture(e.pointerId);
    mostraDica(h, x, y);
    pede();
  });

  tela.addEventListener('pointermove', e => {
    const [x, y] = onde(e);
    if (mao && e.pointerId === mao.id) {
      if (!mao.andou && Math.abs(x - mao.x0) < 6) return;
      if (!mao.andou) {
        mao.andou = true; mao.x = x; root.classList.add('arrastando');
        // Mexeu nos anéis: a sala vira corrida. Mexeu no globo: vira espaço.
        const m = modo();
        if (mao.eixo === volta) { if (m !== 'tela') { if (m !== 'corrida') ir('corrida'); elege(mao.i); } }
        else if (!['inicio', 'orbitarium', 'planeta'].includes(m)) ir('orbitarium');
      }
      const dt = Math.max(1, e.timeStamp - mao.t) / 1000;
      const d = mao.tipo === 'linha' ? (paraS(x, M.W, vista) - paraS(mao.x, M.W, vista)) / Math.max(20, L[mao.i].w) : (x - mao.x) * mao.k;
      mao.eixo.x += d; mao.eixo.alvo = mao.eixo.x;
      mao.v = mix(mao.v, d / dt, .35);
      mao.x = x; mao.t = e.timeStamp;
      dica.x = x; dica.y = y;
      tocou = performance.now();
      pede();
      return;
    }
    if (e.pointerType !== 'mouse' || !M) return;
    if (!calmo.matches) { espiaX.alvo = (x / M.W - .5) * .2; espiaY.alvo = (.5 - y / M.H) * .08; }
    const h = oQue(x, y, false);
    sobre = h;
    // Apontar uma fileira ou um anel já troca o traçado; a pausa curta evita piscar no caminho.
    clearTimeout(quaseEleito);
    if (modo() === 'corrida' && h && (h.tipo === 'linha' || h.tipo === 'anel') && h.i !== S.eleito) quaseEleito = setTimeout(elege, 90, h.i);
    tela.style.cursor = !h ? '' : h.tipo === 'planeta' || h.tipo === 'linha' ? 'pointer' : 'grab';
    mostraDica(h, x, y);
    pede();
  });

  function solta(e, valeu) {
    if (!mao || e.pointerId !== mao.id) return;
    const m = mao, eixo = m.eixo; mao = null;
    root.classList.remove('arrastando');
    if (camPresa) { camPresa = false; viaja(800); }
    if (m.andou) {
      // Parou o dedo antes de soltar: sem embalo. Senão, a mola cai na peça que o embalo alcançaria.
      const teto = eixo === globo ? 9 : 60;
      const v = calmo.matches || e.timeStamp - m.t > 80 ? 0 : limita(m.v, -teto, teto);
      eixo.alvo = Math.round(eixo.x + v / eixo.w); eixo.v = v;
    } else {
      eixo.alvo = Math.round(eixo.x);
      if (valeu) clica(m.alvo);
    }
    if (e.pointerType !== 'mouse') { sobre = null; mostraDica(null); }
    acorda();
  }
  tela.addEventListener('pointerup', e => solta(e, true));
  tela.addEventListener('pointercancel', e => solta(e, false));
  tela.addEventListener('pointerleave', () => { if (!mao) { sobre = null; espiaX.alvo = espiaY.alvo = 0; mostraDica(null); pede(); } });

  function giraAte(i) { globo.alvo = Math.round(globo.alvo) + mod(i - Math.round(globo.alvo) + 3, 6) - 3; acorda(); }
  function clica(h) {
    if (h.tipo === 'planeta') ir(modo() === 'planeta' ? 'orbitarium' : 'planeta');
    else if (h.tipo === 'globo') {
      const m = modo();
      if (h.i !== autor()) { giraAte(h.i); if (['pedidos', 'arquivo', 'corrida', 'tela'].includes(m)) ir('orbitarium'); }
      else if (m !== 'planeta') ir('planeta');
    } else if (h.tipo === 'anel') ir('corrida:' + h.i);
    else {
      volta.alvo = h.cel; pego = h.i;                               // a foto clicada vem para o meio
      if (!(modo() === 'tela' && h.i === S.linha)) ir('corrida:' + h.i);
    }
  }

  /* ---------- navegação ---------- */
  function ir(destino, { direto = false } = {}) {
    const [nome, arg] = String(destino).split(':'), era = modo();
    if (!['inicio', 'corrida', 'orbitarium', 'planeta', 'pedidos', 'arquivo'].includes(nome)) return;
    S.parada = nome; S.com = S.comAutor = S.antigo = -1;
    S.linha = nome === 'corrida' && arg !== undefined ? limita(+arg || 0, 0, 6) : -1;
    if (S.linha >= 0) { S.jan = limita(S.linha - 1, 0, 4); elege(S.linha); }
    else if (nome === 'corrida') S.jan = limita(S.eleito - 1, 0, 4);
    if ((nome === 'orbitarium' || nome === 'planeta') && arg !== undefined) {
      giraAte(limita(+arg || 0, 0, 5));
      if (direto) { globo.x = globo.alvo; globo.v = 0; }
    }
    if (nome === 'pedidos') S.pedido = arg === 'orbitarium' || arg === '1' ? 1 : 0;
    if (!mao) { sobre = null; mostraDica(null); }
    escreve();
    if (direto) for (const o of molas) { o.x = o.alvo; o.v = 0; }
    viaja(direto ? 0 : era === modo() || (PAI[era] || era) === (PAI[modo()] || modo()) ? 700 : 950);
    // O botão clicado pode ter saído de cena: o foco vai para o título, não para o nada.
    const foco = document.activeElement;
    if (root.contains(foco) && foco !== root && !foco.getClientRects().length) titulo.focus({ preventScroll: true });
    acorda();
  }
  const voltar = () => ir(PAI[modo()] || 'inicio');

  $('.volta').onclick = voltar;
  consola.onclick = e => {
    const p = e.target.closest('button')?.dataset.p; if (!p) return;
    ir(PAI[modo()] === p ? p : S.parada === p ? 'inicio' : p);
  };
  $('.lingua').onclick = e => { const l = e.target.dataset.l; if (l && l !== S.lingua) { S.lingua = l; escreve(); viaja(0); } };
  rotAutor.onclick = () => ir('planeta');
  $('.nomes').onclick = e => { const i = e.target.dataset.i; if (i !== undefined) ir('corrida:' + i); };
  listaAutores.onclick = e => {
    const i = e.target.closest('button')?.dataset.i; if (i === undefined) return;
    +i === autor() ? ir('planeta') : giraAte(+i);
  };
  for (const [caixa, tipo] of [[$('.nomes'), 'linha'], [listaAutores, 'globo']]) {
    const entra = e => { const i = e.target.closest?.('button')?.dataset.i; if (i !== undefined) { sobre = { tipo, i: +i }; if (tipo === 'linha' && modo() === 'corrida') elege(+i); pede(); } };
    const sai = () => { sobre = null; pede(); };
    caixa.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') entra(e); }); caixa.addEventListener('pointerout', sai);
    caixa.addEventListener('focusin', entra); caixa.addEventListener('focusout', sai);
  }
  // Passar o mouse num traçado diz de quem ele é e levanta o anel dele.
  const deQuem = e => e.target.parentNode?.classList?.contains('toques') ? [...e.target.parentNode.children].indexOf(e.target) : -1;
  caixaPista.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const i = deQuem(e); sobre = i < 0 ? null : { tipo: 'anel', i }; mostraDica(sobre, ...onde(e)); pede();
  });
  caixaPista.addEventListener('pointerout', () => { sobre = null; mostraDica(null); pede(); });
  paginas.onclick = e => {
    const d = +e.target.closest('button')?.dataset.d; if (!d) return;
    S.jan = limita(S.jan + d * 3, 0, 4); elege(limita(S.eleito, S.jan, S.jan + 2)); escreve(); viaja(600); acorda();
  };
  $('.zonas').onclick = e => {
    const z = e.target.dataset.z; if (z === undefined) return;
    const falta = mod(+z * 10 + 5 - Math.round(volta.alvo) + 20, FOTOS) - 20;
    volta.alvo = Math.round(volta.alvo) + falta; pego = 3; acorda();
  };
  $('.pediu').onclick = () => ir(modo() === 'tela' ? 'pedidos' : 'pedidos:orbitarium');
  $('.fichas').onclick = e => { const p = e.target.dataset.p; if (p !== undefined) { S.pedido = +p; escreve(); viaja(500); } };
  seletor.onchange = () => {
    const i = +seletor.value;
    if (modo() === 'tela') S.com = i; else S.comAutor = i;
    escreve(); viaja(700); acorda();
  };
  arq.addEventListener('click', e => {
    const d = e.target.closest('button')?.dataset; if (!d) return;
    if (d.orbit) ir('planeta:' + d.orbit);
    else if (d.jogo) ir('corrida:' + d.jogo);
    else if (d.velho) { S.antigo = S.antigo === +d.velho ? -1 : +d.velho; escreve(); viaja(350); }
  });
  arq.addEventListener('scroll', pede, { passive: true });
  const aponta = e => { sobrePlaca = +(e.target.closest?.('button')?.dataset.n ?? -1); pede(); };
  arq.addEventListener('pointerover', aponta); arq.addEventListener('pointerleave', () => { sobrePlaca = -1; pede(); });
  arq.addEventListener('focusin', aponta);

  maoAneis.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (d) volta.alvo = Math.round(volta.alvo) + d;
    else if (e.key === 'Enter' || e.key === ' ') ir('corrida');
    else return;
    e.preventDefault(); acorda();
  });
  maoGlobo.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (d) globo.alvo = Math.round(globo.alvo) + d;
    else if (e.key === 'Enter' || e.key === ' ') ir('planeta');
    else return;
    e.preventDefault(); acorda();
  });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && S.parada !== 'inicio') { e.stopPropagation(); voltar(); } });

  /* ---------- partida ---------- */
  function semCena(sim) {
    root.classList.toggle('sem3d', sim);
    const img = $('.reserva');
    if (sim && !img.src) img.src = `img/cupula-${root.clientWidth < 860 ? 390 : 1440}.webp`;
    img.hidden = !sim;
    if (!sim) $('.plano').hidden = true;
  }
  $('.reserva').onerror = e => { e.target.hidden = true; };
  if (!semPlaca()) try { cena = criaCena(); } catch (erro) { console.warn('cupula: sem WebGL', erro); cena = null; }
  semCena(!cena);
  tela.addEventListener('webglcontextlost', e => { e.preventDefault(); perdido = true; semCena(true); });
  tela.addEventListener('webglcontextrestored', () => { perdido = false; semCena(false); pede(); });

  function refaz() {
    if (!medir()) return;
    escreve();
    cena?.tamanho();
    // A sala é montada com o enquadramento do início, esteja a pessoa onde estiver.
    const base = M.H - consola.offsetHeight;
    cena?.sala(inclinacao(0, 0, 0, base - (M.estreito ? 16 : 6)), base);
    viaja(0);
  }
  new ResizeObserver(refaz).observe(root);
  document.fonts?.ready.then(refaz);
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; antes = 0; pede(); }).observe(root);
  document.addEventListener('visibilitychange', () => { antes = 0; pede(); });
  calmo.addEventListener('change', pede);
  refaz();

  root._esq = {
    ir,
    estado: () => ({
      parada: S.parada, modo: modo(), autor: autor(), corrida: S.linha, eleito: S.eleito, comparar: S.parada === 'planeta' ? S.comAutor : S.com, pedido: S.pedido,
      foto: mod(Math.round(volta.x), FOTOS), zona: zona(), janela: S.jan, lingua: S.lingua, viajando: !!viagem, tresD: !!cena && !perdido,
      medidas: M && { W: M.W, H: M.H, topo: M.T, base: M.base, maquete: M.mw }, vista, linhas: L,
    }),
  };
}
