// Água e pistas: a maquete fica de pé num espelho d'água escuro e as sete pistas de verdade boiam em volta dela, em fio de luz.
// A água fica acima do pé, logo abaixo dos anéis: é o que a deixa aparecer da altura do visitante.
const NIVEL = -1.12, BORDA = 8.42, ONDAS = 6, DURA = 2.8;
// Todas na mesma escala, uma ao lado da outra. Do lugar do visitante só aparecem pistas inteiras: uma de cada lado da maquete;
// as outras ficam atrás dela ou atrás de quem olha. Na tela em pé a pista inteira cabe à frente, e o mapa todo é menor.
const N = 640;                                           // pontos por pista
const DEITADA = { escala: 1 / 208, lugar: [[5.3, 4.03, 49], [4.8, -.7, 42], [-2.77, -4.65, 283], [-4.13, 4.29, 47], [1.37, -5.32, 125], [-3.9, -.2, 215], [1.38, 4.44, 85]] };   // metros do jogo → da sala; x, z e giro (graus) de cada pista
const EM_PE = { escala: .54 / 208, lugar: [[4.07, 3.24, 232], [5.4, -.6, 40], [-4.07, 3.24, 122], [5.6, -4, 220], [-2.26, -4.69, 18], [.2, 2.4, 80], [-5.07, -1.16, 90]] };
const FIO = .015, CONTA = .036, LARGADA = .08, BALANCO = .5;   // largura do fio, raio da conta laranja, meio risco da largada e quanto a onda leva tudo
const suave = t => t * t * (3 - 2 * t);

