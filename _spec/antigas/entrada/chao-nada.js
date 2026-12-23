// Chão liso, só para comparar.
export async function cria({ THREE, y, raio }) {
  const grupo = new THREE.Group(), m = new THREE.Mesh(new THREE.CircleGeometry(raio, 96), new THREE.MeshStandardMaterial({ color: 0x1b2127, roughness: .95 }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; grupo.add(m);
  return { grupo, poe() {} };
}
