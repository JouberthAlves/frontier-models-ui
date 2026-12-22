// "Cada um inventou uma pista": os 7 traçados reais na mesma escala. Peça aprovada pelo dono do site.
// O escolhido ganha contorno e se enche com uma foto do próprio jogo; o ponto percorre a volta.
//   const p = criaPista({ escolhido: 'astram', aoEscolher(k) {} });  onde.append(p.el)
//   p.escolhe(k)   troca de pista (a forma se transforma)
//   p.anel(w)      prende o ponto à posição do anel (0 a 40, como as fotos do anel); sem chamar, ele anda sozinho
//   p.solta()      volta a andar sozinho
const NS = 'http://www.w3.org/2000/svg', VX = 1380, VY = 1190, N = 240, METROS_POR_S = 190;
const FUNDO = { fable: 's4', neon: 's4' }; // onde a praia quase não tem mar, a falésia
const calmo = matchMedia('(prefers-reduced-motion: reduce)');
let serie = 0;

const svg = (tag, attrs = {}, ...filhos) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  e.append(...filhos);
  return e;
};
const caminho = pts => `M${pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`;
const mod = (a, n) => ((a % n) + n) % n;

export const TRACADOS = FM.racing.map(r => {
  const xs = r.p.map(p => p[0]), zs = r.p.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const pts = r.p.map(p => [p[0] - cx + VX / 2, p[1] - cz + VY / 2]);
  const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % N]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  // Todas no mesmo giro, para a forma não se torcer na troca; `sentido` guarda o da corrida.
  const sentido = area > 0 ? 1 : -1;
  return { ...r, pts: sentido > 0 ? pts : pts.slice().reverse(), sentido };
});

export function criaPista({ escolhido = 'astrap', aoEscolher, foto = k => `img/pista-${k}.webp` } = {}) {
  const id = `pista-real-${++serie}`;
  const recorte = svg('path'), contorno = svg('path', { class: 'contorno' }), rastro = svg('path', { class: 'rastro' });
  const ponto = svg('circle', { class: 'ponto', r: 21 }), imagens = svg('g', { 'clip-path': `url(#${id})` });
  const finas = svg('g', { class: 'finas' }), toques = svg('g', { class: 'toques' }), linhas = {};
  for (const r of TRACADOS) {
    const d = caminho(r.pts), toque = svg('path', { d });
    finas.append(linhas[r.k] = svg('path', { d }));
    toque.addEventListener('click', () => { if (r !== atual) { escolhe(r.k); aoEscolher?.(r.k); } });
    toque.addEventListener('pointerenter', () => linhas[r.k].classList.add('perto'));
    toque.addEventListener('pointerleave', () => linhas[r.k].classList.remove('perto'));
    toques.append(toque);
  }
  const el = svg('svg', { class: 'pista-real', viewBox: `0 0 ${VX} ${VY}`, role: 'img' },
    svg('clipPath', { id }, recorte), imagens, finas, contorno, rastro, ponto, toques);

  let atual, forma, de, para, salto = 0, t = 1, i = 0, preso = null, quadro = 0, antes = 0, visivel = false, vez = 0;

  // Começa a lista no ponto que deixa as duas formas mais próximas: a troca fica curta.
  function alinha(pts) {
    let menor = Infinity; salto = 0;
    if (forma) for (let s = 0; s < N; s += 2) {
      let soma = 0;
      for (let j = 0; j < N; j += 6) { const a = pts[(j + s) % N]; soma += (a[0] - forma[j][0]) ** 2 + (a[1] - forma[j][1]) ** 2; }
      if (soma < menor) { menor = soma; salto = s; }
    }
    return pts.map((_, j) => pts[(j + salto) % N]);
  }
  // Fração da volta (sentido da corrida) → índice na lista alinhada.
  const indice = u => mod((atual.sentido > 0 ? u * N : N - 1 - u * N) - salto, N);
  const em = u => { const w = mod(u, N), a = Math.floor(w), f = w - a, p = forma[a], q = forma[(a + 1) % N]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; };

  function pinta() {
    const [x, y] = em(i), cauda = [];
    ponto.setAttribute('cx', x.toFixed(1)); ponto.setAttribute('cy', y.toFixed(1));
    for (let j = 0; j <= 20; j++) cauda.push(em(i - atual.sentido * j).map(c => c.toFixed(1)).join(' '));
    rastro.setAttribute('d', `M${cauda.join('L')}`);
  }
  function pintaForma() { const d = caminho(forma); recorte.setAttribute('d', d); contorno.setAttribute('d', d); }

  function passo(agora) {
    const dt = Math.min(.05, Math.max(.001, (agora - antes) / 1000)); antes = agora;
    if (t < 1) {
      t = Math.min(1, t + dt / .75);
      const k = 1 - (1 - t) ** 4;
      forma = de.map((p, j) => [p[0] + (para[j][0] - p[0]) * k, p[1] + (para[j][1] - p[1]) * k]);
      pintaForma();
    }
    if (preso === null) i += atual.sentido * dt * METROS_POR_S * N / atual.len;
    else i = indice(fracao(preso));
    pinta();
    quadro = visivel && (t < 1 || (preso === null && !calmo.matches)) ? requestAnimationFrame(passo) : 0;
  }
  const liga = () => { if (visivel && !quadro) { antes = performance.now(); quadro = requestAnimationFrame(passo); } };
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; liga(); }).observe(el);

  // Posição no anel (0 a 40, sincronizado por zona) → fração da volta deste modelo.
  function fracao(w) {
    const u = atual.u, k = u.length, a = Math.floor(mod(w, k)), f = mod(w, k) - a;
    let d = u[(a + 1) % k] - u[a];
    if (d < -.5) d += 1; else if (d > .5) d -= 1;
    return mod(u[a] + d * f, 1);
  }

  async function enche(k) {
    const minha = ++vez, im = new Image();
    im.src = foto(k, FUNDO[k] || 's3');
    try { await im.decode(); } catch { return; }
    if (minha !== vez) return;
    const nova = svg('image', { href: im.src, width: VX, height: VY, preserveAspectRatio: 'xMidYMid slice' });
    imagens.append(nova);
    setTimeout(() => { while (nova.previousSibling) nova.previousSibling.remove(); }, calmo.matches ? 0 : 420);
  }

  function escolhe(k) {
    if (atual?.k === k) return;
    if (atual) linhas[atual.k].classList.remove('escolhida');
    const primeira = !atual;
    atual = TRACADOS.find(r => r.k === k);
    linhas[k].classList.add('escolhida');
    para = alinha(atual.pts);
    if (primeira || calmo.matches) { forma = para; t = 1; pintaForma(); } else { de = forma; t = 0; }
    if (preso !== null) i = indice(fracao(preso));
    pinta();
    el.setAttribute('aria-label', `Os sete traçados sobrepostos, na mesma escala. Em destaque: ${atual.track}, de ${atual.name}, ${(atual.len / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} km.`);
    enche(k);
    liga();
  }
  escolhe(escolhido);

  return {
    el, escolhe,
    anel(w) { preso = w; if (t >= 1) { i = indice(fracao(w)); pinta(); } else liga(); },
    solta() { preso = null; liga(); },
    get atual() { return atual; }
  };
}
