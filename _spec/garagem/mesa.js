// Composição A, "A garagem": a maquete no meio da sala, um menu grande, e a câmera que leva até cada parte.
// Ordem do arquivo: contas puras → textos e dados → cena → interface → mão → laço.
import * as THREE from 'three';
import { criaMaquete, luzDeVitrine, texturaX, CINZA } from '../maquete.js';
import { criaPista } from '../pista.js';

/* ───────────── Contas puras ───────────── */

const TAU = Math.PI * 2, SEXTO = TAU / 6;
const prende = (v, a, b) => Math.min(b, Math.max(a, v));
const mistura = (a, b, t) => a + (b - a) * t;
const suave = t => t < .5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2;   // easeInOutCubic
const janela = (t, a, b) => prende((t - a) / (b - a), 0, 1);
const volta = a => a - TAU * Math.round(a / TAU);                       // ângulo em ±180°
const maisPerto = (alvo, atual) => atual + volta(alvo - atual);         // mesmo ângulo, pelo caminho curto
const modulo = (a, n) => ((a % n) + n) % n;
const amortece = (v, alvo, taxa, dt) => {
  const n = alvo + (v - alvo) * Math.exp(-taxa * dt);
  return Math.abs(n - alvo) < 1e-3 ? alvo : n;
};

// Ponto num círculo do eixo vertical. s = 0 é a frente (+z), s > 0 vai para a direita da tela.
const noCirculo = (r, s, y) => new THREE.Vector3(r * Math.sin(s), y, r * Math.cos(s));
const circulo = (r, y, n = 24) => Array.from({ length: n }, (_, k) => noCirculo(r, k / n * TAU, y));

// Base ortonormal de uma câmera que olha de (azimute, elevação) para o centro. Vale até em 90° (planta).
function eixos(az, el) {
  const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  const dta = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
  return { dir, dta, cima: new THREE.Vector3().crossVectors(dir, dta) };
}

/**
 * Câmera que faz os pontos caberem justos num retângulo da tela (px), sem mexer na orientação.
 * Para um ponto com coordenadas (x, y) na tela da câmera e profundidade D + z:
 *   ndc = (x - cx) / ((D + z)·tan)  ∈ [l, r]   →   x - r·tan·(D+z) ≤ cx ≤ x - l·tan·(D+z)
 * Existe cx quando D ≥ (max(x - r·tan·z) - min(x - l·tan·z)) / ((r - l)·tan). O mesmo na vertical.
 */
function enquadra(pontos, az, el, ret, W, H, fov) {
  const { dir, dta, cima } = eixos(az, el);
  const tV = Math.tan(fov * Math.PI / 360), tH = tV * W / H;
  const l = ret.e / W * 2 - 1, r = ret.d / W * 2 - 1, b = 1 - ret.b / H * 2, t = 1 - ret.t / H * 2;
  let xMax = -Infinity, xMin = Infinity, yMax = -Infinity, yMin = Infinity, frente = 0;
  for (const p of pontos) {
    const x = p.dot(dta), y = p.dot(cima), z = -p.dot(dir);
    xMax = Math.max(xMax, x - r * tH * z); xMin = Math.min(xMin, x - l * tH * z);
    yMax = Math.max(yMax, y - t * tV * z); yMin = Math.min(yMin, y - b * tV * z);
    frente = Math.max(frente, -z);
  }
  const d = Math.max((xMax - xMin) / ((r - l) * tH), (yMax - yMin) / ((t - b) * tV), frente + .8);
  const cx = (xMax - r * tH * d + xMin - l * tH * d) / 2, cy = (yMax - t * tV * d + yMin - b * tV * d) / 2;
  const alvo = dta.multiplyScalar(cx).addScaledVector(cima, cy);
  return { x: alvo.x, y: alvo.y, z: alvo.z, az, el, d };
}

// Onde ficam as n fotos grandes dentro de uma área: em coluna ou lado a lado, o que as deixar maiores.
function encaixa(area, n, razao, legenda, larguraMax) {
  const vao = 14, aw = area.d - area.e, ah = area.b - area.t, leg = n > 1 ? legenda : 0;
  const cabe = (col, lin) => Math.max(40, Math.min(larguraMax, (aw - vao * (col - 1)) / col, ((ah - vao * (lin - 1)) / lin - leg) / razao));
  const pilha = cabe(1, n), fila = cabe(n, 1), deitado = fila > pilha, w = Math.max(pilha, fila), h = w * razao;
  const mx = (area.e + area.d) / 2, my = (area.t + area.b) / 2;
  return Array.from({ length: n }, (_, i) => {
    const o = i - (n - 1) / 2;
    return { x: mx + (deitado ? o * (w + vao) : 0), y: my - leg / 2 + (deitado ? 0 : o * (h + leg + vao)), w };
  });
}

// Distribui etiquetas numa coluna sem encostar, mantendo o centro do conjunto.
function espalha(ys, passo, min, max) {
  const out = ys.slice();
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + passo);
  const sobra = out.reduce((s, v, i) => s + v - ys[i], 0) / (out.length || 1);
  const ini = prende(out[0] - sobra, min, Math.max(min, max - (out[out.length - 1] - out[0])));
  return out.map(v => v - out[0] + ini);
}

// Mola criticamente amortecida: serve de inércia curta e de assentamento, sem quique.
class Mola {
  constructor(x = 0) { this.x = this.alvo = x; this.v = 0; }
  anda(dt, w = 8) {
    if (this.x === this.alvo && !this.v) return false;
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-w * w * (this.x - this.alvo) - 2 * w * this.v) * h; this.x += this.v * h; }
    if (Math.abs(this.v) < 2e-3 && Math.abs(this.x - this.alvo) < 3e-4) this.assenta();
    return true;
  }
  assenta() { this.x = this.alvo; this.v = 0; }
}

/* ───────────── Textos e dados ───────────── */

const TEXTO = {
  pt: {
    linha: 'Os mesmos pedidos, 13 projetos.', corrida: 'Corrida', orbitarium: 'Orbitarium', pedidos: 'Pedidos', arquivo: 'Arquivo',
    s_corrida: 'Sete jogos, um em cada anel.', s_orbitarium: 'Seis Sistemas Solares, um em cada gomo.', s_pedidos: 'O texto que os modelos receberam.', s_arquivo: 'As versões antigas e o lugar das próximas.',
    partes: 'Partes do site', inicio: 'Voltar ao início', idioma: 'Idioma', gire: 'Gire', manivela: 'Manivela: gira os anéis',
    a_corrida: 'Arraste para dar a volta. Toque numa foto.', a_orbitarium: 'Arraste para girar. Toque num gomo.', regua: 'Posição na volta',
    jogar: 'Jogar', abrir: 'Abrir', codigo: 'Código', pedido: 'O que foi pedido', comparar: 'Comparar com…', parar: 'Parar de comparar', lado: 'Lado a lado', voltar: 'Voltar',
    antes: 'Foto anterior', depois: 'Próxima foto', noOrbit: 'Ver o Orbitarium dele', naCorrida: 'Ver a corrida dele', foto: (z, a, b) => `${z}, foto ${a} de ${b}`,
    medidas: (km, m) => `${km} km, ${m} m de subida`, frase: 'Cada um inventou uma pista', ampliar: 'Ver as fotos', fileiras: 'Os sete jogos', recebeu: v => /^Orbitarium/.test(v) ? 'Da geração do pedido Orbitarium V2.' : `Recebeu o pedido ${v}.`, opus: 'O V3.4 não pedia cabine nem noite.',
    versoes: (a, b) => a === b ? `Os dois receberam o pedido ${a}.` : `Os pedidos são diferentes: ${a} e ${b}.`,
    corpo: 'Corpo celeste', corpos: ['Terra', 'Marte', 'Júpiter', 'Lua', 'Saturno'], zonas: ['Orla', 'Falésia', 'Vila', 'Bosque'],
    proximo: 'Próximo modelo', antigas: 'Execuções antigas', explica: 'Cada corrida nova ganha um trilho, cada Orbitarium novo, um gomo. As versões que saem da maquete ficam nesta lista.', fora: 'Fora do ar',
    ler: 'Ler o pedido inteiro', aba: 'abre em outra aba',
    p1: 'Um jogo de corrida 3D no navegador, contra cinco adversários.', p1l: ['Um circuito fechado de 2,5 a 3,5 km', 'Entardecer ou noite', 'Câmera de fora e de dentro do carro', 'Tudo modelado pelo próprio modelo'], p1n: 'Opus 5.5 recebeu o V3.4. GPT-6.2 Sol e Gemini 4 Neon, o V3.5.',
    p2: 'Um observatório do Sistema Solar no navegador.', p2l: ['Sol, planetas, luas e planetas anões', 'Órbitas calculadas, com relógio próprio', 'Duas escalas: para explorar e a real', 'Laboratórios, visitas guiadas e busca'], p2n: 'Os seis modelos receberam este mesmo texto.'
  },
  en: {
    linha: 'The same prompts, 13 projects.', corrida: 'Racing', orbitarium: 'Orbitarium', pedidos: 'Prompts', arquivo: 'Archive',
    s_corrida: 'Seven games, one on each ring.', s_orbitarium: 'Six Solar Systems, one in each slice.', s_pedidos: 'The text the models received.', s_arquivo: 'Older versions, and room for the next.',
    partes: 'Site sections', inicio: 'Back to start', idioma: 'Language', gire: 'Turn me', manivela: 'Crank: turns the rings',
    a_corrida: 'Drag to go around. Tap a photo.', a_orbitarium: 'Drag to spin. Tap a slice.', regua: 'Lap position',
    jogar: 'Play', abrir: 'Open', codigo: 'Code', pedido: 'What was asked', comparar: 'Compare with…', parar: 'Stop comparing', lado: 'Side by side', voltar: 'Back',
    antes: 'Previous photo', depois: 'Next photo', noOrbit: 'See its Orbitarium', naCorrida: 'See its race', foto: (z, a, b) => `${z}, photo ${a} of ${b}`,
    medidas: (km, m) => `${km} km, ${m} m of climb`, frase: 'Each one invented a track', ampliar: 'See the photos', fileiras: 'The seven games', recebeu: v => /^Orbitarium/.test(v) ? 'From the Orbitarium V2 prompt generation.' : `Received the ${v} prompt.`, opus: 'V3.4 did not ask for a cockpit or night.',
    versoes: (a, b) => a === b ? `Both received the ${a} prompt.` : `The prompts differ: ${a} and ${b}.`,
    corpo: 'Celestial body', corpos: ['Earth', 'Mars', 'Jupiter', 'Moon', 'Saturn'], zonas: ['Seafront', 'Cliffs', 'Village', 'Forest'],
    proximo: 'Next model', antigas: 'Older runs', explica: 'Every new race gets a rail, every new Orbitarium a slice. Versions that leave the model stay on this list.', fora: 'Offline',
    ler: 'Read the full prompt', aba: 'opens in a new tab',
    p1: 'A 3D racing game in the browser, against five opponents.', p1l: ['One closed circuit, 2.5 to 3.5 km', 'Golden hour or night', 'Cameras outside and inside the car', 'Everything modeled by the model itself'], p1n: 'Opus 5.5 received V3.4. GPT-6.2 Sol and Gemini 4 Neon, V3.5.',
    p2: 'A Solar System observatory in the browser.', p2l: ['Sun, planets, moons and dwarf planets', 'Computed orbits with their own clock', 'Two scales: exploration and relative', 'Laboratories, guided tours and search'], p2n: 'All six models received this same text.'
  }
};

