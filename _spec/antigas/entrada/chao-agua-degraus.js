// Água com degraus: um poço redondo e escuro, com a maquete de pé dentro dele, e a pedra subindo em degraus baixos da água até a parede.
// Cada degrau esconde uma linha de luz sob a borda; a água devolve a linha, as fotos e o planeta.
const NIVEL = -1.02, ONDAS = 6, DURA = 2.8;
// Degraus, de dentro para fora: raio da frente, topo em relação à água, força da luz. Os dois primeiros ficam submersos.
const DEGRAUS = [[5.5, -.55, 0], [6.55, -.2, 0], [7.45, .18, 1], [8.05, .5, .7]];
const N = DEGRAUS.length, BEIRA = 2, FUNDO = 9.08, ALTO = .9;      // BEIRA: o primeiro degrau fora da água; ALTO: fim do rodapé, atrás das fotos
const ABA = .055, LABIO = .034, CHANFRO = .01, RECUO = .018;
const RAIO = DEGRAUS[BEIRA][0], FUNDURA = .81;                      // FUNDURA: da água ao tampo do pé da maquete

// Ruído que se repete sem emenda, para o grão da pedra e a luz desigual.
function ruido(THREE) {
  const L = 256, h = new Float32Array(L * L), px = new Uint8Array(L * L);
  for (let o = 0, n = 6, forca = .5; o < 5; o++, n *= 2, forca *= .5) {
    const v = Float32Array.from({ length: n * n }, (_, i) => { const s = Math.sin(i * 127.1 + o * 311.7) * 43758.5; return s - Math.floor(s); });
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
      const fx = x / L * n, fy = y / L * n, x0 = fx | 0, y0 = fy | 0, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      let a = fx - x0, b = fy - y0; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b);
      h[y * L + x] += forca * ((v[y0 * n + x0] * (1 - a) + v[y0 * n + x1] * a) * (1 - b) + (v[y1 * n + x0] * (1 - a) + v[y1 * n + x1] * a) * b);
    }
  }
  h.forEach((v, i) => { px[i] = v * 255; });
  const t = new THREE.DataTexture(px, L, L, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const COMUM = /* glsl */`
  uniform float uFora, uLamp;
  varying vec3 vP;
  const vec3 QUENTE = vec3(.871, .716, .479);`;

const VERT_PEDRA = /* glsl */`
  attribute vec3 linha;                                  // até a linha de luz: para fora, para cima, qual
  uniform float uForca[${N + 1}], uToque[${N + 1}]; uniform vec2 uDedo;
  varying vec3 vP; varying vec2 vPerfil, vLinha; varying float vForca; flat varying float vQual;
  void main() {
    int k = int(linha.z + .5); vec2 eixo = normalize(position.xz);
    vP = position; vPerfil = vec2(dot(normal.xz, eixo), normal.y); vLinha = linha.xy; vQual = linha.z;
    vForca = uForca[k] * (1. + uToque[k] * smoothstep(.8, 1., dot(eixo, uDedo)));
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
  }`;

const PEDRA = /* glsl */`${COMUM}
  uniform float uProjeta; uniform sampler2D uRuido;
  varying vec2 vPerfil, vLinha; varying float vForca; flat varying float vQual;
  const vec3 LARANJA = vec3(.807, .175, .023);
  float junta(float d, float meia) { float f = fwidth(d) + .0001; return (1. - smoothstep(meia - f, meia + f, abs(d))) * min(1., meia * 2.5 / f); }
  float dobra(float x) { return fract(x + .5) - .5; }
  void main() {
    float r = length(vP.xz), ang = atan(vP.z, vP.x) / 6.2831853, plano = step(.5, vPerfil.y), seco = vP.y - (${NIVEL.toFixed(2)});
    // seis cortes da chapa e, entre eles, lajes compridas que desencontram de um degrau para o outro
    float gomo = fract(ang + 1. / 12.) * 6., corte = r * dobra(gomo) * 1.0472;
    float n = 2. + mod(vQual, 2.), laje = r * dobra(gomo * n) * 1.0472 / n;
    float anelPiso = min(abs(r - 2.84), abs(r - 4.2));
    float risco = max(max(junta(corte, .014), .7 * junta(laje, .005)), junta(anelPiso, .012) * step(vP.y, -2.));
    float tom = fract(sin(floor(gomo * n) * 12.99 + vQual * 78.2 + step(2.84, r) + step(4.2, r)) * 437.58);
    vec2 q = plano > .5 ? vP.xz : vec2(ang * 50., vP.y);
    float grao = texture2D(uRuido, q * .9).r * .5 + texture2D(uRuido, q * .17 + tom).r * .5;
    vec3 pedra = vec3(.057, .054, .05) * (.72 + tom * .4) * mix(grao * 1.9 - .05, .5 + grao, plano) * (1. - risco * .75);
    pedra *= mix(1., .55, (1. - smoothstep(.02, .06, seco)) * step(0., seco));      // molhada rente à água

    // dia: vem de cima, com sombra da maquete e nos cantos
    float canto = 1. - .6 * exp(-max(vLinha.x, 0.) / .13) * plano, sombra = mix(1., .35 + .65 * smoothstep(1.6, 3.7, r), plano);
    vec3 luz = vec3(.8, .95, 1.1) * uFora * (.3 + 1.8 * max(vPerfil.y, 0.)) * sombra * canto + vec3(.02);
    // resto de luz da sala, neutro, para o quente ficar só nas linhas; as fotos clareiam o alto do rodapé
    luz += vec3(.7, .78, .8) * (uLamp * (.05 + .06 * max(vPerfil.y, 0.)) + uProjeta * .22 * smoothstep(.45, .88, seco)) * canto;
    // a linha sob a borda, mais fraca perto dos cortes e nunca igual ao longo do arco
    float desigual = (.3 + 1.4 * texture2D(uRuido, vec2(ang * 2., vQual * .19 + .1)).r) * (1. - .55 * exp(-corte * corte / .35));
    float longe = dot(vLinha, vLinha), lava = max(dot(vPerfil, vLinha), 0.) / (longe + .0003) * (.06 + .94 * exp(-longe / .002));
    luz += QUENTE * vForca * desigual * lava / (1. + lava * .02) * 1.15;
    vec3 cor = pedra * luz;
    // uma marca pequena onde cada corte chega na água
    float marca = junta(corte, .03) * step(${(RAIO - ABA - .001).toFixed(3)}, r) * step(r, ${(RAIO - ABA + .001).toFixed(3)}) * step(${(DEGRAUS[BEIRA][1] - LABIO + .001).toFixed(3)}, seco);
    cor = mix(cor, LARANJA * (.012 + .3 * uFora + .5 * uProjeta), marca);
    // a água engole a luz no caminho até o olho
    float caminho = length(cameraPosition - vP) * max(-seco, 0.) / max(cameraPosition.y - vP.y, .01);
    gl_FragColor = vec4(cor * exp(-caminho * 1.9), 1.);
    #include <colorspace_fragment>
  }`;

const VERT_AGUA = /* glsl */`
  varying vec3 vP;
  void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;

const AGUA = /* glsl */`${COMUM}
  uniform float uLuz, uT, uFrente, uE; uniform sampler2D uReflexo; uniform mat4 uEspelho; uniform vec4 uOndas[${ONDAS}];
  // inclinação de um anel que se afasta de c
  vec2 anel(vec2 c, float frente, float largura, float passo) {
    vec2 d = vP.xz - c; float r = length(d) + .001, x = (r - frente) / largura;
    return d / r * exp(-x * x) * cos((r - frente) * passo);
  }
  void main() {
    float r = length(vP.xz), lig = smoothstep(0., .08, uLuz) * (1. - smoothstep(uFrente - 2.2, uFrente, r));
    // respiro: quatro ondas compridas que nunca se repetem juntas
    vec4 s = cos(vec4(dot(vP.xz, vec2(1.9, .7)), dot(vP.xz, vec2(-1.1, 2.6)), dot(vP.xz, vec2(3.4, -2.3)), dot(vP.xz, vec2(-4.1, -3.7))) + uT * vec4(.31, -.43, .58, .71));
    vec2 n = (vec2(.9, .35) * s.x + vec2(-.4, .9) * s.y + vec2(.7, -.5) * s.z + vec2(-.6, -.55) * s.w) * .0014;
    vec2 onda = anel(vec2(0.), uFrente - .5, .55, 5.4) * sqrt(1. - uLuz) * smoothstep(0., .12, uLuz) * .075 / (1. + r * .1);
    for (int i = 0; i < ${ONDAS}; i++) {
      float idade = uT - uOndas[i].z;
      if (idade > 0. && idade < ${DURA.toFixed(1)}) onda += anel(uOndas[i].xy, idade * 1.05, .16 + idade * .1, 15. - idade * 2.) * uOndas[i].w * smoothstep(0., .15, idade) * pow(1. - idade / ${DURA.toFixed(1)}, 1.6);
    }
    n += onda;

    vec3 v = normalize(cameraPosition - vP); vec2 ida = -v.xz / max(length(v.xz), .02);
    float cosv = max(v.y, .02), f = .03 + .72 * pow(clamp(1. - cosv - dot(n, v.xz), 0., 1.), 2.8);
    vec4 e = uEspelho * vec4(vP, 1.); vec2 uv = e.xy / e.w + vec2(dot(n, vec2(-ida.y, ida.x)) * .5, dot(n, ida) * 1.5);
    // borrão mais alto que largo, que cresce longe da beira: a linha de luz fica nítida, as fotos derretem
    float b = smoothstep(${(RAIO - .6).toFixed(2)}, ${(RAIO - 3.4).toFixed(2)}, r), passo = mix(.0024, .0055, b); vec3 reflexo = vec3(0.);
    for (int i = -3; i <= 3; i++) { float k = float(i); reflexo += textureLod(uReflexo, uv + vec2(0., k * passo), .8 + b * 1.1).rgb * exp(-k * k * .2); }
    reflexo *= smoothstep(.05, .3, uE) * mix(.5, 1., lig) * .26;

    vec3 cor = (reflexo + vec3(.13, .15, .165) * uFora) * f;
    // a crista da onda pega a luz quente da lâmpada
    cor += QUENTE * max(dot(onda, normalize(vP.xz)), 0.) * (.35 + lig) * uLamp * 1.8;
    gl_FragColor = vec4(cor + vec3(.0018, .0023, .0026) * (uFora + uLamp), 1.);
    #include <colorspace_fragment>
    // o pé da maquete some na água funda; a pedra já escurece por conta própria
    vec2 pousa = vP.xz + ida * (${FUNDURA.toFixed(2)} * sqrt(1. - cosv * cosv) / cosv);
    float funda = (1. - exp(-1.5 / cosv)) * (1. - smoothstep(2.3, 3.2, length(pousa)));
    gl_FragColor.a = 1. - (1. - f) * (1. - funda);
  }`;

// Corte da pedra girado em volta do centro. Cada trecho tem normal própria e sabe onde está a linha de luz que o banha.
function geometria(THREE, y) {
  const trechos = [], altura = k => k < 0 ? y : NIVEL + DEGRAUS[k][1];
  const trecho = (r0, h0, r1, h1, k) => { const c = Math.hypot(r1 - r0, h1 - h0); trechos.push([r0, h0, r1, h1, -(h1 - h0) / c, (r1 - r0) / c, k]); };
  trecho(.01, y, DEGRAUS[0][0], y, 0);
  DEGRAUS.forEach(([r], k) => {
    const h = altura(k), f = r - ABA, prox = k < N - 1 ? DEGRAUS[k + 1][0] : FUNDO;
    trecho(r, altura(k - 1), r, h - LABIO, k); trecho(r, h - LABIO, f, h - LABIO, k);
    trecho(f, h - LABIO, f, h - CHANFRO, k + 1); trecho(f, h - CHANFRO, f + CHANFRO, h, k + 1); trecho(f + CHANFRO, h, prox, h, k + 1);
  });
  trecho(FUNDO, altura(N - 1), FUNDO, NIVEL + ALTO, N);
  const VOLTA = 144, pos = [], nor = [], linha = [], idx = [];
  for (const [r0, h0, r1, h1, nr, ny, k] of trechos) {
    const b = pos.length / 3, q = Math.min(k, N - 1), lr = DEGRAUS[q][0] - RECUO, lh = altura(q) - LABIO - .004;
    for (let i = 0; i <= VOLTA; i++) {
      const c = Math.cos(i / VOLTA * Math.PI * 2), s = Math.sin(i / VOLTA * Math.PI * 2);
      for (const [r, h] of [[r0, h0], [r1, h1]]) { pos.push(c * r, h, s * r); nor.push(c * nr, ny, s * nr); linha.push(k < N ? lr - r : FUNDO - r, k < N ? lh - h : -1, k); }
      if (i < VOLTA) { const o = b + i * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('linha', new THREE.Float32BufferAttribute(linha, 3)); g.setIndex(idx);
  return g;
}

export async function cria({ THREE, cena, cam, renderer, aneis, projecao, y }) {
  const grupo = new THREE.Group();
  const alvo = new THREE.WebGLRenderTarget(2, 2, { colorSpace: THREE.SRGBColorSpace, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const comum = { uFora: { value: 0 }, uLamp: { value: 0 } };
  const uP = { ...comum, uProjeta: { value: 0 }, uRuido: { value: ruido(THREE) }, uForca: { value: new Float32Array(N + 1) }, uToque: { value: new Float32Array(N + 1) }, uDedo: { value: new THREE.Vector2(0, -1) } };
  const uA = { ...comum, uLuz: { value: 0 }, uT: { value: 0 }, uFrente: { value: 0 }, uE: { value: 0 }, uReflexo: { value: alvo.texture }, uEspelho: { value: new THREE.Matrix4() }, uOndas: { value: Array.from({ length: ONDAS }, () => new THREE.Vector4(0, 0, -99, 0)) } };
  const pedra = new THREE.Mesh(geometria(THREE, y), new THREE.ShaderMaterial({ uniforms: uP, vertexShader: VERT_PEDRA, fragmentShader: PEDRA }));
  const agua = new THREE.Mesh(new THREE.CircleGeometry(RAIO + .01, 144), new THREE.ShaderMaterial({ uniforms: uA, vertexShader: VERT_AGUA, fragmentShader: AGUA, transparent: true, premultipliedAlpha: true, depthWrite: false }));
  agua.rotation.x = -Math.PI / 2; agua.position.y = NIVEL;
  grupo.add(pedra, agua);

  // Câmera do outro lado da água; o plano de corte dela é a própria superfície.
  const espelho = new THREE.PerspectiveCamera(), olha = new THREE.Vector3(), corte = new THREE.Plane(), corte4 = new THREE.Vector4(), canto = new THREE.Vector4();
  const cima = new THREE.Vector3(0, 1, 0), nivel = new THREE.Vector3(0, NIVEL, 0), meio = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  function espelha() {
    cam.updateMatrixWorld();
    espelho.position.copy(cam.position); espelho.position.y = 2 * NIVEL - cam.position.y;
    cam.getWorldDirection(olha); olha.y *= -1; olha.add(espelho.position);
    espelho.up.set(0, 1, 0).applyQuaternion(cam.quaternion); espelho.up.y *= -1; espelho.lookAt(olha);
    espelho.updateMatrixWorld(); espelho.projectionMatrix.copy(cam.projectionMatrix);
    uA.uEspelho.value.copy(meio).multiply(espelho.projectionMatrix).multiply(espelho.matrixWorldInverse);
    corte.setFromNormalAndCoplanarPoint(cima, nivel).applyMatrix4(espelho.matrixWorldInverse);
    corte4.set(corte.normal.x, corte.normal.y, corte.normal.z, corte.constant);
    const m = espelho.projectionMatrix.elements;
    canto.set((Math.sign(corte4.x) + m[8]) / m[0], (Math.sign(corte4.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    corte4.multiplyScalar(2 / corte4.dot(canto));
    m[2] = corte4.x; m[6] = corte4.y; m[10] = corte4.z + 1; m[14] = corte4.w;
  }

  // Hora em que a onda chega em cada degrau. Todos acendem dali até o fim, juntos na chegada.
  const DE = 1.2, ATE = 11.6, PRESSA = 2.2, chega = DEGRAUS.map(([r]) => 1 - (1 - (r - DE) / (ATE - DE)) ** (1 / PRESSA));
  const toque = { k: -1, x: 0, z: -1, resta: 0 };
  let ultX = 99, ultZ = 99, ultT = -9, vez = 0;
  return {
    grupo,
    poe({ luz, fora, lamp, projeta, t, dt, e }) {
      comum.uFora.value = fora; comum.uLamp.value = lamp; uP.uProjeta.value = projeta; uA.uLuz.value = luz; uA.uT.value = t; uA.uE.value = e;
      uA.uFrente.value = DE + (ATE - DE) * (1 - (1 - luz) ** PRESSA);
      toque.resta -= dt; const segue = 1 - Math.exp(-dt * 7);
      for (let k = 0; k < N; k++) {
        const v = Math.min(1, Math.max(0, (luz - chega[k]) / (1 - chega[k])));
        // no escuro, só a linha da beira fica em vigília
        uP.uForca.value[k] = Math.max(DEGRAUS[k][2] * v * (2 - v), k === BEIRA ? .05 : 0);
        uP.uToque.value[k] += ((toque.k === k && toque.resta > 0 ? 1.1 : 0) - uP.uToque.value[k]) * segue;
      }
      uP.uDedo.value.x += (toque.x - uP.uDedo.value.x) * segue; uP.uDedo.value.y += (toque.z - uP.uDedo.value.y) * segue;
    },
    antes() {
      if (uA.uE.value < .05) return;                           // de cima quase não há reflexo
      espelha();
      // No reflexo a bandeja some, para a foto do anel aparecer por baixo, e as fileiras descem até encostar no último degrau.
      agua.visible = false; projecao.position.y -= .4; for (const a of aneis) a.children[0].visible = false;
      renderer.setRenderTarget(alvo); renderer.render(cena, espelho); renderer.setRenderTarget(null);
      agua.visible = true; projecao.position.y += .4; for (const a of aneis) a.children[0].visible = true;
    },
    tamanho(w, h) { const k = Math.min(renderer.getPixelRatio() * .75, 1024 / Math.max(w, h)); alvo.setSize(Math.ceil(w * k), Math.ceil(h * k)); },
    // Segue o olhar até a primeira coisa que ele encontra: um degrau clareia, a água ondula.
    toca(x, z, clique) {
      const o = cam.position, t = uA.uT.value, naAgua = (o.y - NIVEL) / (o.y - y), passo = .06 / Math.hypot(x - o.x, z - o.z);
      for (let f = passo; f < naAgua; f += passo) {
        const px = o.x + (x - o.x) * f, pz = o.z + (z - o.z) * f, r = Math.hypot(px, pz), h = o.y + (y - o.y) * f - NIVEL;
        for (let k = N - 1; k >= BEIRA; k--) if (r > DEGRAUS[k][0] && h < DEGRAUS[k][1]) { toque.k = k; toque.x = px / r; toque.z = pz / r; toque.resta = 1.4; return; }
      }
      toque.resta = 0;
      x = o.x + (x - o.x) * naAgua; z = o.z + (z - o.z) * naAgua;
      if (!clique && (t - ultT < .22 || Math.hypot(x - ultX, z - ultZ) < .3)) return;
      ultX = x; ultZ = z; ultT = t; uA.uOndas.value[vez++ % ONDAS].set(x, z, t, clique ? .06 : .02);
    },
  };
}