// Ruído que se repete sem emenda, para o grão da pedra e a luz quebrada.
function ruido(THREE) {
  const N = 256, h = new Float32Array(N * N), px = new Uint8Array(N * N);
  for (let o = 0, n = 6, forca = .5; o < 5; o++, n *= 2, forca *= .5) {
    const v = Float32Array.from({ length: n * n }, (_, i) => { const s = Math.sin(i * 127.1 + o * 311.7) * 43758.5; return s - Math.floor(s); });
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * n, fy = y / N * n, x0 = fx | 0, y0 = fy | 0, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      let a = fx - x0, b = fy - y0; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b);
      h[y * N + x] += forca * ((v[y0 * n + x0] * (1 - a) + v[y0 * n + x1] * a) * (1 - b) + (v[y1 * n + x0] * (1 - a) + v[y1 * n + x1] * a) * b);
    }
  }
  h.forEach((v, i) => { px[i] = v * 255; });
  const t = new THREE.DataTexture(px, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const COMUM = /* glsl */`
  uniform float uLuz, uFora, uLamp, uProjeta, uT, uFrente;
  uniform sampler2D uRuido;
  const vec3 QUENTE = vec3(.871, .716, .479);
  // 1 por onde o anel de luz já passou
  float aceso(float r) { return smoothstep(0., .08, uLuz) * (1. - smoothstep(uFrente - 2.2, uFrente, r)); }
  // luz quebrada pela superfície, quase parada
  float trama(vec2 p) {
    float a = texture2D(uRuido, p * .075 + uT * vec2(.0021, .0013)).r, b = texture2D(uRuido, p * .068 - uT * vec2(.0016, .0024) + .37).r;
    float v = 1. - abs(a - b) * 5.; return v * v * step(0., v);
  }`;

// A superfície: a água usa a inclinação (xy) para o reflexo; os fios e as contas usam a altura (z) para subir e descer com ela.
const ONDA = /* glsl */`
  uniform vec4 uOndas[${ONDAS}];
  vec3 anel(vec2 d, float frente, float largura, float passo) {
    float r = length(d) + .001, x = r - frente, q = x / largura;
    return vec3(d / r * cos(x * passo), sin(x * passo)) * exp(-q * q);
  }
  vec3 onda(vec2 p) {
    vec3 o = anel(p, uFrente - .5, .55, 7.) * sqrt(1. - uLuz) * smoothstep(0., .12, uLuz) * .075 / (1. + length(p) * .1);
    for (int i = 0; i < ${ONDAS}; i++) {
      float idade = uT - uOndas[i].z;
      if (idade > 0. && idade < ${DURA.toFixed(1)}) o += anel(p - uOndas[i].xy, idade * 1.05, .16 + idade * .1, 15. - idade * 2.) * uOndas[i].w * smoothstep(0., .15, idade) * pow(1. - idade / ${DURA.toFixed(1)}, 1.6);
    }
    return o;
  }`;

// Ponto do mapa → lugar dele na superfície, levado pela onda.
const BOIA = /* glsl */`${COMUM}${ONDA}
  vec3 boia(vec3 p) { return p + onda(p.xz).xzy * ${BALANCO}; }`;

const VERT = /* glsl */`
  varying vec3 vP, vN;
  void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`;

// Fundo, parede do tanque e borda: uma peça só.
const PEDRA = /* glsl */`${COMUM}
  varying vec3 vP, vN;
  float junta(float d, float meia, float px) { return 1. - smoothstep(meia - px, meia + px, abs(d)); }
  void main() {
    float r = length(vP.xz), ang = atan(vP.z, vP.x) / 6.2831853;
    float gomo = fract(ang + 1. / 12.) * 6., corte = r * sin((fract(gomo + .5) - .5) * 1.0471976);   // distância até o corte mais perto
    float c0 = 2.84, c1 = 4.02, c2 = 5.36, c3 = 6.86, molhada = 1. - step(${NIVEL.toFixed(2)}, vP.y), chao = step(.5, vN.y) * molhada;
    float fiada = step(c0, r) + step(c1, r) + step(c2, r) + step(c3, r) + (1. - molhada) * 3.;
    float dc = min(min(abs(r - c0), abs(r - c1)), min(abs(r - c2), abs(r - c3)));
    // no meio da laje a distância troca de lado e o fwidth estoura: ali não há risco
    float pc = fwidth(corte) + .0001, perto = step(abs(corte), .3);
    float risco = max(junta(corte, .016, pc) * perto, junta(dc, .016, fwidth(r) + .0001) * chao);
    float laje = fract(sin(floor(gomo) * 12.99 + fiada * 78.2) * 437.58);
    // cada laje tem o seu veio, no sentido do círculo, com a marca fina da serra
    float eixo = floor(gomo) * 1.0471976; vec2 q = vec2(dot(vP.xz, vec2(cos(eixo), sin(eixo))) + vP.y, dot(vP.xz, vec2(-sin(eixo), cos(eixo))));
    float grao = texture2D(uRuido, q * vec2(3.1, .5) + laje).r * .4 + texture2D(uRuido, q * 2.3 + laje).r * .4 + texture2D(uRuido, q * .21 + laje).r * .2;
    vec3 pedra = vec3(.052, .058, .064) * (.68 + laje * .55) * (.3 + grao * 1.45);
    // quina gasta: a beira de cada laje pega um pouco mais de luz
    float beira = max(smoothstep(.07, .02, abs(corte)), smoothstep(.07, .02, dc) * chao);
    pedra *= 1. + beira * .35; pedra *= 1. - risco * .82;

    // dia: vem de cima e a maquete faz sombra larga no fundo
    float sombra = mix(1., .3 + .7 * smoothstep(1.6, 3.7, r), chao);
    vec3 luz = vec3(.86, .93, 1.) * uFora * (.35 + 1.75 * max(vN.y, 0.)) * sombra * (1. + .35 * trama(vP.xz) * chao);
    // a lâmpada fica sob o pé da maquete e corre rente ao fundo
    float cai = 1. / (1. + r * r * .055);
    vec3 raso = normalize(vec3(-vP.x, .9, -vP.z)); float pega = mix(max(dot(vN, raso), 0.), 1., .25);
    luz += QUENTE * aceso(r) * pega * cai * mix(1.9, 4.2, molhada) * (.75 + .6 * trama(vP.xz) * chao);
    // e um resto da luz das fotos na borda
    luz += QUENTE * uProjeta * .5 * (1. - molhada) + vec3(.02);
    vec3 cor = pedra * luz;
    cor *= 1. - .94 * smoothstep(8.96, 8.99, r);              // fresta de sombra: a borda não encosta na parede
    gl_FragColor = vec4(cor, 1.);
    #include <colorspace_fragment>
  }`;

const AGUA = /* glsl */`${COMUM}${ONDA}
  uniform sampler2D uReflexo; uniform mat4 uEspelho; uniform float uE;
  varying vec3 vP;
  void main() {
    float r = length(vP.xz), lig = aceso(r);
    // respiro: quatro ondas compridas que nunca se repetem juntas
    vec4 s = cos(vec4(dot(vP.xz, vec2(1.9, .7)), dot(vP.xz, vec2(-1.1, 2.6)), dot(vP.xz, vec2(3.4, -2.3)), dot(vP.xz, vec2(-4.1, -3.7))) + uT * vec4(.31, -.43, .58, .71));
    vec2 n = (vec2(.9, .35) * s.x + vec2(-.4, .9) * s.y + vec2(.7, -.5) * s.z + vec2(-.6, -.55) * s.w) * .0026;
    vec2 mexe = onda(vP.xz).xy; n += mexe;

    vec3 v = normalize(cameraPosition - vP); vec2 ida = -v.xz / max(length(v.xz), .02);
    float cosv = max(v.y, .02), f = .03 + .72 * pow(clamp(1. - cosv - dot(n, v.xz), 0., 1.), 2.8);
    vec4 e = uEspelho * vec4(vP, 1.); vec2 uv = e.xy / e.w + vec2(dot(n, vec2(-ida.y, ida.x)) * .5, dot(n, ida) * 1.5);
    // borrão mais alto que largo, como em água de verdade
    vec3 reflexo = vec3(0.);
    for (int i = -3; i <= 3; i++) { float k = float(i); reflexo += texture2D(uReflexo, uv + vec2(0., k * .0048), 1.4).rgb * exp(-k * k * .22); }
    // mais escuro que em água pura, para os fios respirarem
    reflexo *= .27 * smoothstep(.05, .3, uE) * mix(.2, .62, max(lig, smoothstep(0., .3, uFora)));
    // o teto aberto aparece inteiro na água: um disco de céu que anda com a câmera
    float ceu = 1. - smoothstep(6.9, 7.9, length(vP.xz - (v.xz / cosv - n * 3.) * 9.));

    vec3 cor = (reflexo + vec3(.6, .7, .77) * uFora * ceu * (1. - uE * .6)) * f;
    // a crista da onda pega a luz quente da lâmpada
    cor += QUENTE * max(dot(mexe, normalize(vP.xz)), 0.) * (.35 + lig) * uLamp * 2.2;
    float funda = 1. - exp(-.62 / cosv);                       // quanto mais rasante o olhar, mais preta a água
    cor += vec3(.0035, .005, .0058) * funda * (uFora + uLamp);
    gl_FragColor = vec4(cor, 1.);
    #include <colorspace_fragment>
    gl_FragColor.a = 1. - (1. - f) * (1. - funda);
  }`;

// Os fios: fita deitada na água, com a largura dada na tela para nunca sumir nem engrossar.
const FIO_V = /* glsl */`${BOIA}
  attribute vec3 rumo; attribute vec3 dado;             // dado: fração da volta, lado (-1 ou 1), pista
  uniform vec2 uTela; uniform float uMin, uAlgum, uFoco[7], uVolta[7];
  varying float vLado, vMeio, vAtras, vForca, vFino;
  void main() {
    int i = int(dado.z + .5); float foco = uFoco[i];
    vec3 p = boia(position), r = normalize(boia(position + rumo * .02) - p) * .02;
    vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.), b = projectionMatrix * viewMatrix * vec4(p + r, 1.), c = projectionMatrix * viewMatrix * vec4(p + vec3(-r.z, 0., r.x), 1.);
    vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uTela + 1e-6), nn = vec2(-d.y, d.x);
    float real = abs(dot((c.xy / c.w - a.xy / a.w) * uTela, nn)) / .02 * ${(FIO / 2).toFixed(4)};
    vMeio = max(real, uMin) * (1. + .4 * foco); vFino = min(1., real / uMin);
    float toda = vMeio * 4. + 1.5; vLado = dado.y * toda;
    vAtras = dado.x - uVolta[i];
    // a película de água por cima não deixa a luz passar igual em todo lugar
    vForca = (mix(1., .45, uAlgum * (1. - foco)) + .7 * foco) * (.45 + 1.1 * texture2D(uRuido, p.xz * .22 + uT * .004).r);
    a.xy += nn * dado.y * toda / uTela * a.w; gl_Position = a;
  }`;
const FIO_F = /* glsl */`
  uniform float uFora, uLamp, uCabeca;
  varying float vLado, vMeio, vAtras, vForca, vFino;
  const vec3 QUENTE = vec3(.871, .716, .479);
  void main() {
    float d = abs(vLado), u = fract(vAtras), falta = uCabeca - u;
    // Acende a partir de onde a conta está; atrás dela o fio fica um pouco mais quente, como um rastro.
    float aceso = uCabeca >= 1. ? 1. : smoothstep(0., .012, falta);
    float ponta = uCabeca >= 1. ? 0. : aceso * exp(-max(0., falta) * 14.) * (1. - smoothstep(.75, 1., uCabeca));
    float rastro = aceso * exp((u - 1.) * 36.) * smoothstep(.75, 1., uCabeca);
    float forca = vForca + .5 * rastro + ponta;
    float nucleo = smoothstep(vMeio + .6, vMeio - .6, d) * mix(.5, 1., vFino);
    float halo = aceso * forca * .085 * exp(-d / (vMeio * 1.9)) * smoothstep(vMeio * 4. + 1.5, vMeio * 2., d);
    vec3 cor = vec3(.75, .82, .88) * uFora * .3 + QUENTE * (uLamp * .03 + .006 + aceso * .5 * forca);
    gl_FragColor = vec4(cor, 1.);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * max(nucleo, halo), nucleo);
  }`;

const CONTA_V = /* glsl */`${BOIA}
  attribute float pista; uniform vec2 uTela; uniform float uMin, uFoco[7];
  varying float vR;
  void main() {
    gl_Position = projectionMatrix * viewMatrix * vec4(boia(position), 1.);
    vR = max(${CONTA.toFixed(3)} * projectionMatrix[1][1] * uTela.y / gl_Position.w, uMin * 3.6) * (1. + .3 * uFoco[int(pista + .5)]);
    gl_PointSize = 2. * vR + 2.;
  }`;
const CONTA_F = /* glsl */`
  uniform float uFora, uLamp, uLuz;
  varying float vR;
  void main() {
    vec2 p = (gl_PointCoord - .5) * (2. * vR + 2.) / vR; float d = length(p);
    float cobre = smoothstep(1., 1. - 1.4 / vR, d), volume = .62 + .38 * sqrt(max(0., 1. - d * d)) - .25 * p.y;
    gl_FragColor = vec4(vec3(.807, .175, .054) * volume * (.03 + .5 * uFora + .2 * uLamp + .95 * min(1., uLuz * 5.)), cobre);
    #include <colorspace_fragment>
  }`;

// Uma volta fechada no lugar dela, mais lisa que os 240 pontos do jogo.
function volta(THREE, p, escala, [x, z, giro]) {
  const lim = e => { const v = p.map(q => q[e]); return (Math.min(...v) + Math.max(...v)) / 2; }, mx = lim(0), mz = lim(1);
  const curva = new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3((q[0] - mx) * escala, 0, (q[1] - mz) * escala).applyAxisAngle(THREE.Object3D.DEFAULT_UP, giro * Math.PI / 180)), true);
  const pts = new Float32Array(N * 3), v = new THREE.Vector3();
  for (let k = 0; k < N; k++) { curva.getPoint(k / N, v); pts.set([v.x + x, NIVEL + .004, v.z + z], k * 3); }
  return pts;
}