// Endereços reais (README do repositório).
const REPO = 'https://github.com/bielxdh3/frontiers-models', PASTA = `${REPO}/tree/main/benchmarks`;
const fonteCorrida = d => `${PASTA}/racing/runs/${d}/source`, noAr = s => `https://${s}.biel.dev.br`;
const LINK = {
  corrida: {
    opus: ['racing-opus-5.5', 'opus-5.5-v3.4'], fable: ['racing-fable-5.2-v4', 'fable-5.2-v4'], sol: ['racing-gpt-6.2-sol', 'gpt-6.2-sol-v3.5'],
    neon: ['racing-gemini-4-neon', 'gemini-4-neon-v3.5'], kimi: ['racing-kimi-k3.1-pro', 'kimi-k3.1-pro-v4'],
    astrap: ['racing-gpt-6.3-astra-persistent', 'gpt-6.3-astra-persistent-v4'], astram: ['racing-gpt-6.3-astra-max', 'gpt-6.3-astra-max-v4']
  },
  orbitarium: { sol61: 'gpt-6.1-sol', grok: 'grok-4.7', argon: 'gemini-4-argon', fable: 'fable-5.2', astram: 'gpt-6.3-astra-max', astrap: 'gpt-6.3-astra-persistent' }
};
// [nome, versão, site no ar, pasta do código]
const ANTIGAS = {
  corrida: [
    ['Fable 5.2', 'V3.4.1', 'racing-fable-5.2', 'fable-5.2-v3.4.1'], ['GPT-6.2 Astra', 'V3.4.1', 'racing-gpt-6.2-astra', 'gpt-astra-6.2-v3.4.1'],
    ['GPT-6 Astra', 'V3.4', 'racing-gpt-6-astra', 'gpt-6-astra-v3.4'], ['GPT-6.1 Sol', 'V3.4', 'racing-gpt-6.1-sol', 'gpt-6.1-sol-v3.4'],
    ['Gemini 4 Argon', 'V3.4', 'racing-gemini-4-argon', 'gemini-4-argon-v3.4'], ['Gemini 4 Hydrogen', 'V3.4', 'racing-gemini-4-hydrogen', 'gemini-4-hydrogen-v3.4'],
    ['Gemini 3.8 Flash', 'V3.4', null, 'gemini-3.8-v3.4'], ['Sonnet 5.5', 'V3.4', 'racing-sonnet-5.5', 'sonnet-5.5-v3.4']
  ],
  orbitarium: [
    ['GPT-5.6 Sol', 'V1'], ['GPT-5.6 Sol', 'V2', 'https://orbitarium-gpt-5.6-sol-v2.biel.dev.br'], ['GPT-5.6 Luna', ''],
    ['Grok 4.6', '', 'https://grok-4-6-solar-system.vercel.app'], ['Gemini 3.8 Flash', ''],
    ['GPT-6 Astra', '', 'https://orbitarium-gpt-6-astra.biel.dev.br'], ['Fable 5.1', '', 'https://fable-solar-system.vercel.app']
  ]
};

const PARTES = ['corrida', 'orbitarium', 'pedidos', 'arquivo'];

// Medidas da arquibancada (corrida). O anel de fora fica no tamanho dele; os de dentro abrem como um
// telescópio até quase o mesmo raio, senão a foto da fileira de cima teria metade do tamanho da de baixo.
// A fileira escolhida mostra uma foto sim, uma não, com o dobro do tamanho: é a lupa da arquibancada.
const FOLGA_RAIO = .075, TOPO_PILHA = .68, SETOR = 35 * Math.PI / 180, SETOR_DIR = 47 * Math.PI / 180, DOBRA = 75 * Math.PI / 180;
// alto: foto comum · lupa: foto da fileira escolhida · vao: respiro entre fileiras · painel: largura (largo) ou altura da faixa do traçado
const MEDIDA = {
  largo:    { alto: .2,   lupa: .42, vao: .055 },
  medio:    { alto: .17,  lupa: .42, vao: .055, faixa: 226 },
  estreito: { alto: .115, lupa: .42, vao: .05,  faixa: 212 }
};
const FOV = 26, RELACAO = 3, FLOR_TOMBO = .3, SAIDA_AZ = .6;
const ESCALA_CORPO = [1, .9, 1.06, .84, 1];

// Câmera e pose da maquete em cada parada. l* = lugar e força do foco de luz.
const POSTURA = {
  inicio:     { corrida: 0, flor: 0,   gaveta: 0, trilhos: 0, inclina: -.24, anelY: 0,    lx: -3.2, ly: 5.6, lz: 3.6, lf: 1 },
  corrida:    { corrida: 1, flor: 0,   gaveta: 0, trilhos: 0, inclina: 0,    anelY: 0,    lx: -2.4, ly: 4.6, lz: 8,   lf: 1.35 },
  orbitarium: { corrida: 0, flor: 1,   gaveta: 0, trilhos: 0, inclina: -.05, anelY: -1.2, lx: -3.2, ly: 5.6, lz: 3.6, lf: 1 },
  pedidos:    { corrida: 0, flor: 0,   gaveta: 1, trilhos: 0, inclina: -.24, anelY: .3,   lx: -2.6, ly: 3.4, lz: 6,   lf: 1.1 },
  arquivo:    { corrida: 0, flor: 0,   gaveta: 0, trilhos: 1, inclina: 0,    anelY: 0,    lx: -1.1, ly: 8.6, lz: 1.5,  lf: 1.4 }
};
// Pedaço da viagem em que cada peça se mexe: os anéis saem do caminho antes de o globo abrir, e só voltam depois de ele fechar.
function fatia(peca, de, para, t) {
  const abre = para > de;
  const [a, b] = peca === 'flor' ? (abre ? [.35, 1] : [0, .55])
    : peca === 'anelY' ? (abre ? [.4, 1] : [0, .6])
    : peca === 'gaveta' ? (abre ? [.35, 1] : [0, .5])
    : peca === 'corrida' ? (abre ? [.1, 1] : [0, .8]) : [0, 1];
  return mistura(de, para, suave(janela(t, a, b)));
}

const h = (tag, props = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...filhos.flat().filter(f => f != null && f !== false));
  return e;
};
const peloTeclado = e => e.currentTarget.matches(':focus-visible');
const SVG = 'http://www.w3.org/2000/svg';

// Renderizador por software trava a página: nesse caso fica a imagem parada.
function temGPU() {
  if (window.FORCA3D) return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const nome = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|software|basic render/i.test(nome);
  } catch { return false; }
}

/* ───────────── A demo ───────────── */

