// A maquete em cinza que os três esqueletos usam. Raio do globo = 1.
import * as THREE from 'three';

export const CINZA = { claro: 0xd9dbdc, meio: 0xa9adb0, escuro: 0x6d7276, fosco: 0x3b3f43 };
const mat = (cor, extra) => new THREE.MeshStandardMaterial({ color: cor, roughness: .82, metalness: .04, ...extra });

// Gomo maciço: casca de esfera + as duas faces do corte.
function gomo(n, folga) {
  const ang = Math.PI * 2 / n - folga, g = new THREE.Group();
  const casca = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 40, -ang / 2, ang), null);
  const corte = new THREE.CircleGeometry(1, 40, -Math.PI / 2, Math.PI);
  const a = new THREE.Mesh(corte, mat(CINZA.escuro, { side: THREE.DoubleSide }));
  const b = a.clone();
  // SphereGeometry começa em -x; as faces acompanham as duas bordas da casca.
  a.rotation.y = Math.PI + ang / 2; b.rotation.y = Math.PI - ang / 2;
  g.add(casca, a, b);
  g.userData.casca = casca;
  return g;
}

function anel(r0, r1, alt) {
  const m = new THREE.Mesh(new THREE.LatheGeometry([[r0, -alt], [r1, -alt], [r1, alt], [r0, alt], [r0, -alt]].map(p => new THREE.Vector2(...p)), 128), mat(CINZA.meio));
  m.geometry.computeVertexNormals();
  return m;
}

/**
 * criaMaquete({ gomos=6, aneis=7, fotos=40, suporte=true })
 * → { raiz, inclinado, globo, gomos[], aneis[], eixo, suporte, manivela,
 *     abreGomo(i, t), explode(t), raioAnel(i), larguraAnel }
 * raiz: tudo. inclinado: globo + anéis + eixo (já com a inclinação).
 * gomos[i].userData.meio: direção (Vector3) para onde ele se afasta. aneis[i] gira com rotation.y.
 */
export function criaMaquete({ gomos: nG = 6, aneis: nA = 7, fotos = 40, suporte: comSuporte = true, inclina = -.24 } = {}) {
  const raiz = new THREE.Group(), inclinado = new THREE.Group(), globo = new THREE.Group();
  inclinado.rotation.z = inclina;
  raiz.add(inclinado);
  inclinado.add(globo);

  const gomos = [];
  for (let i = 0; i < nG; i++) {
    const g = gomo(nG, .035), th = i / nG * Math.PI * 2;
    g.userData.casca.material = mat(i % 2 ? CINZA.meio : CINZA.claro);
    const pivo = new THREE.Group();
    pivo.rotation.y = th;
    pivo.add(g);
    globo.add(pivo);
    g.userData.meio = new THREE.Vector3(-1, 0, 0);
    g.userData.indice = i;
    gomos.push(g);
  }
  const miolo = new THREE.Mesh(new THREE.SphereGeometry(.3, 24, 16), mat(0xf4f4f2, { emissive: 0xffffff, emissiveIntensity: .25 }));
  globo.add(miolo);

  const eixo = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, 3.1, 16), mat(CINZA.fosco));
  inclinado.add(eixo);

  const larguraAnel = .17, vao = .035, raio0 = 1.42;
  const raioAnel = i => raio0 + i * (larguraAnel + vao) + larguraAnel / 2;
  const aneis = [];
  const caixa = new THREE.BoxGeometry(1, .02, larguraAnel * .8), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nA; i++) {
    const r = raioAnel(i), a = anel(r - larguraAnel / 2, r + larguraAnel / 2, .014);
    const f = new THREE.InstancedMesh(caixa, mat(0xffffff), fotos), w = Math.PI * 2 * r / fotos * .88, cor = new THREE.Color();
    for (let k = 0; k < fotos; k++) {
      const t = k / fotos * Math.PI * 2;
      q.setFromAxisAngle(up, -t + Math.PI / 2);
      mm.compose(new THREE.Vector3(Math.cos(t) * r, .02, Math.sin(t) * r), q, new THREE.Vector3(w, 1, 1));
      f.setMatrixAt(k, mm);
      f.setColorAt(k, cor.setHex([0xe6e7e7, 0xc9cccd, 0xdadcdc, 0xb7bbbd][(k * 7 + i * 3) % 4]));
    }
    a.add(f);
    a.userData.fotos = f; a.userData.indice = i;
    inclinado.add(a);
    aneis.push(a);
  }

  let suporte = null, manivela = null;
  if (comSuporte) {
    suporte = new THREE.Group();
    const pe = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, .26, 72), mat(CINZA.escuro));
    pe.position.y = -2.05;
    const coluna = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, .75, 24), mat(CINZA.fosco));
    coluna.position.y = -1.62;
    manivela = new THREE.Group();
    const braco = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .5, 12), mat(CINZA.fosco)); braco.rotation.z = Math.PI / 2; braco.position.x = .25;
    const pega = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .3, 20), mat(CINZA.claro)); pega.position.set(.5, .15, 0);
    manivela.add(braco, pega);
    manivela.position.set(1.02, -1.88, .55);
    suporte.add(pe, coluna, manivela);
    raiz.add(suporte);
  }
  raiz.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  return {
    raiz, inclinado, globo, gomos, aneis, eixo, miolo, suporte, manivela, raioAnel, larguraAnel,
    abreGomo(i, t) { gomos[i].position.copy(gomos[i].userData.meio).multiplyScalar(t * .9); },
    explode(t) { gomos.forEach(g => g.position.copy(g.userData.meio).multiplyScalar(t * .55)); }
  };
}

// Luz de vitrine: um foco quente-neutro de cima à esquerda, preenchimento fraco.
export function luzDeVitrine(cena, { forca = 1, sombra = 1024 } = {}) {
  const foco = new THREE.SpotLight(0xffffff, 95 * forca, 0, .62, .65, 2);
  foco.position.set(-3.2, 5.6, 3.6);
  foco.castShadow = true;
  foco.shadow.mapSize.set(sombra, sombra);
  foco.shadow.bias = -.0006; foco.shadow.normalBias = .02; foco.shadow.radius = 5;
  foco.shadow.camera.near = 2; foco.shadow.camera.far = 14;
  cena.add(foco, foco.target, new THREE.HemisphereLight(0xffffff, 0x8b9095, 1.05 * forca));
  return foco;
}

// Placa cinza com X: onde vai foto.
export function texturaX(larg = 512, alt = 288, fundo = '#c9cccd', traco = '#8f9498') {
  const c = document.createElement('canvas'); c.width = larg; c.height = alt;
  const x = c.getContext('2d');
  x.fillStyle = fundo; x.fillRect(0, 0, larg, alt);
  x.strokeStyle = traco; x.lineWidth = Math.max(2, larg / 200);
  x.strokeRect(2, 2, larg - 4, alt - 4);
  x.beginPath(); x.moveTo(0, 0); x.lineTo(larg, alt); x.moveTo(larg, 0); x.lineTo(0, alt); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
