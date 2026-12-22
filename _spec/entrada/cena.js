// O planetário em versão enxuta, com as imagens reais, só para julgar a entrada.
import * as THREE from 'three';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t;
const suave = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
export const RAIO0 = 1.42, LARGO = .17, VAO = .035, FORA = RAIO0 + 7 * LARGO + 6 * VAO;   // borda de fora do 7º anel
const FOV = 62, TAN = Math.tan(FOV / 2 * Math.PI / 180);

export async function criaCena(canvas, aoCarregar) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const cena = new THREE.Scene(); cena.background = new THREE.Color(0x0b1014);
  const cam = new THREE.PerspectiveCamera(FOV, 1, .05, 60);
  const carrega = src => new Promise(ok => new THREE.TextureLoader().load(src, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; aoCarregar?.(); ok(t); }, undefined, () => ok(null)));
  const FM = window.FM;
  const [terras, voltas] = await Promise.all([
    Promise.all(FM.orbit.map(o => carrega(`img/earth-${o.k}.webp`))),
    Promise.all(FM.racing.map(o => carrega(`img/lap-${o.k}.webp`))),
  ]);

  const aco = new THREE.MeshStandardMaterial({ color: 0x23292f, roughness: .6, metalness: .35 });
  const maquete = new THREE.Group(), plano = new THREE.Group(), globo = new THREE.Group();
  cena.add(maquete); maquete.add(plano); plano.add(globo);

  // Globo: cada gomo recebe a Terra do seu autor, projetada de frente.
  terras.forEach((tex, i) => {
    const g = new THREE.SphereGeometry(1, 16, 40, -Math.PI / 6 + .015, Math.PI / 3 - .03), p = g.attributes.position, uv = g.attributes.uv;
    for (let k = 0; k < p.count; k++) uv.setXY(k, .5 + .4 * p.getZ(k), .5 + .4 * p.getY(k));   // meio do gomo em -x
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: .7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .35 }));
    m.rotation.y = i / 6 * TAU; globo.add(m);
  });
  globo.add(new THREE.Mesh(new THREE.SphereGeometry(.985, 40, 24), new THREE.MeshBasicMaterial({ color: 0x0b0e11 })));
  plano.add(new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, 3, 14), aco));

  // Anéis: 40 fotos da volta em cada um.
  voltas.forEach((tex, i) => {
    const r0 = RAIO0 + i * (LARGO + VAO), r1 = r0 + LARGO, pos = [], uv = [], idx = [];
    for (let k = 0; k < 40; k++) {
      const c = k % 5, l = Math.floor(k / 5), n = 4;
      for (let s = 0; s <= n; s++) {
        const a = (k + .06 + .88 * s / n) / 40 * TAU, u = (c + s / n) / 5;
        pos.push(Math.cos(a) * r0, .012, Math.sin(a) * r0, Math.cos(a) * r1, .012, Math.sin(a) * r1);
        uv.push(u, 1 - l / 8 - .012, u, 1 - (l + 1) / 8 + .012);
        if (s < n) { const b = (k * (n + 1) + s) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const fotos = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, color: 0xe8dcc8 }));
    const bandeja = new THREE.Mesh(new THREE.RingGeometry(r0 - .008, r1 + .008, 128), aco.clone()); bandeja.material.side = THREE.DoubleSide; bandeja.rotation.x = -Math.PI / 2;
    const a = new THREE.Group(); a.add(bandeja, fotos); a.userData.fotos = fotos; plano.add(a);
    globo.userData[`anel${i}`] = a;
  });
  const aneis = voltas.map((_, i) => globo.userData[`anel${i}`]);
  const pe = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, .24, 60), aco); pe.position.y = -1.95;
  const coluna = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, .9, 20), aco); coluna.position.y = -1.5;
  maquete.add(pe, coluna);

  // Sala: só a cúpula por dentro. O chão é uma peça trocável (chao-*.js).
  const cupula = new THREE.Mesh(new THREE.SphereGeometry(9.2, 48, 24, 0, TAU, 0, Math.PI / 2 + .24), new THREE.MeshStandardMaterial({ color: 0x33404b, roughness: 1, side: THREE.BackSide })); cena.add(cupula);
  const emendas = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(9.1, 18, 7, 0, TAU, 0, Math.PI / 2)), new THREE.LineBasicMaterial({ color: 0x4a5863, transparent: true, opacity: .25 })); cena.add(emendas);

  // O que o projetor joga na cúpula: a faixa das voltas e a Terra.
  const projecao = new THREE.Group(); cena.add(projecao); const faixa = [];
  voltas.forEach((tex, i) => {
    const alto = .41, y = 2.51 - i * .435;
    const fim = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    // 40 quadros em volta da sala, um por quadro da folha.
    const pp = [], uu = [], ii = [];
    // Só o meio de cada foto (59% da altura): a fileira é baixa e assim a proporção não estica.
    for (let k = 0; k < 40; k++) { const c = k % 5, l = Math.floor(k / 5), a0 = (k + .02) / 40 * TAU, a1 = (k + .98) / 40 * TAU, b = pp.length / 3;
      for (const [a, u] of [[a0, 1], [a1, 0]]) for (const h of [0, 1]) { pp.push(Math.sin(a) * 8.3, y + h * alto, -Math.cos(a) * 8.3); uu.push((c + (1 - u)) / 5, 1 - (l + 1 - (.19 + h * .585)) / 8); }
      ii.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2)); gg.setIndex(ii);
    projecao.add(new THREE.Mesh(gg, fim)); faixa.push(fim);
  });
  const matTerra = new THREE.MeshBasicMaterial({ map: terras[3], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const gT = new THREE.CircleGeometry(1, 64); { const u = gT.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, .5 + (u.getX(k) - .5) * .8, .5 + (u.getY(k) - .5) * .8); }
  const terra = new THREE.Mesh(gT, matTerra); terra.position.set(0, 4.95, -4.2); terra.scale.setScalar(2.85); terra.lookAt(0, .2, 4.2); projecao.add(terra);

  // Três luzes separadas: o dia que entra pelo teto aberto, a lâmpada quente do projetor e um resto de luz para nada sumir.
  const ceu = new THREE.HemisphereLight(0xdfe8ee, 0x3a424a, 1), dia = new THREE.DirectionalLight(0xe8eef2, 1), lampada = new THREE.PointLight(0xf0dcb8, 12, 14, 1.6);
  dia.position.set(.6, 10, 1.2); lampada.position.set(.4, 2.4, 1.6); cena.add(ceu, dia, lampada);

  const CHAO = -2.08, ctx = { THREE, cena, cam, renderer: r, maquete, plano, aneis, projecao, cupula, jogos: FM.racing, autores: FM.orbit, y: CHAO, raio: 9.2, pe: 1.3, foraDoAnel: FORA };
  const chaos = {}; let chao = null;
  async function poeChao(nome) {
    chaos[nome] ??= await (await import(`./chao-${nome}.js`)).cria(ctx);
    for (const k in chaos) chaos[k].grupo.visible = false;
    chao = chaos[nome]; chao.grupo.visible = true; if (!chao.grupo.parent) cena.add(chao.grupo); chao.tamanho?.(W, H);
  }
  const raio = new THREE.Raycaster(), plChao = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CHAO), alvoChao = new THREE.Vector3();

  let W = 1, H = 1, aspecto = 1;
  // Altura da câmera para o 7º anel ocupar `px` de raio na tela.
  const altura = px => FORA * H / 2 / (px * TAN);
  // e: 0 = de cima, encaixada no desenho da chapa · 1 = sentado. sobe: recuo para mostrar a sala.
  // fora: luz do dia pelo teto aberto. lamp: projetor. piso: luz do chão. projeta: o que aparece na cúpula. (0 a 1)
  function poe({ e = 1, sobe = 0, fora = 0, lamp = 1, piso = 1, projeta = 1, raioPx = H * .4, giro = 0, t = 0, dt = 0 }) {
    // Lugar do visitante: atrás e um pouco acima, para a maquete aparecer inteira e sobrar chão na frente dela.
    const k = suave(e), h0 = mix(altura(raioPx), Math.max(11.5, 8.6 / Math.min(1, aspecto * .9)), suave(sobe));
    const el = mix(Math.PI / 2 - .0005, aspecto < 1 ? .13 : .105, k), d = mix(h0, aspecto < 1 ? 8 : 6.3, k);
    cam.position.set(0, Math.sin(el) * d + mix(0, .02, k), Math.cos(el) * d);
    cam.up.set(0, 1, 0);
    cam.lookAt(0, mix(0, aspecto < 1 ? .95 : .72, k), 0);
    plano.rotation.z = -.24 * k; plano.rotation.x = .2 * k;
    aneis.forEach((a, i) => { a.rotation.y = giro * (1 + i * .03); }); globo.rotation.y = giro * .6 - .5;
    const clara = Math.min(1, Math.max(lamp, fora * .85));
    ceu.intensity = .1 + .55 * fora + .32 * lamp; dia.intensity = 1.5 * fora; lampada.intensity = 26 * mix(1.6, 1, k) * lamp;
    aneis.forEach(a => a.userData.fotos.material.color.setRGB(.91, .86, .78).multiplyScalar(mix(.09, 1, clara)));
    globo.children.forEach(m => { if (m.material.emissiveIntensity !== undefined) m.material.emissiveIntensity = mix(.03, .35, clara); });
    emendas.material.opacity = .25 * Math.max(.25, lamp);
    // As fileiras acendem de baixo para cima e a Terra vem por último.
    faixa.forEach((m, i) => { m.opacity = Math.max(0, Math.min(1, projeta * 2.6 - (6 - i) * .24)) * .8; });
    const tk = Math.max(0, Math.min(1, projeta * 2 - 1));
    matTerra.opacity = tk; terra.scale.setScalar(2.2 * mix(.9, 1, suave(tk)));
    terra.position.x = aspecto < 1 ? 1.85 : 0; terra.position.y = aspecto < 1 ? 5.6 : 4.75; terra.lookAt(0, .2, 4.2);
    chao?.poe({ luz: piso, fora, lamp, projeta, giro, t, dt, e: k });
  }
  return {
    poe, tamanho(w, h) { W = w; H = h; aspecto = w / h; chao?.tamanho?.(w, h); r.setSize(w, h, false); cam.aspect = aspecto; cam.updateProjectionMatrix(); },
    pinta() { chao?.antes?.(); r.render(cena, cam); }, aquece() { r.compile(cena, cam); }, poeChao,
    // x, y de -1 a 1 na tela → ponto no chão, para a peça que quiser reagir ao toque
    toca(x, y, clique) { raio.setFromCamera({ x, y }, cam); if (raio.ray.intersectPlane(plChao, alvoChao)) chao?.toca?.(alvoChao.x, alvoChao.z, clique); }
  };
}
export { suave, mix };