export default function mesa(root) {
  const FM = window.FM, RAC = FM.racing, ORB = FM.orbit, nR = RAC.length, nO = ORB.length;
  const mReduz = matchMedia('(prefers-reduced-motion: reduce)');
  let lingua = 'pt';
  const t = k => TEXTO[lingua][k];

  let W = 1, H = 1, modo = '', N = 0, passoFoto = 1, med = MEDIDA.largo;
  let parada = 'inicio', detalhe = null, corpo = 0;       // detalhe: { mundo, i, k, comp }
  let escolhida = 4;                                       // fileira com a lupa e o traçado cheio
  const foc = new Float64Array(nR); foc[escolhida] = 1;
  let viagem = null, pose = null, post = { ...POSTURA.inicio };
  let arrasto = null, sobre = null, linhaSobre = -1, previa = null, pedeMira = null;
  let ultimoToque = -Infinity, relogioToque = 0, autoF = 0;
  let visivel = true, perdido = false, girando = false, raf = 0, antes = 0, sujo = true, vivoReal = false;
  const espera = [];                                        // promessas de ir()

  /* ── Cena ── */
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .4, 140);
  const SALA = 0xd9dcdd;
  cena.background = new THREE.Color(SALA);
  cena.fog = new THREE.Fog(SALA, 10, 40);
  const foco = luzDeVitrine(cena, { forca: 1.05, sombra: 2048 }), forcaFoco = foco.intensity;

  const m = criaMaquete({ gomos: nO, aneis: nR });
  cena.add(m.raiz);
  const cinza = (cor, extra) => new THREE.MeshStandardMaterial({ color: cor, roughness: .82, metalness: .04, ...extra });
  const peca = (geo, material, pai, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, material);
    o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; pai.add(o);
    return o;
  };

  // Sala: um chão que some na névoa e um tablado baixo e redondo, como o de um carro exposto.
  const chao = new THREE.Mesh(new THREE.CircleGeometry(110, 48), new THREE.MeshBasicMaterial({ color: 0xc3c7c9 }));
  chao.rotation.x = -Math.PI / 2; chao.position.y = -2.25;
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.ShadowMaterial({ opacity: .24 }));
  sombra.rotation.x = -Math.PI / 2; sombra.position.y = -2.24; sombra.receiveShadow = true;
  cena.add(chao, sombra);
  peca(new THREE.CylinderGeometry(3.3, 3.34, .06, 96), cinza(CINZA.claro), cena, 0, -2.212, 0).castShadow = false;

  // As fotos da maquete são trocadas por placas próprias: têm o X e levantam numa dobradiça.
  const texPlaca = texturaX(512, 288, '#e6e8e9', '#8f9498');
  const geoPlaca = new THREE.BoxGeometry(1, 1, 1);
  { // só a face de cima (vértices 8 a 11) mostra a foto; as outras leem um ponto liso da textura
    const uv = geoPlaca.attributes.uv;
    for (let v = 0; v < uv.count; v++) if (v < 8 || v > 11) uv.setXY(v, .5, .06);
  }
  let placas = [], ergue, esperaPlaca, realce;
  function montaPlacas(n) {
    if (n === N) return;
    if (detalhe?.mundo === 'corrida') detalhe.k = Math.floor(detalhe.k * n / N);
    placas.forEach(p => { m.inclinado.remove(p); p.dispose(); p.material.dispose(); });
    N = n; passoFoto = TAU / N;
    const cor = new THREE.Color();
    placas = m.aneis.map((a, i) => {
      a.remove(a.userData.fotos);
      const p = new THREE.InstancedMesh(geoPlaca, cinza(0xffffff, { map: texPlaca }), N);
      for (let k = 0; k < N; k++) p.setColorAt(k, cor.setHex([0xffffff, 0xe4e6e6, 0xf2f3f3, 0xd6d9da][(k * 7 + i * 3) % 4]));
      p.castShadow = p.receiveShadow = true; p.frustumCulled = false;
      p.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);   // fixa: as placas nunca saem daqui
      p.userData.alvo = { t: 'placa', i };
      m.inclinado.add(p);
      return p;
    });
    ergue = new Float32Array(nR * N); esperaPlaca = new Float32Array(nR * N); realce = new Float64Array(nR * N);   // 64 bits: o alvo .6 precisa bater exato para o laço parar
  }

  m.aneis.forEach((a, i) => { a.userData.alvo = { t: 'anel', i }; });
  m.gomos.forEach((g, i) => { g.userData.alvo = { t: 'gomo', i }; });
  m.manivela.userData.alvo = { t: 'manivela' };

  // Gaveta dos pedidos: vão escuro, bandeja, frente curva que acompanha o pé, duas fichas.
  const gaveta = new THREE.Group();
  gaveta.userData.alvo = { t: 'gaveta' };
  m.suporte.add(gaveta);
  m.suporte.children[0].userData.alvo = { t: 'gaveta' };
  const raioPe = y => 1.25 + (-1.92 - y) / .26 * .1;        // o pé alarga de 1,25 para 1,35
  const curva = (y0, y1, folga) => new THREE.CylinderGeometry(raioPe(y1) + folga, raioPe(y0) + folga, y1 - y0, 28, 1, true, -.615, 1.23);
  const vaoGaveta = new THREE.Mesh(curva(-2.135, -1.965, .003), new THREE.MeshBasicMaterial({ color: 0x24272a }));
  vaoGaveta.position.y = -2.05; m.suporte.add(vaoGaveta);
  peca(curva(-2.13, -1.97, .014), cinza(CINZA.meio, { side: THREE.DoubleSide }), gaveta, 0, -2.05, 0);
  peca(new THREE.BoxGeometry(.34, .035, .05), cinza(CINZA.fosco), gaveta, 0, -2.04, raioPe(-2.04) + .03);
  peca(new THREE.BoxGeometry(1.36, .014, .94), cinza(CINZA.meio), gaveta, 0, -2.123, .46);
  peca(new THREE.BoxGeometry(.02, .13, .94), cinza(CINZA.meio), gaveta, -.68, -2.06, .46);
  peca(new THREE.BoxGeometry(.02, .13, .94), cinza(CINZA.meio), gaveta, .68, -2.06, .46);
  const papeis = [-.33, .33].map(x => peca(new THREE.BoxGeometry(.58, .02, .78), cinza(0xffffff), gaveta, x, -2.09, .48));

  // Junta que segura o eixo na coluna: acompanha a inclinação.
  const braco = peca(new THREE.CylinderGeometry(.034, .034, 1, 12), cinza(CINZA.fosco), cena), luva = peca(new THREE.CylinderGeometry(.062, .062, .16, 20), cinza(CINZA.fosco), m.inclinado, 0, -1.4, 0);
  function poeJunta() {
    const de = new THREE.Vector3(0, -1.4, 0), ate = m.inclinado.localToWorld(new THREE.Vector3(0, -1.4, 0)), v = ate.clone().sub(de), l = v.length();
    braco.visible = l > .02; if (!braco.visible) return;
    braco.position.lerpVectors(de, ate, .5); braco.scale.y = l; braco.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.divideScalar(l));
  }

  // Trilhos vazios do arquivo: tracejado nas duas bordas de cada um.
  const VAZIOS = 3, tracos = 72, borda = [m.raioAnel(nR) - m.larguraAnel / 2], leitos = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  for (let j = nR; j < nR + VAZIOS; j++) {
    borda.push(m.raioAnel(j) + m.larguraAnel / 2 + .017);
    const leito = new THREE.Mesh(new THREE.RingGeometry(m.raioAnel(j) - m.larguraAnel * .36, m.raioAnel(j) + m.larguraAnel * .36, 96), leitos);
    leito.rotation.x = -Math.PI / 2; m.inclinado.add(leito);
  }
  const trilhos = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x3b3f43, transparent: true, opacity: 0 }), borda.length * tracos);
  {
    const mm = new THREE.Matrix4(), cima = new THREE.Vector3(0, .008, 0);
    borda.forEach((r, a) => {
      for (let k = 0; k < tracos; k++) {
        const s = k / tracos * TAU, len = TAU * r / tracos * .55;
        mm.makeBasis(new THREE.Vector3(Math.cos(s) * len, 0, -Math.sin(s) * len), cima, noCirculo(.014, s, 0)).setPosition(noCirculo(r, s, 0));
        trilhos.setMatrixAt(a * tracos + k, mm);
      }
    });
    trilhos.frustumCulled = false; m.inclinado.add(trilhos);
  }

  // Fotos grandes (placa 16:9 ou disco) que vêm para a frente da câmera. Duas, para comparar.
  // Mesma convenção das placas: x = direita, y = face da foto, z = lado de baixo.
  const matFoto = tex => new THREE.MeshStandardMaterial({ color: 0x8a8a8a, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .7, roughness: .8 });
  const mPlacaG = matFoto(texturaX(1024, 576, '#d5d8d9', '#8f9498')), mDisco = matFoto(texturaX(640, 640, '#eef0f0', '#8f9498'));
  mDisco.map.repeat.setScalar(.95); mDisco.map.offset.setScalar(.025);   // corta a moldura quadrada do X
  mDisco.emissiveIntensity = .86;
  const mBorda = cinza(CINZA.claro), geoDisco = new THREE.CylinderGeometry(.5, .5, 1, 72);
  const grandes = [0, 1].map(() => {
    const grupo = new THREE.Group();
    grupo.visible = false; cena.add(grupo);
    const placa = peca(geoPlaca, mPlacaG, grupo); placa.scale.set(1, .018, 9 / 16);
    const disco = peca(geoDisco, [mBorda, mDisco, mBorda], grupo);
    const aro = peca(new THREE.RingGeometry(.58, .86, 72), cinza(CINZA.claro, { side: THREE.DoubleSide }), disco.parent);
    aro.rotation.x = -1.25 + Math.PI / 2; aro.scale.setScalar(.58);
    [placa, disco, aro].forEach(o => { o.receiveShadow = false; });
    disco.castShadow = aro.castShadow = false;             // perto do foco de luz, o disco faria um eclipse na maquete
    return { grupo, placa, disco, aro, e: 0, alvo: 0, espera: 0, giro: 0, sentido: 1, ref: null, ret: { x: 0, y: 0, w: 0 } };
  });

  const anel = new Mola(0), globo = new Mola(0);
  const sobreAnel = new Float32Array(nR), sobreGomo = new Float32Array(nO), saiGomo = new Float32Array(nO);
  const pv = { corrida: 0, orbitarium: 0, pedidos: 0, arquivo: 0 };
  let escalaGlobo = 1, sobreManivela = 0, inclX = 0, inclZ = 0, alvoInclX = 0, alvoInclZ = 0;

  /* ── Medidas que dependem da tela ── */
  const bordaFora = i => m.raioAnel(nR - 1) + m.larguraAnel / 2 - (nR - 1 - i) * FOLGA_RAIO;
  const altoFoto = i => mistura(med.alto, med.lupa, foc[i]);
  const alturaPilha = () => med.lupa + (nR - 1) * (med.alto + med.vao);
  const alturaAnel = i => { let y = TOPO_PILHA; for (let j = 0; j <= i; j++) y -= altoFoto(j) + (j ? med.vao : 0); return y; };
  const PAINEL = () => modo === 'largo' ? prende(.285 * W, 296, 410) : 0;
  const FAIXA = () => med.faixa ?? 0;
  const dente = () => parada === 'corrida' ? 2 * passoFoto : passoFoto;   // na corrida para sempre numa foto que a lupa mostra
  const encaixe = (x, d = dente()) => Math.round(x / d) * d;
  const fotoDaFrente = () => modulo(Math.round(-anel.alvo / passoFoto), N);
  const zonaDe = k => Math.floor(k / (N / 4));
  const angFoto = k => volta(k * passoFoto + anel.x);
  const TOPO = () => modo === 'estreito' ? 56 : 64;
  const FITA = () => modo === 'estreito' ? 64 : 0;

  // Fatia da arquibancada que a câmera enquadra, em ângulos.
  function setorVisivel(ret) {
    if (modo === 'estreito') return [-1.06 * passoFoto, 2.1 * passoFoto];     // uma foto grande e meia
    const alto = alturaPilha(), corda = (ret.d - ret.e) / (ret.b - ret.t) * alto;
    const meio = Math.asin(prende(corda / 2 / bordaFora(nR >> 1), .1, Math.sin(SETOR - .02)));
    return [-meio, meio];
  }

  // Que fotos da fileira i ficam de pé: à esquerda param antes do nome; à direita seguem até sair da tela.
  let setor = SETOR;
  const limite = i => modo === 'estreito' ? SETOR : Math.max(setor - passoFoto * (.42 + .42 * foc[i]), 2.05 * passoFoto * foc[i]);
  const dePe = (s, i, folga = 0) => s > -limite(i) - folga && s < SETOR_DIR + folga;

  function retangulo(p) {
    const topo = TOPO(), fita = FITA();
    if (p === 'inicio') return modo === 'largo' ? { e: .37 * W, d: 1.03 * W, t: .07 * H, b: .95 * H }
      : modo === 'medio' ? { e: .02 * W, d: 1.06 * W, t: .04 * H, b: .58 * H }
      : { e: -.16 * W, d: 1.16 * W, t: 48, b: .6 * H };
    if (p === 'corrida') return modo === 'estreito' ? { e: 0, d: W, t: topo + FAIXA() + 10, b: H - fita - 66 }
      : modo === 'medio' ? { e: 138, d: W - 14, t: topo + FAIXA() + 26, b: H - 98 }
      : { e: PAINEL() + 172, d: W + 40, t: topo + 26, b: H - 92 };
    if (p === 'orbitarium') {
      if (detalhe) return modo === 'largo' ? { e: -.02 * W, d: .27 * W, t: .2 * H, b: .84 * H } : { e: -.3 * W, d: .32 * W, t: topo + 10, b: .5 * H };
      return modo === 'estreito' ? { e: 24, d: W - 24, t: topo + 84, b: H - fita - 60 - 84 } : { e: .23 * W, d: .77 * W, t: topo + 22, b: H - 92 };
    }
    if (p === 'pedidos') return modo === 'largo' ? { e: .03 * W, d: .47 * W, t: .3 * H, b: .93 * H } : modo === 'medio' ? { e: .1 * W, d: .9 * W, t: topo + 40, b: .46 * H } : { e: .02 * W, d: 1.04 * W, t: topo + 50, b: .46 * H };
    return modo === 'largo' ? { e: .03 * W, d: .64 * W, t: topo + 20, b: H - 20 } : { e: .02 * W, d: .98 * W, t: topo + 8, b: .52 * H };
  }

  function pontosDe(p, ret) {
    if (p === 'inicio') {
      const giro = new THREE.Vector3(0, 0, 1), z = POSTURA.inicio.inclina;
      return [...circulo(2.82, 0), new THREE.Vector3(0, 1.55, 0)].map(v => v.applyAxisAngle(giro, z)).concat(circulo(1.35, -2.18, 12), new THREE.Vector3(1.6, -1.7, .6));
    }
    if (p === 'corrida') {
      const pts = [], [a, b] = setorVisivel(ret);
      // Só o contorno da pilha, que não muda com a fileira escolhida: trocar de fileira não mexe a câmera.
      for (const s of [a, (a + b) / 2, b]) pts.push(noCirculo(bordaFora(0) - .05, s, TOPO_PILHA), noCirculo(bordaFora(nR - 1), s, TOPO_PILHA - alturaPilha()));
      return pts;
    }
    if (p === 'orbitarium') {
      if (detalhe) return [...circulo(1.25, 0), new THREE.Vector3(0, 1, 0), noCirculo(2.2, SAIDA_AZ, 0), noCirculo(1.9, SAIDA_AZ, .7)];
      return [...circulo(1.58, -.28), ...circulo(1.46, .47), ...circulo(.9, .97)];
    }
    if (p === 'pedidos') return [...circulo(1.35, -2.18), ...circulo(1.25, -1.92), ...[-.74, .74].flatMap(x => [new THREE.Vector3(x, -2.15, 2.4), new THREE.Vector3(x, -1.94, 2.4)])];
    return circulo(m.raioAnel(nR + VAZIOS - 1) + m.larguraAnel / 2 + .03, 0, 48);
  }

  function poseDe(p) {
    const angulo = { inicio: [-.3, .36], corrida: [0, .23], orbitarium: [0, modo === 'estreito' ? 1 : .873], pedidos: [-.45, .47], arquivo: [0, Math.PI / 2] }[p];
    const ret = retangulo(p);
    return enquadra(pontosDe(p, ret), ...angulo, ret, W, H, FOV);
  }
  const posturaDe = p => ({ ...POSTURA[p], ...(p === 'orbitarium' && detalhe ? { flor: .3 } : null) });

  function poeCamera() {
    const { dir, dta, cima } = eixos(pose.az, pose.el);
    cam.position.set(pose.x, pose.y, pose.z).addScaledVector(dir, pose.d);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dta, cima, dir));
    cam.updateMatrixWorld();
    cena.fog.near = pose.d + 4; cena.fog.far = pose.d + 34;
  }
  const pxPorUnidade = prof => H / (2 * Math.tan(FOV * Math.PI / 360) * prof);
  const _v = new THREE.Vector3();
  const projeta = v => { _v.copy(v).project(cam); return { x: (_v.x + 1) / 2 * W, y: (1 - _v.y) / 2 * H }; };

  /* ── Interface ── */
  const topo = h('div', { class: 'topo' });
  const marca = h('button', { class: 'marca', type: 'button', onclick: () => ir('inicio') }, 'Frontier Models');
  topo.append(marca);
  const linguas = h('div', { class: 'linguas', role: 'group' }, ['pt', 'en'].map(l =>
    h('button', { type: 'button', 'data-l': l, lang: l === 'pt' ? 'pt-BR' : 'en', onclick: () => { lingua = l; traduz(); } }, l.toUpperCase())));
  const plaquinha = h('span', { class: 'plaquinha', 'aria-hidden': 'true' });
  const itens = PARTES.map(p => h('button', {
    type: 'button', class: 'item', 'data-p': p, onclick: () => ir(p),
    onpointerenter: e => { if (e.pointerType === 'mouse') mostraPrevia(p); }, onfocus: e => peloTeclado(e) && mostraPrevia(p),
    onpointerleave: () => mostraPrevia(null), onblur: () => mostraPrevia(null)
  }));
  const menu = h('nav', { class: 'menu', onkeydown: setasDoMenu }, plaquinha, itens);
  const linhaCapa = h('p', { class: 'linha-capa' }), sobreItem = h('p', { class: 'sobre-item' });
  const capa = h('div', { class: 'capa' }, h('h1', {}, h('span', {}, 'Frontier'), ' ', h('span', {}, 'Models')), linhaCapa);

  const palco = h('div', { class: 'palco' }), imagem = h('img', { class: 'parada-fixa', alt: '', hidden: true });
  const fios = document.createElementNS(SVG, 'svg');
  fios.setAttribute('class', 'fios'); fios.setAttribute('aria-hidden', 'true');
  const novoFio = classe => {
    let g = fios.querySelector('.' + classe);
    if (!g) { g = document.createElementNS(SVG, 'g'); g.setAttribute('class', classe); fios.append(g); }
    const l = document.createElementNS(SVG, 'line'), p = document.createElementNS(SVG, 'circle');
    p.setAttribute('r', 3.5); g.append(l, p);
    return (x1, y1, x2, y2) => { l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2); p.setAttribute('cx', x2); p.setAttribute('cy', y2); };
  };

  const puxador = h('button', { class: 'puxador', type: 'button', role: 'slider', 'aria-valuemin': 1 }, h('span', {}));
  const linhas = RAC.map((r, i) => h('button', {
    type: 'button', class: 'linha', 'aria-pressed': String(i === escolhida), onclick: () => i === escolhida ? abre('corrida', i) : escolheLinha(i),
    onpointerenter: () => { linhaSobre = i; acorda(); }, onpointerleave: () => { linhaSobre = -1; acorda(); },
    onfocus: e => { if (peloTeclado(e)) { linhaSobre = i; acorda(); } }, onblur: () => { linhaSobre = -1; acorda(); }
  }, h('span', {}, r.name, r.prompt !== 'V4' && h('small', {}, ' ' + r.prompt))));
  const ajudaC = h('p', { class: 'ajuda' }), ajudaO = h('p', { class: 'ajuda' });
  const janelas = [h('i', {}), h('i', {})], zonas = FM.zonas.map(() => h('span', {}));
  const regua = h('div', { class: 'regua', role: 'slider', tabindex: 0, 'aria-valuemin': 1 }, janelas, zonas);
  const cCorrida = h('section', { class: 'camada c-corrida' }, h('div', { class: 'linhas', role: 'group' }, linhas), regua);

  // O traçado real de cada circuito. O anel é a volta esticada em círculo; aqui ela aparece na forma verdadeira.
  const pista = criaPista({ escolhido: RAC[escolhida].k, aoEscolher(k) { const i = RAC.findIndex(r => r.k === k); if (detalhe?.mundo === 'corrida') abre('corrida', i, detalhe.k); else escolheLinha(i); } });
  const frase = h('p', { class: 'frase' }), lugarPista = h('div', { class: 'lugar-pista' }, pista.el), resumo = h('div', { class: 'resumo', 'aria-live': 'polite' });
  const painel = h('section', { class: 'painel' }, frase, lugarPista, resumo, ajudaC);
  const medidasDe = r => t('medidas')((r.len / 1000).toLocaleString(root.lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), r.climb);
  function montaResumo() {
    const r = RAC[escolhida], [site] = enderecos('corrida', escolhida);
    resumo.replaceChildren(h('h2', {}, r.name), h('p', { class: 'circuito' }, r.track), h('p', {}, medidasDe(r)),
      h('div', { class: 'acoes' }, externo(t('jogar'), site, 'principal'), h('button', { type: 'button', onclick: () => abre('corrida', escolhida) }, t('ampliar'))));
  }
  function escolheLinha(i) {
    if (i === escolhida) return;
    escolhida = i;
    linhas.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    pista.escolhe(RAC[i].k); montaResumo(); toquei();
    if (mReduz.matches) assentaTudo();
  }

  const nomes = ORB.map((o, i) => h('button', {
    type: 'button', class: 'nome', onclick: () => abre('orbitarium', i),
    onpointerenter: () => { sobre = { t: 'gomo', i }; acorda(); }, onpointerleave: () => { sobre = null; acorda(); },
    onfocus: e => { if (peloTeclado(e)) { sobre = { t: 'gomo', i }; acorda(); } }, onblur: () => { sobre = null; acorda(); }
  }, h('span', {}, o.name)));
  const fiosGomo = nomes.map(() => novoFio('f-orbitarium')), lugarNome = nomes.map(() => null);
  const corpos = h('div', { class: 'corpos', role: 'group' }, ESCALA_CORPO.map((_, c) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => trocaCorpo(c) })));
  const cOrbit = h('section', { class: 'camada c-orbitarium' }, ajudaO, h('div', { class: 'nomes' }, nomes), corpos);

  const cPedidos = h('section', { class: 'camada c-pedidos', tabindex: -1 }), cArquivo = h('section', { class: 'camada c-arquivo' });
  const lista = h('div', { class: 'lista', tabindex: 0, role: 'region' }), proximo = h('p', { class: 'proximo' });
  const fiosTrilho = Array.from({ length: VAZIOS }, () => novoFio('f-arquivo'));
  cArquivo.append(proximo, lista);

  const quadros = grandes.map(() => h('div', { class: 'quadro', 'aria-hidden': 'true' }, h('i', {}), h('span', {})));
  const ficha = h('section', { class: 'ficha', hidden: true }), dica = h('div', { class: 'dica', 'aria-hidden': 'true' });
  root.append(palco, imagem, fios, topo, capa, menu, sobreItem, linguas, puxador, cCorrida, painel, cOrbit, cPedidos, cArquivo, ...quadros, ficha, dica);

  const externo = (rotulo, url, classe) => h('a', { href: url, target: '_blank', rel: 'noopener', class: classe, 'aria-label': `${rotulo} (${t('aba')})` }, rotulo);
  const versaoDe = det => det.mundo === 'corrida' ? i => `Racing ${RAC[i].prompt}` : () => 'Orbitarium V2';
  const quem = det => det.mundo === 'corrida' ? RAC : ORB;
  function enderecos(mundo, i) {
    const k = (mundo === 'corrida' ? RAC : ORB)[i].k, l = LINK[mundo][k];
    return mundo === 'corrida' ? [noAr(l[0]), fonteCorrida(l[1])] : [noAr(`orbitarium-${l}`), `${PASTA}/solar-system/runs/${l}/source`];
  }

  function traduz() {
    root.lang = lingua === 'pt' ? 'pt-BR' : 'en';
    itens.forEach((b, i) => { b.textContent = t(PARTES[i]); });
    menu.setAttribute('aria-label', t('partes')); marca.setAttribute('aria-label', `Frontier Models. ${t('inicio')}`);
    linguas.setAttribute('aria-label', t('idioma'));
    [...linguas.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.l === lingua));
    linhaCapa.textContent = t('linha'); puxador.firstChild.textContent = t('gire'); puxador.setAttribute('aria-label', t('manivela'));
    ajudaC.textContent = t('a_corrida'); ajudaO.textContent = t('a_orbitarium');
    regua.setAttribute('aria-label', t('regua')); zonas.forEach((z, i) => { z.textContent = t('zonas')[i]; });
    corpos.setAttribute('aria-label', t('corpo')); [...corpos.children].forEach((b, i) => { b.textContent = t('corpos')[i]; });
    [cCorrida, cOrbit, cPedidos, cArquivo].forEach((c, i) => c.setAttribute('aria-label', t(PARTES[i])));

    const pedido = (n, nome, url) => h('article', { class: 'pedido' }, h('h2', {}, nome), h('p', {}, t(`p${n}`)), h('ul', {}, t(`p${n}l`).map(x => h('li', {}, x))), h('p', { class: 'nota' }, t(`p${n}n`)), externo(t('ler'), url));
    cPedidos.replaceChildren(
      pedido(1, 'Racing V4', `${REPO}/blob/main/benchmarks/racing/prompts/racing-v4/racing-v4.md`),
      pedido(2, 'Orbitarium V2', `${REPO}/blob/main/benchmarks/solar-system/prompts/frontier-v2.md`));

    proximo.textContent = t('proximo');
    lista.setAttribute('aria-label', t('antigas'));
    const grupo = (mundo, verbo) => [h('h3', {}, t(mundo)), h('ul', {}, ANTIGAS[mundo].map(([nome, versao, site, pasta]) => h('li', {},
      h('span', {}, nome, versao && h('small', {}, ' ' + versao)),
      site ? externo(t(verbo), site.startsWith('http') ? site : noAr(site)) : !pasta && h('em', {}, t('fora')),
      pasta && externo(t('codigo'), fonteCorrida(pasta)))))];
    lista.replaceChildren(h('h2', {}, t('antigas')), h('p', {}, t('explica')), ...grupo('corrida', 'jogar'), ...grupo('orbitarium', 'abrir'));
    frase.textContent = t('frase'); painel.setAttribute('aria-label', t('frase')); linhas[0].parentElement.setAttribute('aria-label', t('fileiras')); montaResumo();
    if (detalhe) montaFicha();
    poePlaquinha(); acorda();
  }

  // Menu: a plaquinha encaixa no item em foco; no início, ele mexe a peça dele na maquete.
  let itemAtivo = 'corrida';
  function mostraPrevia(p) {
    previa = parada === 'inicio' ? p : null;
    if (parada === 'inicio' && p) itemAtivo = p;
    poePlaquinha(); acorda();
  }
  function poePlaquinha() {
    const ativo = parada === 'inicio' ? itemAtivo : parada, b = itens[PARTES.indexOf(ativo)];
    itens.forEach((x, i) => { x.classList.toggle('ativo', x === b); if (PARTES[i] === parada) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    plaquinha.style.width = b.offsetWidth + 'px'; plaquinha.style.height = b.offsetHeight + 'px';
    plaquinha.style.transform = `translate(${b.offsetLeft}px, ${b.offsetTop}px)`;
    sobreItem.textContent = t(`s_${ativo}`);
  }
  function setasDoMenu(e) {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], i = itens.indexOf(document.activeElement);
    if (!d || i < 0) return;
    e.preventDefault(); e.stopPropagation(); itens[modulo(i + d, itens.length)].focus();
  }
  // O menu grande vira a barra do alto: cada item viaja do lugar antigo para o novo.
  function mudaMenu(muda) {
    const antesR = itens.map(b => b.getBoundingClientRect());
    muda();
    poePlaquinha();
    if (mReduz.matches) return;
    itens.forEach((b, i) => {
      const a = antesR[i], d = b.getBoundingClientRect();
      if (!d.width || Math.hypot(a.left - d.left, a.top - d.top) < 2) return;
      const esc = a.height && parseFloat(a.height) / d.height;
      b.animate([{ transformOrigin: '0 0', transform: `translate(${a.left - d.left}px, ${a.top - d.top}px) scale(${esc})` }, { transformOrigin: '0 0', transform: 'none' }],
        { duration: 700, easing: 'cubic-bezier(.65,0,.35,1)' });
    });
    plaquinha.animate([{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: 1 }], { duration: 850 });
  }

  /* ── Ficha do projeto ── */
  let escolhendo = false;
  function montaFicha() {
    const d = detalhe, det = quem(d), versao = versaoDe(d), corridaE = d.mundo === 'corrida', verbo = t(corridaE ? 'jogar' : 'abrir');
    const titulo = h('h2', { tabindex: -1, id: 'mesa-ficha' }, d.comp == null ? det[d.i].name : t('lado'));
    const links = i => { const [site, fonte] = enderecos(d.mundo, i); return h('div', { class: 'acoes' }, externo(verbo, site, 'principal'), externo(t('codigo'), fonte)); };
    const botao = (rotulo, fn, extra) => h('button', { type: 'button', onclick: fn, ...extra }, rotulo);
    const corpoFicha = [];
    if (corridaE) {
      const z = N / 4;
      corpoFicha.push(h('div', { class: 'passa' }, botao('‹', () => passaFoto(-1), { 'aria-label': t('antes') }),
        h('span', { 'aria-live': 'polite' }, t('foto')(t('zonas')[zonaDe(d.k)], d.k % z + 1, z)), botao('›', () => passaFoto(1), { 'aria-label': t('depois') })));
    } else corpoFicha.push(h('p', { class: 'corpo', 'aria-live': 'polite' }, t('corpos')[corpo]));

    if (d.comp == null) {
      const pedidoDe = h('p', {}, t('recebeu')(versao(d.i)), corridaE && det[d.i].k === 'opus' && ' ' + t('opus'));
      if (corridaE) corpoFicha.push(h('div', { class: 'volta' }, modo !== 'largo' && pista.el, h('div', {}, h('p', { class: 'circuito' }, det[d.i].track), h('p', {}, medidasDe(det[d.i])), pedidoDe)));
      else corpoFicha.push(pedidoDe);
      corpoFicha.push(links(d.i));
      const outro = (corridaE ? ORB : RAC).findIndex(o => o.k === det[d.i].k);
      corpoFicha.push(h('div', { class: 'mais' },
        botao(t('pedido'), () => ir('pedidos', { pedido: corridaE ? 0 : 1 })),
        botao(t('comparar'), () => { escolhendo = !escolhendo; montaFicha(); ficha.querySelector(escolhendo ? '.outros button' : '.abre-lista').focus({ preventScroll: true }); }, { 'aria-expanded': String(escolhendo), class: 'abre-lista' }),
        outro >= 0 && botao(t(corridaE ? 'noOrbit' : 'naCorrida'), () => abre(corridaE ? 'orbitarium' : 'corrida', outro))));
      if (escolhendo) corpoFicha.push(h('div', { class: 'outros', role: 'group', 'aria-label': t('comparar') }, det.map((o, i) => i !== d.i && botao(o.name, () => compara(i)))));
    } else {
      for (const i of [d.i, d.comp]) corpoFicha.push(h('div', { class: 'par' }, h('h3', {}, det[i].name), links(i)));
      corpoFicha.push(h('p', {}, t('versoes')(versao(d.i), versao(d.comp))));
      corpoFicha.push(h('div', { class: 'mais' }, botao(t('pedido'), () => ir('pedidos', { pedido: corridaE ? 0 : 1 })), botao(t('parar'), () => compara(null))));
    }
    ficha.setAttribute('aria-labelledby', 'mesa-ficha');
    if (modo === 'largo' || !corridaE || d.comp != null) devolvePista();
    const casa = corridaE && modo === 'largo' ? painel : root;          // na corrida, a ficha é a própria coluna do traçado
    if (ficha.parentElement !== casa) { if (casa === root) root.insertBefore(ficha, dica); else casa.append(ficha); }
    ficha.replaceChildren(h('div', { class: 'cabeca' }, titulo, botao(t('voltar'), fechaDetalhe, { class: 'fecha' })), ...corpoFicha);
    ficha.hidden = false;
    poeQuadros(false);
  }

  const devolvePista = () => { if (pista.el.parentElement !== lugarPista) lugarPista.append(pista.el); };

  // Lugar das fotos grandes: o que sobra da tela ao lado (ou acima) da ficha.
  function poeQuadros(ja) {
    if (!detalhe) return;
    const corridaE = detalhe.mundo === 'corrida', n = detalhe.comp == null ? 1 : 2;
    const area = modo === 'largo'
      ? corridaE ? { e: PAINEL() + 28, d: W - 28, t: TOPO() + 24, b: H - 24 } : { e: .29 * W, d: ficha.offsetLeft - 28, t: TOPO() + 18, b: H - 86 }
      : { e: corridaE ? 12 : .34 * W, d: W - 12, t: TOPO() + 10, b: ficha.offsetTop - 10 };
    const rets = encaixa(area, n, corridaE ? 9 / 16 : 1, 26, modo === 'largo' ? .64 * W : W);
    grandes.forEach((g, i) => {
      g.retAlvo = rets[Math.min(i, n - 1)];
      if (ja || g.e === 0) g.ret = { ...g.retAlvo };
      const idx = i ? detalhe.comp : detalhe.i;
      quadros[i].lastChild.textContent = idx == null ? '' : quem(detalhe)[idx].name;
    });
  }

  // Ao fechar, o foco volta para o botão do mesmo projeto.
  let quemAbriu = null;
  function abre(mundo, i, k, comp = null) {
    quemAbriu = mundo === 'corrida' ? linhas[i] : nomes[i];
    const trocaParada = parada !== mundo;
    escolhendo = false; sobre = null; alvoInclX = alvoInclZ = 0;
    detalhe = { mundo, i, k: k ?? fotoDaFrente(), comp };
    if (mundo === 'corrida') escolheLinha(i);
    if (trocaParada) { mudaPara(mundo); } else viaja(.75);
    root.toggleAttribute('data-detalhe', true); root.toggleAttribute('data-comparando', comp != null);
    alinhaAoDetalhe();
    // A ficha precisa existir e ter medida antes de as fotos saberem para onde ir.
    montaFicha();
    poeGrandes(trocaParada ? .4 : 0);
    ficha.querySelector('h2').focus({ preventScroll: true });
    toquei();
    if (mReduz.matches) assentaTudo();
  }
  function alinhaAoDetalhe() {
    if (detalhe.mundo === 'corrida') anel.alvo = maisPerto(-detalhe.k * passoFoto, anel.x);
    else globo.alvo = maisPerto(Math.PI / 2 + SAIDA_AZ - detalhe.i * TAU / nO, globo.x);   // gomo i olha para −x girado de i·60°
  }
  function poeGrandes(atraso = 0) {
    grandes.forEach((g, n) => {
      const idx = detalhe ? (n ? detalhe.comp : detalhe.i) : null;
      if (idx == null) { g.alvo = 0; return; }
      const mudou = !g.ref || g.ref.mundo !== detalhe.mundo || g.ref.i !== idx;
      if (mudou) { g.e = 0; g.espera = atraso; g.ret = { ...g.retAlvo }; }
      g.ref = { mundo: detalhe.mundo, i: idx, k: detalhe.k };
      g.alvo = 1;
    });
    acorda();
  }
  function fechaDetalhe() {
    if (!detalhe) return;
    soltaDetalhe(); viaja(.75); toquei();
    if (mReduz.matches) assentaTudo();
    quemAbriu?.focus({ preventScroll: true });
  }
  function soltaDetalhe() {
    if (detalhe.mundo === 'corrida') anel.alvo = encaixe(anel.x);
    detalhe = null; escolhendo = false; ficha.hidden = true; devolvePista();
    root.removeAttribute('data-detalhe'); root.removeAttribute('data-comparando');
    globo.alvo = Math.round(globo.x / SEXTO) * SEXTO;
    poeGrandes();
  }
  function compara(j) {
    detalhe.comp = j; escolhendo = false;
    root.toggleAttribute('data-comparando', j != null);
    montaFicha(); poeGrandes(); toquei();
    ficha.querySelector('h2').focus({ preventScroll: true });
    if (mReduz.matches) assentaTudo();
  }
  function viraGrandes(sentido) { if (!mReduz.matches) grandes.forEach(g => { if (g.alvo) { g.giro = 1; g.sentido = sentido; } }); }
  function passaFoto(d) {
    const dentro = ficha.contains(document.activeElement), rotulo = dentro && document.activeElement.getAttribute('aria-label');
    detalhe.k = modulo(detalhe.k + d, N);
    grandes.forEach(g => { if (g.ref) g.ref.k = detalhe.k; });
    alinhaAoDetalhe(); viraGrandes(d); montaFicha(); toquei();
    if (dentro) ((rotulo && ficha.querySelector(`[aria-label="${rotulo}"]`)) || ficha.querySelector('h2')).focus({ preventScroll: true });
    if (mReduz.matches) assentaTudo();
  }
  function trocaCorpo(c) {
    const d = Math.sign(c - corpo);
    corpo = c;
    [...corpos.children].forEach((b, i) => b.setAttribute('aria-pressed', i === c));
    if (detalhe) { montaFicha(); viraGrandes(d || 1); } else if (d) globo.alvo = Math.round(globo.alvo / SEXTO + d) * SEXTO;
    toquei();
    if (mReduz.matches) assentaTudo();
  }

  /* ── Viagem entre paradas ── */
  function viaja(dur, arco = false) {
    viagem = { t: 0, dur, arco, de: { ...pose }, para: poseDe(parada), pDe: { ...post }, pPara: posturaDe(parada) };
    acorda();
  }
  function aplicaViagem() {
    const { t: x, de, para, pDe, pPara, arco } = viagem, e = suave(x);
    for (const c of ['x', 'y', 'z', 'az', 'el', 'd']) pose[c] = mistura(de[c], para[c], e);
    if (arco) pose.d *= 1 + .1 * Math.sin(Math.PI * x);     // recua no meio: contorna a maquete em vez de atravessar
    for (const c in pPara) post[c] = fatia(c, pDe[c], pPara[c], x);
  }
  function mudaPara(p) {
    const viraCapa = (parada === 'inicio') !== (p === 'inicio');
    const troca = () => { parada = p; root.dataset.parada = p; root.removeAttribute('data-chegou'); };
    sobre = null; previa = null; linhaSobre = -1; dica.classList.remove('vista');
    if (viraCapa) mudaMenu(troca); else { troca(); poePlaquinha(); }
    lugarNome.fill(null);
    if (p === 'corrida') {
      anel.alvo = encaixe(anel.x); setor = setorVisivel(retangulo('corrida'))[1];
      // Onda: as placas levantam da esquerda para a direita, 40 ms por placa, quando a câmera já está chegando.
      for (let i = 0; i < nR; i++) for (let k = 0; k < N; k++) {
        const s = angFoto(k);
        esperaPlaca[i * N + k] = dePe(s, i) ? .4 + Math.round((s + SETOR) / passoFoto) * .04 + i * .025 : 0;
      }
    }
    else pista.solta();
    if (p === 'orbitarium') globo.alvo = Math.round(globo.x / SEXTO) * SEXTO;
    viaja(.95, true);
  }

  /** ir('corrida') · ir('corrida/fable') · ir('orbitarium/grok/argon') compara · { ja: true } corta direto. */
  function ir(destino, opc = {}) {
    const [p, a, b] = String(destino).split('/');
    if (p !== 'inicio' && !PARTES.includes(p)) return Promise.reject(new Error(`parada desconhecida: ${destino}`));
    const det = p === 'corrida' ? RAC : p === 'orbitarium' ? ORB : [];
    if (opc.ja) { root.classList.add('sem-transicao'); setTimeout(() => root.classList.remove('sem-transicao'), 120); }
    const perdeFoco = ficha.contains(document.activeElement) || document.activeElement === marca;
    const acha = k => det.findIndex(o => o.k === k), i = a ? acha(a) : -1, j = b ? acha(b) : -1;
    if (i >= 0) abre(p, i, opc.foto, j >= 0 && j !== i ? j : null);
    else {
      if (detalhe) soltaDetalhe();
      if (p !== parada) mudaPara(p); else viaja(.6);
      if (p === 'pedidos') mostraPedidos(opc.pedido);
      if (perdeFoco) itens[Math.max(0, PARTES.indexOf(p))].focus({ preventScroll: true });   // o que tinha o foco acabou de sumir
      toquei();
    }
    if (opc.ja || mReduz.matches) assentaTudo();
    return new Promise(ok => { espera.push(ok); setTimeout(ok, 3000); acorda(); });
  }

  // As fichas de papel saem da gaveta e crescem até o tamanho de leitura.
  function mostraPedidos(destaque) {
    [...cPedidos.children].forEach((c, i) => c.classList.toggle('pedida', i === destaque));
    if (mReduz.matches || !pose) return;
    const guarda = { ...pose }, final = poseDe('pedidos');
    Object.assign(pose, final); poeCamera();
    const base = root.getBoundingClientRect();
    [...cPedidos.children].forEach((c, i) => {
      const de = projeta(new THREE.Vector3(papeis[i].position.x, -1.95, 1.5)), r = c.getBoundingClientRect();
      const dx = de.x - (r.left - base.left + r.width / 2), dy = de.y - (r.top - base.top + r.height / 2);
      c.animate([{ transform: `translate(${dx}px, ${dy}px) scale(.28)`, opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }],
        { duration: 720, delay: 620 + i * 110, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'backwards' });
    });
    Object.assign(pose, guarda); poeCamera();
  }

  function assentaTudo() {
    if (viagem) { viagem.t = 1; aplicaViagem(); viagem = null; }
    root.setAttribute('data-chegou', '');
    anel.assenta(); globo.assenta();
    esperaPlaca.fill(0);
    for (let i = 0; i < nR; i++) { foc[i] = +(i === escolhida); for (let k = 0; k < N; k++) ergue[i * N + k] = parada === 'corrida' && dePe(angFoto(k), i) ? 1 : 0; }
    for (let i = 0; i < nO; i++) saiGomo[i] = detalhe?.mundo === 'orbitarium' && detalhe.i === i ? 1 : 0;
    grandes.forEach(g => { g.e = g.alvo; g.espera = g.giro = 0; if (g.retAlvo) g.ret = { ...g.retAlvo }; });
    lugarNome.fill(null);
    root.getAnimations?.({ subtree: true }).forEach(a => { if (!(window.CSSTransition && a instanceof CSSTransition)) a.finish(); });
    acorda();
  }

  /* ── A mão ── */
  const raio = new THREE.Raycaster(), _n = new THREE.Vector2();
  const ponto = e => { const r = root.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const apontaRaio = p => raio.setFromCamera(_n.set(p.x / W * 2 - 1, 1 - p.y / H * 2), cam);
  const TOLERA = [[0, 0], [-11, 0], [11, 0], [0, -8], [0, 8]];
  function mira(p) {
    if (parada !== 'corrida') return miraEm(p, [m.globo, m.manivela, m.suporte.children[0], gaveta, ...placas, ...m.aneis]);
    // Na arquibancada o vão entre duas fotos conta como a foto do lado, e o pé, visto pelas frestas, não conta.
    for (const [dx, dy] of TOLERA) { const o = miraEm({ x: p.x + dx, y: p.y + dy }, [...placas, m.globo]); if (o?.t === 'placa') return o; }
    return miraEm(p, [m.globo, m.manivela, ...m.aneis]);
  }
  function miraEm(p, pecas) {
    apontaRaio(p);
    const [toque] = raio.intersectObjects(pecas, true).filter(x => x.object !== m.miolo);
    if (!toque) return null;
    let o = toque.object;
    while (o && !o.userData.alvo) o = o.parent;
    return o && { ...o.userData.alvo, k: toque.instanceId, ponto: toque.point };
  }
  // Ângulo do ponteiro em volta de um centro, no plano horizontal dele (mesmo sinal de rotation.y).
  function anguloNoPlano(p, c) {
    apontaRaio(p);
    const { origin: o, direction: d } = raio.ray, x = (c.y - o.y) / d.y;
    return Math.abs(d.y) < 1e-4 || x < 0 ? null : Math.atan2(-(o.z + d.z * x - c.z), o.x + d.x * x - c.x);
  }
  const eixoManivela = m.manivela.position.clone().setY(-1.6), centro = new THREE.Vector3();

  function pega(e, alvo, el) {
    if (e.button || arrasto) return;
    const p = ponto(e);
    toquei();
    let tipo = 'anel';
    if (detalhe) tipo = 'foto';
    else if (alvo?.t === 'manivela') tipo = 'manivela';
    else if (parada === 'orbitarium' || (parada === 'inicio' && alvo?.t === 'gomo')) tipo = 'globo';
    // Quantos radianos vale um pixel: a peça tem que andar colada no dedo, do lado que ele pegou.
    const { dir } = eixos(pose.az, pose.el);
    const onde = alvo?.ponto ?? (tipo === 'globo' ? noCirculo(1, pose.az, 0) : noCirculo(2.7, pose.az, 0));
    const r = prende(Math.hypot(onde.x, onde.z), .7, tipo === 'globo' ? 1.2 : 3), lado = onde.x * dir.x + onde.z * dir.z < 0 ? -1 : 1;
    const prof = Math.max(1, _v.copy(cam.position).sub(onde).dot(dir));
    const polar = tipo === 'manivela' ? eixoManivela : tipo === 'anel' && pose.el > 1.2 ? centro : null;
    arrasto = { id: e.pointerId, tipo, alvo, p0: p, x: p.x, t: e.timeStamp, t0: e.timeStamp, v: 0, andou: false, radPorPx: lado / (pxPorUnidade(prof) * r), polar, ang: polar && anguloNoPlano(p, polar) };
    el.setPointerCapture(e.pointerId);
    const mola = tipo === 'globo' ? globo : anel;
    if (tipo !== 'foto') { mola.alvo = mola.x; mola.v = 0; }
    root.classList.add('pegando'); dica.classList.remove('vista');
  }
  function arrasta(e) {
    if (!arrasto || e.pointerId !== arrasto.id) return false;
    const a = arrasto, p = ponto(e);
    if (!a.andou && Math.hypot(p.x - a.p0.x, p.y - a.p0.y) > 6) {
      a.andou = true; root.setAttribute('data-mexeu', '');
      if (a.tipo === 'anel' && parada === 'corrida' && a.alvo?.i != null && Math.abs(p.x - a.p0.x) > Math.abs(p.y - a.p0.y)) escolheLinha(a.alvo.i);   // a fileira que a mão pegou é a que cresce
    }
    if (a.tipo === 'foto' || !a.andou) { a.x = p.x; a.t = e.timeStamp; if (a.polar) a.ang = anguloNoPlano(p, a.polar); return true; }
    let d = (p.x - a.x) * a.radPorPx;
    if (a.polar) { const n = anguloNoPlano(p, a.polar); d = n == null || a.ang == null ? 0 : volta(n - a.ang); a.ang = n; if (a.tipo === 'manivela') d /= RELACAO; }
    const dt = Math.max(.004, (e.timeStamp - a.t) / 1000), mola = a.tipo === 'globo' ? globo : anel;
    mola.x += d; mola.alvo = mola.x; mola.v = 0;
    a.v = mistura(a.v, prende(d / dt, -9, 9), .4); a.x = p.x; a.t = e.timeStamp;
    acorda();
    return true;
  }
  function larga(e, cancelou) {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const a = arrasto, p = ponto(e);
    arrasto = null; root.classList.remove('pegando'); toquei();
    if (a.tipo === 'foto') {
      if (cancelou) return;
      const dx = p.x - a.p0.x;
      if (a.andou) { if (detalhe?.mundo === 'corrida' && Math.abs(dx) > 40) passaFoto(dx < 0 ? 1 : -1); } else if (!sobreGrande(p)) fechaDetalhe();
      return;
    }
    const mola = a.tipo === 'globo' ? globo : anel, passoMola = a.tipo === 'globo' ? SEXTO : dente();
    const v = e.timeStamp - a.t > 90 || mReduz.matches ? 0 : a.v;
    mola.v = v; mola.alvo = encaixe(mola.x + v * .3, passoMola);    // para onde a inércia levaria, no encaixe mais próximo
    if (mReduz.matches) mola.assenta();
    if (!a.andou && !cancelou) clica(a.alvo);
    acorda();
  }
  const sobreGrande = p => grandes.some(g => g.alvo && Math.abs(p.x - g.ret.x) < g.ret.w / 2 && Math.abs(p.y - g.ret.y) < g.ret.w * (detalhe?.mundo === 'corrida' ? 9 / 32 : .5));

  function clica(alvo) {
    if (!alvo) return;
    const { t: tipo, i, k } = alvo;
    if (tipo === 'manivela') { root.setAttribute('data-mexeu', ''); anel.alvo = encaixe(anel.x - TAU / 8); if (mReduz.matches) anel.assenta(); return acorda(); }
    if (tipo === 'gaveta') return parada !== 'pedidos' && ir('pedidos');
    if (tipo === 'gomo') return parada === 'orbitarium' ? abre('orbitarium', i) : ir('orbitarium');
    if (parada === 'corrida') return tipo === 'placa' ? abre('corrida', i, k) : escolheLinha(i);
    escolheLinha(i); ir('corrida');                          // o anel tocado é a fileira que chega aberta
  }

  palco.addEventListener('pointerdown', e => { if (!semGPU) pega(e, detalhe ? null : mira(ponto(e)), e.target); else if (detalhe && !sobreGrande(ponto(e))) fechaDetalhe(); });
  palco.addEventListener('pointermove', e => {
    if (arrasta(e) || e.pointerType !== 'mouse' || root.classList.contains('sem3d')) return;
    const p = ponto(e);
    if (detalhe) { alvoInclZ = -(p.x / W - .5) * .22; alvoInclX = (p.y / H - .5) * .18; } else { pedeMira = p; if (parada === 'corrida') toquei(); }
    acorda();
  });
  palco.addEventListener('pointerup', e => larga(e, false));
  palco.addEventListener('pointercancel', e => larga(e, true));
  palco.addEventListener('pointerleave', () => { if (!arrasto) { pedeMira = null; sobre = null; dica.classList.remove('vista'); acorda(); } });

  puxador.addEventListener('pointerdown', e => pega(e, { t: 'manivela' }, puxador));
  puxador.addEventListener('pointermove', arrasta);
  puxador.addEventListener('pointerup', e => larga(e, false));
  puxador.addEventListener('pointercancel', e => larga(e, true));
  puxador.addEventListener('pointerenter', () => { sobre = { t: 'manivela' }; acorda(); });
  puxador.addEventListener('pointerleave', () => { if (sobre?.t === 'manivela') { sobre = null; acorda(); } });

  function andaFotos(n) {
    anel.alvo = encaixe(anel.alvo) - n * (Math.abs(n) === 1 ? dente() : passoFoto);
    root.setAttribute('data-mexeu', ''); toquei();
    if (mReduz.matches) assentaTudo();
  }
  const setasAnel = e => {
    const n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: N / 4, PageDown: -N / 4 }[e.key];
    if (n) { e.preventDefault(); e.stopPropagation(); andaFotos(n); }
  };
  regua.addEventListener('keydown', setasAnel); puxador.addEventListener('keydown', setasAnel);
  let naRegua = null;
  const levaRegua = e => {
    const r = regua.getBoundingClientRect(), f = prende((e.clientX - r.left) / r.width, 0, .9999);
    anel.alvo = maisPerto(-Math.floor(f * N / 2) * 2 * passoFoto, anel.x); toquei();
    if (mReduz.matches) assentaTudo();
  };
  regua.addEventListener('pointerdown', e => { if (e.button) return; naRegua = e.pointerId; regua.setPointerCapture(e.pointerId); levaRegua(e); });
  regua.addEventListener('pointermove', e => { if (naRegua === e.pointerId) levaRegua(e); });
  ['pointerup', 'pointercancel'].forEach(n => regua.addEventListener(n, () => { naRegua = null; }));

  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (detalhe) fechaDetalhe(); else if (parada !== 'inicio') { ir('inicio'); itens[0].focus({ preventScroll: true }); } else return; return e.preventDefault(); }
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key], v = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (v && parada === 'corrida' && detalhe?.comp == null) {        // cima e baixo trocam de jogo, no mesmo ponto da volta
      const i = modulo(escolhida + v, nR), naLista = linhas.includes(document.activeElement);
      if (detalhe) abre('corrida', i, detalhe.k); else { escolheLinha(i); if (naLista) linhas[i].focus({ preventScroll: true }); }
      return e.preventDefault();
    }
    if (!d) return;
    if (detalhe?.mundo === 'corrida') passaFoto(d);
    else if (parada === 'corrida') andaFotos(d);
    else if (parada === 'orbitarium' && !detalhe) { globo.alvo = Math.round(globo.alvo / SEXTO - d) * SEXTO; toquei(); if (mReduz.matches) assentaTudo(); }
    else return;
    e.preventDefault();
  });

  /* ── Laço ── */
  function toquei() {
    ultimoToque = performance.now(); autoF = 0;
    if (girando) { girando = false; anel.alvo = encaixe(anel.x); }
    clearTimeout(relogioToque); relogioToque = setTimeout(acorda, 8050);
    acorda();
  }
  const podeGirar = () => !semGPU && !mReduz.matches && !detalhe && !arrasto && !viagem && ['inicio', 'corrida', 'arquivo'].includes(parada)
    && performance.now() - ultimoToque > 8000 && !root.contains(focoVisivel());
  const focoVisivel = () => { const a = document.activeElement; return a && a !== document.body && a.matches(':focus-visible') ? a : null; };

  // Avança o estado. Devolve true enquanto algo ainda se mexe.
  function passo(dt) {
    let vivo = false;
    const segue = (v, alvo, taxa) => { const n = amortece(v, alvo, taxa, dt); if (n !== v) vivo = true; return n; };

    if (viagem) {
      viagem.t = Math.min(1, viagem.t + dt / viagem.dur);
      aplicaViagem(); vivo = true;
      if (viagem.t >= .72) root.setAttribute('data-chegou', '');
      if (viagem.t === 1) viagem = null;
    }
    if (pedeMira && !arrasto && !viagem) {
      const novo = mira(pedeMira);
      if (novo?.t !== sobre?.t || novo?.i !== sobre?.i || novo?.k !== sobre?.k) { sobre = novo; poeDica(); }
      dica.style.transform = `translate(${prende(pedeMira.x + 16, 8, W - dica.offsetWidth - 8)}px, ${prende(pedeMira.y - 40, 8, H - 40)}px)`;
      root.classList.toggle('peca', !!novo);
    }
    pedeMira = null;

    if (!arrasto) { if (anel.anda(dt, naRegua != null ? 11 : 8)) vivo = true; if (globo.anda(dt)) vivo = true; }
    const gira = podeGirar();
    autoF = gira ? Math.min(1, autoF + dt / 1.5) : 0;
    if (gira && !vivoAnel()) { anel.x = anel.alvo = anel.x - 3 * Math.PI / 180 * dt * autoF; girando = true; } else girando = false;

    const reduz = mReduz.matches;
    for (let i = 0; i < nR; i++) foc[i] = segue(foc[i], i === escolhida ? 1 : 0, 9);
    for (let i = 0; i < nR; i++) for (let k = 0; k < N; k++) {
      const q = i * N + k, alvo = parada === 'corrida' && dePe(angFoto(k), i, ergue[q] > 0 ? .01 : -.01) ? 1 : 0;
      if (alvo && esperaPlaca[q] > 0) { esperaPlaca[q] -= dt; vivo = true; }
      else if (ergue[q] !== alvo) { ergue[q] = reduz ? alvo : prende(ergue[q] + (alvo ? dt : -dt) / .42, 0, 1); vivo = true; }
      const naPlaca = sobre?.t === 'placa' && sobre.i === i && (parada === 'corrida' ? sobre.k === k : false);
      realce[q] = segue(realce[q], naPlaca ? 1 : linhaSobre === i ? .6 : 0, 16);
    }
    for (let i = 0; i < nR; i++) sobreAnel[i] = segue(sobreAnel[i], parada !== 'corrida' && (sobre?.t === 'placa' || sobre?.t === 'anel') && sobre.i === i ? 1 : 0, 14);
    for (let i = 0; i < nO; i++) {
      sobreGomo[i] = segue(sobreGomo[i], sobre?.t === 'gomo' && sobre.i === i && !detalhe ? 1 : 0, 14);
      saiGomo[i] = segue(saiGomo[i], detalhe?.mundo === 'orbitarium' && detalhe.i === i ? 1 : 0, 6);
    }
    for (const c in pv) pv[c] = segue(pv[c], previa === c ? 1 : 0, 9);
    sobreManivela = segue(sobreManivela, sobre?.t === 'manivela' ? 1 : 0, 14);
    escalaGlobo = segue(escalaGlobo, parada === 'orbitarium' ? ESCALA_CORPO[corpo] : 1, 7);
    inclX = segue(inclX, detalhe ? alvoInclX : 0, 7); inclZ = segue(inclZ, detalhe ? alvoInclZ : 0, 7);

    grandes.forEach((g, n) => {
      if (g.espera > 0) { g.espera -= dt; vivo = true; }
      else if (g.e !== g.alvo) { g.e = reduz ? g.alvo : prende(g.e + (g.alvo ? dt : -dt) / .65, 0, 1); vivo = true; }
      if (g.giro > 0) { g.giro = Math.max(0, g.giro - dt / .55); vivo = true; }
      if (g.retAlvo && g.alvo) for (const c of ['x', 'y', 'w']) {
        const nv = amortece(g.ret[c], g.retAlvo[c], 9, dt);
        if (Math.abs(nv - g.retAlvo[c]) < .2) g.ret[c] = g.retAlvo[c]; else { g.ret[c] = nv; vivo = true; }
      }
      if (!g.e && !g.alvo) g.ref = null;
    });
    return vivo;
  }
  const vivoAnel = () => anel.v !== 0 || Math.abs(anel.x - anel.alvo) > 1e-6;

  function poeDica() {
    let txt = '';
    if (sobre?.t === 'placa') txt = parada === 'corrida' ? `${RAC[sobre.i].name}, ${t('zonas')[zonaDe(sobre.k)]}` : RAC[sobre.i].name;
    else if (sobre?.t === 'anel') txt = RAC[sobre.i].name;
    else if (sobre?.t === 'gomo' && parada !== 'orbitarium') txt = ORB[sobre.i].name;
    else if (sobre?.t === 'gaveta' && parada !== 'pedidos') txt = t('pedidos');
    else if (sobre?.t === 'manivela' && parada !== 'inicio') txt = t('gire');
    if (txt) dica.textContent = txt;
    dica.classList.toggle('vista', !!txt);
  }

  /* ── Do estado para as peças ── */
  const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _p = new THREE.Vector3();
  const _q = new THREE.Quaternion(), _e = new THREE.Euler(), CIMA = new THREE.Vector3(0, 1, 0);

  // Placa k do anel i. Dobradiça na borda de fora (o pé da foto): a normal vai de "para cima" a "para o visitante".
  function matrizPlaca(i, k, destino, inteira) {
    const f = foc[i] * post.corrida, larg2 = inteira || k % 2 === 0 ? 1 + f : 1 - f;
    const q = i * N + k, s = angFoto(k), lev = suave(ergue[q]), a = lev * DOBRA, c = post.corrida, hv = realce[q];
    const r = m.raioAnel(i), meia = m.larguraAnel * .4;
    const raioPe = mistura(r + meia, bordaFora(i) - .012, c), raioMeio = mistura(r, bordaFora(i) - .012, c);
    const larg = TAU * raioMeio / N * (.88 * larg2 + (larg2 > 1 ? .06 * f : 0)) * (1 + .04 * hv), alto = mistura(meia * 2, altoFoto(i), lev) * (1 + .04 * hv), esp = .02;
    const fora = _p.set(Math.sin(s), 0, Math.cos(s)), cs = Math.cos(a), sn = Math.sin(a);
    _x.set(Math.cos(s), 0, -Math.sin(s));
    _y.copy(CIMA).multiplyScalar(cs).addScaledVector(fora, sn);
    _z.copy(fora).multiplyScalar(cs).addScaledVector(CIMA, -sn);
    const px = fora.x * raioPe, pz = fora.z * raioPe;
    if (larg2 < .04) return destino.makeScale(0, 0, 0);       // engolida pela vizinha que cresceu
    destino.makeBasis(_x, _y, _z);
    _p.set(px, .014, pz).addScaledVector(_z, -alto / 2).addScaledVector(_y, esp / 2 + .03 * hv);
    return destino.scale(_e3.set(larg, esp, alto)).setPosition(_p);
  }
  const _e3 = new THREE.Vector3();

  function aplica() {
    poeCamera();
    const c = post.corrida;
    m.inclinado.rotation.z = post.inclina;
    m.inclinado.updateMatrixWorld(); poeJunta();
    foco.position.set(post.lx, post.ly, post.lz); foco.intensity = forcaFoco * post.lf;

    for (let i = 0; i < nR; i++) {
      const a = m.aneis[i], esc = mistura(1, bordaFora(i) / (m.raioAnel(i) + m.larguraAnel / 2), c);
      const y = mistura(post.anelY + pv.corrida * (nR - 1 - i) * .065, alturaAnel(i), c) + .04 * sobreAnel[i];
      a.position.y = y; a.scale.set(esc, 1, esc); a.rotation.y = anel.x;
      const p = placas[i];
      p.position.y = y;
      for (let k = 0; k < N; k++) {
        const fora = grandes.some(g => g.ref?.mundo === 'corrida' && g.e > .01 && g.ref.i === i && g.ref.k === k);
        matrizPlaca(i, k, _m);
        if (fora) _m.scale(_e3.setScalar(.001));            // está na mão, não no anel
        p.setMatrixAt(k, _m);
      }
      p.instanceMatrix.needsUpdate = true;
    }

    m.globo.rotation.y = globo.x; m.globo.scale.setScalar(escalaGlobo);
    const flor = post.flor + .34 * pv.orbitarium;
    m.gomos.forEach((g, i) => { g.position.x = -(flor * .55 + saiGomo[i] * 1.02 + sobreGomo[i] * .06); g.rotation.z = flor * FLOR_TOMBO * (1 - saiGomo[i]); });
    m.manivela.rotation.y = anel.x * RELACAO; m.manivela.position.y = -1.88 + .02 * sobreManivela;
    gaveta.position.z = post.gaveta + .2 * pv.pedidos + (sobre?.t === 'gaveta' && parada === 'inicio' ? .05 : 0);
    papeis.forEach(p => { p.position.y = -2.09 + .1 * post.gaveta; });
    trilhos.material.opacity = Math.min(1, post.trilhos + pv.arquivo) * .85; trilhos.visible = trilhos.material.opacity > .01; leitos.opacity = trilhos.material.opacity * .5; leitos.visible = trilhos.visible;
    m.raiz.updateMatrixWorld();

    grandes.forEach((g, n) => {
      g.grupo.visible = g.e > 0 && !!g.ref;
      if (!g.grupo.visible) return;
      const { dir, dta, cima } = eixos(pose.az, pose.el), corridaE = g.ref.mundo === 'corrida', e = suave(g.e);
      // Destino: um plano entre a câmera e a peça mais próxima (a maquete cabe num raio de ~3,1).
      const prof = Math.max(1.6, (pose.d - 3.1) * .8), u = 1 / pxPorUnidade(prof);
      const ate = cam.position.clone().addScaledVector(dir, -prof - n * .02).addScaledVector(dta, (g.ret.x - W / 2) * u).addScaledVector(cima, (H / 2 - g.ret.y) * u);
      const qAte = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(dta, dir, cima.clone().negate()));
      _e.set(inclX, 0, inclZ + g.sentido * TAU * suave(g.giro)); qAte.multiply(_q.setFromEuler(_e));
      // Origem: a placa no anel, ou o gomo de onde o planeta sai.
      const de = new THREE.Vector3(), qDe = new THREE.Quaternion(), sDe = new THREE.Vector3();
      if (corridaE) { matrizPlaca(g.ref.i, g.ref.k, _m, true); _m.premultiply(placas[g.ref.i].matrixWorld).decompose(de, qDe, sDe); }
      else { de.copy(ancoraGomo(g.ref.i)); qDe.copy(qAte); sDe.setScalar(.35); }
      g.grupo.position.lerpVectors(de, ate, e).addScaledVector(cima, .22 * Math.sin(Math.PI * e));
      g.grupo.quaternion.slerpQuaternions(qDe, qAte, e);
      g.grupo.scale.setScalar(mistura(sDe.x, g.ret.w * u, e));
      const saturno = !corridaE && corpo === 4;
      g.placa.visible = corridaE; g.disco.visible = !corridaE; g.aro.visible = saturno;
      const disco = saturno ? .58 : 1;
      g.disco.scale.set(disco, .02, disco);
    });
  }
  const ancoraGomo = i => m.gomos[i].localToWorld(new THREE.Vector3(-.82, .57, 0));

  /* ── Etiquetas presas às peças ── */
  const poe = (el, x, y, resto = '') => { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${resto}`; };
  let wPista = null, chaveLarg = '', larguras = [];
  function etiquetas(dt) {
    let vivo = false;
    if (parada === 'inicio') {
      const p = projeta(m.manivela.localToWorld(new THREE.Vector3(.5, .18, 0)));
      poe(puxador, p.x, p.y, 'translate(-50%, -50%)');
    }
    const k = modulo(Math.round(-anel.x / passoFoto), N), z = N / 4;
    for (const el of [regua, puxador]) {
      if (el.dataset.k === `${k}${lingua}${N}`) continue;
      el.dataset.k = `${k}${lingua}${N}`;
      el.setAttribute('aria-valuemax', N); el.setAttribute('aria-valuenow', k + 1); el.setAttribute('aria-valuetext', t('foto')(t('zonas')[zonaDe(k)], k % z + 1, z));
    }
    if (parada === 'corrida') {
      const [a, b] = setorVisivel(retangulo('corrida')), w = modulo(-anel.x / passoFoto, N) * 40 / N;
      if (w !== wPista) pista.anel(wPista = w);                // arrastou o anel, o ponto anda no traçado
      const chave = `${W}${escolhida}${document.fonts?.status}`;
      if (chave !== chaveLarg) { chaveLarg = chave; larguras = linhas.map(l => l.offsetWidth); }
      linhas.forEach((el, i) => {
        const v = noCirculo(bordaFora(i), modo === 'estreito' ? 0 : Math.min(a, -limite(i) - passoFoto * .92 * foc[i]), m.aneis[i].position.y + (modo === 'estreito' ? .01 : altoFoto(i) * .5));
        const p = projeta(m.inclinado.localToWorld(v));
        if (modo === 'estreito') poe(el, 6, p.y, 'translateY(-100%)'); else poe(el, Math.max(p.x - 10, PAINEL() + 6 + larguras[i]), p.y, 'translate(-100%, -50%)');
      });
      const larg = (b - a) / TAU, ini = modulo(-anel.x / TAU + .5 / N + a / TAU, 1);
      janelas.forEach((j, n) => { j.style.width = `${larg * 100}%`; j.style.left = `${(ini - n) * 100}%`; });
    }
    if (parada === 'orbitarium' && !detalhe) vivo = poeNomes(dt);
    if (parada === 'arquivo') {
      const s = Math.PI * .75, pts = Array.from({ length: VAZIOS }, (_, j) => projeta(m.inclinado.localToWorld(noCirculo(m.raioAnel(nR + j), s, 0))));
      const fim = projeta(m.inclinado.localToWorld(noCirculo(m.raioAnel(nR + VAZIOS) + .12, s, 0)));
      const x = Math.min(fim.x, W - proximo.offsetWidth - 8);
      poe(proximo, x, fim.y, 'translateY(-100%)');
      pts.forEach((p, j) => fiosTrilho[j](fim.x, fim.y, p.x, p.y));
    }
    quadros.forEach((q, n) => {
      const g = grandes[n], corridaE = g.ref?.mundo === 'corrida';
      q.classList.toggle('visto', !!g.alvo && g.e > .85);
      if (!g.ref) return;
      q.classList.toggle('redondo', !corridaE);
      q.style.width = `${g.ret.w}px`; q.style.height = `${g.ret.w * (corridaE ? 9 / 16 : 1)}px`;
      poe(q, g.ret.x, g.ret.y, 'translate(-50%, -50%)');
    });
    return vivo;
  }
  // Nomes dos gomos: três de cada lado (ou em cima e embaixo, no celular), sem cruzar as linhas.
  function poeNomes(dt) {
    const anc = nomes.map((_, i) => ({ i, ...projeta(ancoraGomo(i)) })), meio = nO / 2;
    let vivo = false;
    const vai = (i, x, y, ladoX, ladoY) => {
      const l = lugarNome[i] ??= { x, y };
      const f = 1 - Math.exp(-13 * dt);
      l.x += (x - l.x) * f; l.y += (y - l.y) * f;
      if (Math.hypot(x - l.x, y - l.y) > .3) vivo = true; else { l.x = x; l.y = y; }
      poe(nomes[i], l.x, l.y, `translate(${ladoX}%, ${ladoY}%)`);
      const p = anc.find(q => q.i === i);
      fiosGomo[i](l.x, l.y, p.x, p.y);
    };
    if (modo === 'estreito') {
      const porY = [...anc].sort((a, b) => a.y - b.y);
      [[porY.slice(0, meio), TOPO() + 66, -100], [porY.slice(meio), H - FITA() - 60 - 66, 0]].forEach(([g, y, lado]) =>
        g.sort((a, b) => a.x - b.x).forEach((p, j) => vai(p.i, W * (j + .5) / meio, y, -50, lado)));
      return vivo;
    }
    const porX = [...anc].sort((a, b) => a.x - b.x), { dta } = eixos(pose.az, pose.el);
    const maior = Math.max(...nomes.map(n => n.offsetWidth)) + 14;
    const esq = Math.max(maior, projeta(dta.clone().multiplyScalar(-1.62)).x - 44), dir = Math.min(W - maior, projeta(dta.clone().multiplyScalar(1.62)).x + 44);
    [[porX.slice(0, meio), esq, -100], [porX.slice(meio), dir, 0]].forEach(([g, x, lado]) => {
      g.sort((a, b) => a.y - b.y);
      const ys = espalha(g.map(p => p.y), 56, TOPO() + 40, H - 120);
      g.forEach((p, j) => vai(p.i, x, ys[j], lado, -50));
    });
    return vivo;
  }

  /* ── Render e ciclo de vida ── */
  let semGPU = !temGPU(), renderer = null;
  if (!semGPU) try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    palco.append(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); perdido = true; cancelAnimationFrame(raf); raf = 0; semImagem3D(true); });
    renderer.domElement.addEventListener('webglcontextrestored', () => { perdido = false; semImagem3D(false); acorda(); });
  } catch { semGPU = true; renderer = null; }

  function semImagem3D(sim) {
    root.classList.toggle('sem3d', sim); imagem.hidden = !sim;
    if (sim) imagem.src = new URL(`../img/mesa-${W < 640 ? 390 : 1440}.webp`, import.meta.url).href;
    if (perdido) acordaSemRender();
  }
  imagem.addEventListener('error', () => { imagem.hidden = true; });
  const acordaSemRender = () => { assentaTudo(); aplica(); etiquetas(0); };

  function quadro(agora) {
    raf = 0;
    const dt = prende((agora - antes) / 1000, 0, .05); antes = agora;
    const mexe = passo(dt);
    aplica();
    if (renderer && !perdido) renderer.render(cena, cam);
    const etq = etiquetas(dt);
    vivoReal = mexe || etq; sujo = false;
    if (!vivoReal) espera.splice(0).forEach(ok => ok());
    if ((vivoReal || girando || arrasto) && visivel && !document.hidden) raf = requestAnimationFrame(quadro);
  }
  function acorda() {
    sujo = true;
    if (raf || !pose || !visivel || document.hidden) return;
    antes = performance.now(); raf = requestAnimationFrame(quadro);
  }

  function mede() {
    const w = root.clientWidth, a = root.clientHeight;
    if (!w || !a || (w === W && a === H)) return;
    W = w; H = a;
    const novo = W < 640 ? 'estreito' : W >= 900 || W / H > 1.3 ? 'largo' : 'medio';
    if (novo !== modo) {
      const fr = N ? -anel.alvo / TAU : 1 / 8;                 // fração da volta: vale para 40 ou 20 fotos
      modo = novo; root.dataset.modo = novo;
      med = MEDIDA[novo];
      montaPlacas(40);
      anel.alvo = Math.round(-fr * N / 2) * 2 * passoFoto; anel.assenta();
      grandes.forEach(g => { if (g.ref && detalhe) g.ref.k = detalhe.k; });
    }
    renderer?.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer?.setSize(W, H, false);
    cam.aspect = W / H; cam.updateProjectionMatrix();
    root.style.setProperty('--painel', `${PAINEL()}px`); root.style.setProperty('--faixa', `${FAIXA()}px`);
    setor = setorVisivel(retangulo('corrida'))[1];
    if (parada === 'corrida') for (let i = 0; i < nR; i++) for (let k = 0; k < N; k++) ergue[i * N + k] = dePe(angFoto(k), i) ? 1 : 0;
    if (detalhe) montaFicha(), poeQuadros(true);
    if (viagem) { viagem.para = poseDe(parada); viagem.pPara = posturaDe(parada); } else { pose = poseDe(parada); post = posturaDe(parada); }
    fios.setAttribute('viewBox', `0 0 ${W} ${H}`);
    lugarNome.fill(null);
    poePlaquinha(); acorda();
  }

  root.dataset.parada = 'inicio'; root.setAttribute('data-chegou', '');
  corpos.firstChild.setAttribute('aria-pressed', 'true');
  traduz();
  mede();
  if (semGPU) semImagem3D(true);
  new ResizeObserver(mede).observe(root);
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; if (visivel) acorda(); else { cancelAnimationFrame(raf); raf = 0; } }).observe(root);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else acorda(); });
  document.fonts?.ready.then(() => { poePlaquinha(); acorda(); });

  root._esq = {
    ir,
    estado() {
      const ret = retangulo(parada), px = pontosDe(parada, ret).map(projeta), xs = px.map(p => p.x), ys = px.map(p => p.y), r = Math.round;
      return {
        parada, modo, escolhida: RAC[escolhida].k, detalhe: detalhe && { ...detalhe, quem: quem(detalhe)[detalhe.i].k }, corpo: t('corpos')[corpo], lingua, semGPU, perdido,
        viajando: !!viagem, mexendo: vivoReal, girando, fotoDaFrente: fotoDaFrente(), zona: t('zonas')[zonaDe(fotoDaFrente())], fotosPorAnel: N, erguidas: ergue.reduce((s, v) => s + (v > .99), 0),
        camera: { ...pose }, postura: { ...post },
        // o que se quis enquadrar e onde a peça caiu de verdade (px): devem coincidir num dos dois eixos
        quadro: { pedido: Object.fromEntries(Object.entries(ret).map(([c, v]) => [c, r(v)])), medido: { e: r(Math.min(...xs)), d: r(Math.max(...xs)), t: r(Math.min(...ys)), b: r(Math.max(...ys)) } }
      };
    }
  };
}