// Todas as pistas numa malha só, cada uma com o risco da largada atravessado.
function fitas(THREE, pistas) {
  const pos = [], rumo = [], dado = [], idx = [];
  pistas.forEach((p, i) => {
    const base = pos.length / 3;
    for (let k = 0; k <= N; k++) {
      const a = k % N * 3, f = (k + 1) % N * 3, t = (k + N - 1) % N * 3, dx = p[f] - p[t], dz = p[f + 2] - p[t + 2], L = Math.hypot(dx, dz);
      for (const lado of [-1, 1]) { pos.push(p[a], p[a + 1], p[a + 2]); rumo.push(dx / L, 0, dz / L); dado.push(k / N, lado, i); }
      if (k < N) { const b = base + k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const b = pos.length / 3, nx = -rumo[base * 3 + 2], nz = rumo[base * 3];
    for (const ponta of [-LARGADA, LARGADA]) for (const lado of [-1, 1]) { pos.push(p[0] + nx * ponta, p[1], p[2] + nz * ponta); rumo.push(nx, 0, nz); dado.push(0, lado, i); }
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  });
  const g = new THREE.BufferGeometry();
  for (const [nome, v] of [['position', pos], ['rumo', rumo], ['dado', dado]]) g.setAttribute(nome, new THREE.Float32BufferAttribute(v, 3));
  return g.setIndex(idx);
}

// Luz da água na parede, na faixa escura entre a borda e as fotos.
const PAREDE = /* glsl */`${COMUM}
  varying vec3 vP;
  void main() {
    float h = clamp((vP.y - ${NIVEL.toFixed(2)}) / .95, 0., 1.), a = atan(vP.z, vP.x) * 9.;
    float fio = .9 + .2 * trama(vec2(a * 1.3, vP.y * 2.));
    gl_FragColor = vec4(QUENTE * fio * (1. - h) * (1. - h) * aceso(9.) * .05, 1.);
    #include <colorspace_fragment>
  }`;

export async function cria({ THREE, cena, cam, renderer, aneis, projecao, jogos, y }) {
  const grupo = new THREE.Group();
  const alvo = new THREE.WebGLRenderTarget(2, 2, { colorSpace: THREE.SRGBColorSpace, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const ondas = Array.from({ length: ONDAS }, () => new THREE.Vector4(0, 0, -99, 0));
  const foco = new Float32Array(7), voltas = new Float32Array(7);
  const u = {
    uLuz: { value: 0 }, uFora: { value: 0 }, uLamp: { value: 0 }, uProjeta: { value: 0 }, uT: { value: 0 }, uE: { value: 0 }, uFrente: { value: 0 },
    uRuido: { value: ruido(THREE) }, uReflexo: { value: alvo.texture }, uEspelho: { value: new THREE.Matrix4() }, uOndas: { value: ondas },
    uTela: { value: new THREE.Vector2(1, 1) }, uMin: { value: 1 }, uFoco: { value: foco }, uVolta: { value: voltas }, uAlgum: { value: 0 }, uCabeca: { value: 0 },
  };
  const material = (fragmentShader, mais) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader, ...mais });

  const topo = NIVEL + .07, perfil = [[0, y], [2, y], [BORDA - .02, y], [BORDA, y + .02], [BORDA, topo - .05], [BORDA + .004, topo - .025], [BORDA + .025, topo - .004], [BORDA + .05, topo], [9.2, topo]].reverse().map(p => new THREE.Vector2(...p));
  const pedra = new THREE.Mesh(new THREE.LatheGeometry(perfil, 120), material(PEDRA));
  const agua = new THREE.Mesh(new THREE.CircleGeometry(BORDA + .01, 120), material(AGUA, { transparent: true, premultipliedAlpha: true, depthWrite: false }));
  agua.rotation.x = -Math.PI / 2; agua.position.y = NIVEL;
  const parede = new THREE.Mesh(new THREE.CylinderGeometry(9.02, 9.02, .95, 96, 1, true), material(PAREDE, { side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  parede.position.y = topo + .475;
  const fios = new THREE.Mesh(undefined, new THREE.ShaderMaterial({ uniforms: u, vertexShader: FIO_V, fragmentShader: FIO_F, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }));
  const gc = new THREE.BufferGeometry(), lugar = new THREE.BufferAttribute(new Float32Array(21), 3).setUsage(THREE.DynamicDrawUsage);
  gc.setAttribute('position', lugar); gc.setAttribute('pista', new THREE.BufferAttribute(new Float32Array([0, 1, 2, 3, 4, 5, 6]), 1));
  const contas = new THREE.Points(gc, new THREE.ShaderMaterial({ uniforms: u, vertexShader: CONTA_V, fragmentShader: CONTA_F, transparent: true, depthWrite: false }));
  contas.frustumCulled = false; fios.renderOrder = 1; contas.renderOrder = 2;
  const superficie = new THREE.Group(); superficie.add(agua, fios, contas); grupo.add(pedra, superficie, parede);

  // Câmera do outro lado da água; o plano de corte dela é a própria superfície.
  const espelho = new THREE.PerspectiveCamera(), olha = new THREE.Vector3(), corte = new THREE.Plane(), corte4 = new THREE.Vector4(), canto = new THREE.Vector4();
  const cima = new THREE.Vector3(0, 1, 0), nivel = new THREE.Vector3(0, NIVEL, 0), meio = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  function espelha() {
    cam.updateMatrixWorld();
    espelho.position.copy(cam.position); espelho.position.y = 2 * NIVEL - cam.position.y;
    cam.getWorldDirection(olha); olha.y *= -1; olha.add(espelho.position);
    espelho.up.set(0, 1, 0).applyQuaternion(cam.quaternion); espelho.up.y *= -1; espelho.lookAt(olha);
    espelho.updateMatrixWorld(); espelho.projectionMatrix.copy(cam.projectionMatrix);
    u.uEspelho.value.copy(meio).multiply(espelho.projectionMatrix).multiply(espelho.matrixWorldInverse);
    corte.setFromNormalAndCoplanarPoint(cima, nivel).applyMatrix4(espelho.matrixWorldInverse);
    corte4.set(corte.normal.x, corte.normal.y, corte.normal.z, corte.constant);
    const m = espelho.projectionMatrix.elements;
    canto.set((Math.sign(corte4.x) + m[8]) / m[0], (Math.sign(corte4.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    corte4.multiplyScalar(2 / corte4.dot(canto));
    m[2] = corte4.x; m[6] = corte4.y; m[10] = corte4.z + 1; m[14] = corte4.w;
  }

  let mapa = null, pistas;
  function arruma(novo) {
    if (novo === mapa) return;
    mapa = novo; pistas = jogos.map((j, i) => volta(THREE, j.p, mapa.escala, mapa.lugar[i]));
    fios.geometry.dispose(); fios.geometry = fitas(THREE, pistas);
  }
  arruma(DEITADA);

  let ultX = 99, ultZ = 99, ultT = -9, vez = 0, alvoFoco = -1, resta = 0;
  return {
    grupo,
    poe({ luz, fora, lamp, projeta, t, dt, e }) {
      u.uLuz.value = luz; u.uFora.value = fora; u.uLamp.value = lamp; u.uProjeta.value = projeta; u.uT.value = t; u.uE.value = e;
      u.uFrente.value = 1.2 + 10.4 * (1 - (1 - luz) ** 1.35);
      if (resta > 0 && (resta -= dt) <= 0) alvoFoco = -1;
      const cabeca = u.uCabeca.value = suave(luz), passo = 1 - Math.exp(-dt * 6); let maior = 0;
      for (let i = 0; i < 7; i++) {
        foco[i] += ((i === alvoFoco ? 1 : 0) - foco[i]) * passo; maior = Math.max(maior, foco[i]);
        // A conta anda com o anel dela; ao acender, dá uma volta inteira puxando a luz e para no mesmo lugar.
        const f = aneis[i].rotation.y / (Math.PI * 2); voltas[i] = f - Math.floor(f);
        const q = (voltas[i] + cabeca) % 1 * N, k = Math.floor(q), a = k * 3, b = (k + 1) % N * 3, p = pistas[i];
        for (let e = 0; e < 3; e++) lugar.array[i * 3 + e] = p[a + e] + (p[b + e] - p[a + e]) * (q - k);
      }
      u.uAlgum.value = maior; lugar.needsUpdate = true;
    },
    antes() {
      if (u.uE.value < .05) return;                            // de cima quase não há reflexo
      espelha();
      // No reflexo a bandeja some, para a foto do anel aparecer por baixo, e as fileiras descem para mais perto da borda.
      superficie.visible = false; projecao.position.y -= .45; for (const a of aneis) a.children[0].visible = false;
      renderer.setRenderTarget(alvo); renderer.render(cena, espelho); renderer.setRenderTarget(null);
      superficie.visible = true; projecao.position.y += .45; for (const a of aneis) a.children[0].visible = true;
    },
    tamanho(w, h) {
      const d = renderer.getPixelRatio(), k = Math.min(d * .5, 800 / Math.max(w, h));
      alvo.setSize(Math.ceil(w * k), Math.ceil(h * k)); arruma(w < h ? EM_PE : DEITADA);
      u.uTela.value.set(w * d / 2, h * d / 2); u.uMin.value = .62 * d;
    },
    toca(x, z, clique) {
      // o ponto vem no chão; a água está acima dele, na mesma linha do olhar
      const k = (cam.position.y - NIVEL) / (cam.position.y - y), t = u.uT.value;
      x = cam.position.x + (x - cam.position.x) * k; z = cam.position.z + (z - cam.position.z) * k;
      if (Math.hypot(x, z) > BORDA || (!clique && (t - ultT < .22 || Math.hypot(x - ultX, z - ultZ) < .3))) return;
      ultX = x; ultZ = z; ultT = t; ondas[vez++ % ONDAS].set(x, z, t, clique ? .06 : .03);
      // a pista mais perto do toque acende mais, as outras recuam
      let menor = 1.2; alvoFoco = -1; resta = clique ? 6 : 2.5;
      pistas.forEach((p, i) => { for (let k = 0; k < N * 3; k += 9) { const d = Math.hypot(p[k] - x, p[k + 2] - z); if (d < menor) { menor = d; alvoFoco = i; } } });
    },
  };
}
