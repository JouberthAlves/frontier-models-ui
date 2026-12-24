/* global inside */
// Runs in the page of scripts/audit/photos.mjs: finds each photo in the picture and reads its px back, laid flat.
(() => {
  const TAU = Math.PI * 2;
  const PHOTOS = 40;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  /** The last picture that was drawn: bottom row first. */
  const shot = { w: 0, h: 0, scale: 1, px: new Uint8Array(0) };

  const base64 = bytes => {
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(text);
  };
  function read(x, y, out, at) {
    const [px, py] = [x * shot.scale - 0.5, shot.h - y * shot.scale - 0.5];
    const [x0, y0] = [Math.floor(px), Math.floor(py)];
    if (x0 < 0 || y0 < 0 || x0 + 1 >= shot.w || y0 + 1 >= shot.h) return false;
    const [fx, fy, i, row] = [px - x0, py - y0, (y0 * shot.w + x0) * 4, shot.w * 4];
    for (let c = 0; c < 3; c++) {
      const low = shot.px[i + c] * (1 - fx) + shot.px[i + 4 + c] * fx;
      const high = shot.px[i + row + c] * (1 - fx) + shot.px[i + row + 4 + c] * fx;
      out[at + c] = Math.round(low * (1 - fy) + high * fy);
    }
    return true;
  }
  const vec = (x, y, z) => inside.kit.camera.lens.position.clone().set(x, y, z);
  const project = v => inside.kit.camera.project(v);

  /** A flat picture out of the last one. `place(u, v)`: px of the page of a point of the photo, from its top left. */
  function flat(place, seen, widest = 900, NET = 14) {
    const [a, b, c, d] = [place(0, 0), place(1, 0), place(1, 1), place(0, 1)];
    const far = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) * shot.scale;
    const w = Math.min(widest, Math.max(8, Math.round(Math.max(far(a, b), far(d, c)))));
    const h = Math.max(6, Math.round((Math.max(far(a, d), far(b, c)) * w) / Math.max(far(a, b), far(d, c), 1)));
    const out = new Uint8Array(w * h * 4);
    // Whether something else lies over it is asked on a coarser net.
    const net = new Uint8Array(NET * NET);
    for (let j = 0; j < NET; j++) for (let i = 0; i < NET; i++) {
      const p = place((i + 0.5) / NET, (j + 0.5) / NET);
      net[j * NET + i] = seen(p.x, p.y) ? 1 : 0;
    }
    let there = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const [u, v] = [(i + 0.5) / w, (j + 0.5) / h];
      const at = (j * w + i) * 4;
      const p = place(u, v);
      if (!net[Math.floor(v * NET) * NET + Math.floor(u * NET)] || !read(p.x, p.y, out, at)) continue;
      out[at + 3] = 255;
      there++;
    }
    return { w, h, px: base64(out), share: there / (w * h), corners: [a, b, c, d].flatMap(({ x, y }) => [Math.round(x), Math.round(y)]) };
  }
  /** Colours along the cream margin. */
  function margin(points, seen) {
    const out = [];
    for (const { x, y } of points) {
      const colour = [0, 0, 0];
      if (seen(x, y) && read(x, y, colour, 0)) out.push(colour);
    }
    return out;
  }
  const sides = (left, top, right, bottom, w, h) => {
    const points = [];
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      points.push([t, -top / 2 / h], [t, 1 + bottom / 2 / h], [-left / 2 / w, t], [1 + right / 2 / w, t]);
    }
    return points;
  };

  /** A paper mesh: `u`, `v` over its picture. The same bend as PAPER_VERTEX. */
  function onPaper({ matrixWorld }, { uSize, uMargin, uBend }) {
    const [{ x: W, y: H, z: thick }, { x: l, y: t, z: r, w: b }, bend] = [uSize.value, uMargin.value, uBend.value];
    const [w, h] = [W - l - r, H - t - b];
    const place = (u, v) => {
      const [x, y] = [l + u * w - W / 2, H / 2 - t - v * h];
      const own = vec(x, y, thick / 2);
      if (Math.abs(bend) > 0.0005) {
        const R = W / bend;
        own.set((R + thick / 2) * Math.sin(x / R), y, (R + thick / 2) * Math.cos(x / R) - R);
      }
      return project(own.applyMatrix4(matrixWorld));
    };
    return { place, edge: sides(l, t, r, b, w, h).map(([u, v]) => place(u, v)) };
  }

  const at = (x, y) => inside.pick.at(x, y, inside.current().pick);
  const meshes = (group, uniform) => {
    const found = [];
    group.traverseVisible(mesh => mesh.material?.uniforms?.[uniform] && found.push(mesh));
    return found;
  };

  window.audit = {
    async quiet() {
      const files = () => performance.getEntriesByType('resource').length;
      for (let same = 0, before = files(); same < 9; ) {
        const moving = inside.draw(0.05);
        await wait(50);
        same = files() === before && !moving ? same + 1 : 0;
        before = files();
      }
    },
    light(around, height) {
      const { lamp } = inside.kit;
      lamp.aim(around, height);
      inside.draw(0);
      return [Math.round(lamp.around.x), Math.round(lamp.height.x)];
    },
    turn(photo) {
      const { rig } = inside.kit;
      rig.lap.target = photo;
      rig.lap.x = photo;
    },
    face(author) {
      inside.kit.rig.face(author);
    },
    /** Draws once at full size and keeps the px. */
    draw() {
      const { renderer } = inside;
      Object.assign(globalThis, { asleep: false });
      inside.draw(0);
      const gl = renderer.getContext();
      const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      if (shot.px.length !== w * h * 4) shot.px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, shot.px);
      Object.assign(globalThis, { asleep: true });
      Object.assign(shot, { w, h, scale: w / inside.kit.layout.width });
      return [w, h];
    },
    /** Photos of the rings. `wanted`: [ring, photo] or null for all that are wide enough to be looked at. */
    rings(least = 40, most = 99) {
      const { pose, model } = inside.kit;
      const found = [];
      pose.rings.forEach((ring, i) => {
        const one = inside.photoFrame();
        for (let photo = 0; photo < PHOTOS; photo++) {
          if (ring.gone === photo) continue;
          inside.writePhoto(pose, i, photo, one);
          const slot = ((((photo - pose.lap + PHOTOS / 2) % PHOTOS) + PHOTOS) % PHOTOS) - PHOTOS / 2;
          if (Math.abs(slot) > most) continue;
          const upright = ring.stand > 0.99 && one.up.y > 0.8;
          let place;
          let edge = [];
          let crop;
          if (upright) {
            const cream = 0.034 * one.height;
            const [w, h] = [one.width - 2 * cream, one.height - 2 * cream];
            const on = (u, v) => project(one.middle.clone().addScaledVector(one.right, (u - 0.5) * w).addScaledVector(one.up, (0.5 - v) * h).addScaledVector(one.out, 0.0055));
            place = on;
            edge = sides(cream, cream, cream, cream, w, h).map(([u, v]) => on(u, v));
            const shape = w / h;
            const shown = [(shape / 1.7778) * Math.min(1, 1.7778 / shape), Math.min(1, 1.7778 / shape)];
            crop = [0.5 - shown[0] / 2, 0.5 - shown[1] / 2, ...shown];
          } else if (ring.stand < 0.01) {
            // Lying, bent along the ring: the top of the photo is on the inside.
            const { uRadius, uShape } = model.rings[i].uniforms;
            const r0 = uRadius.value + ring.grow;
            place = (u, v) => {
              const angle = (slot * TAU) / PHOTOS + (u - 0.5) * (TAU / PHOTOS - 0.009 / r0);
              return project(inside.ringPoint(pose, r0 + (v - 0.5) * one.height, angle, ring.height + 0.004, vec(0, 0, 0)));
            };
            const close = Math.min(0.66, 1.7778 / uShape.value);
            const shown = [(uShape.value / 1.7778) * close, close];
            crop = [0.5 - shown[0] / 2, 0.52 - shown[1] / 2, ...shown];
          } else continue;
          const [a, b] = [place(0, 0.5), place(1, 0.5)];
          if (Math.hypot(a.x - b.x, a.y - b.y) < least) continue;
          const seen = (x, y) => {
            const hit = at(x, y);
            return hit.kind === 'ring' && hit.index === i && (hit.photo === photo || !upright);
          };
          const patch = flat(place, seen, 500);
          if (patch.share < 0.25) continue;
          found.push({ game: i, photo, slot: Math.round(slot * 100) / 100, upright, crop, ...patch, cream: margin(edge, seen) });
        }
      });
      return found;
    },
    /** The large prints on top of each pile. */
    prints() {
      const { front, frame } = inside;
      return frame.prints.flatMap((slab, k) => {
        if (slab.there < 0.99) return [];
        const papers = meshes(front, 'uPicture').map(mesh => ({ mesh, at: project(mesh.position.clone()) }));
        const { mesh } = papers.sort((a, b) => Math.hypot(a.at.x - slab.x, a.at.y - slab.y) - Math.hypot(b.at.x - slab.x, b.at.y - slab.y))[0];
        const { place, edge } = onPaper(mesh, mesh.material.uniforms);
        const seen = () => true;
        return [{ index: k, crop: [0, 0, 1, 1], ...flat(place, seen), cream: margin(edge, seen) }];
      });
    },
    /** Colours all over the sheet of the prompt that lies on top. */
    sheet() {
      const { frame } = inside;
      const { corners: c, there } = frame.sheets[frame.sheetOnTop];
      if (there < 0.99) return null;
      const points = Array.from({ length: 144 }, (_, i) => [((i % 12) + 0.5) / 12, (Math.floor(i / 12) + 0.5) / 12]);
      const mix = (a, b, t) => a + (b - a) * t;
      return margin(points.map(([u, v]) => ({ x: mix(mix(c[0], c[2], u), mix(c[6], c[4], u), v), y: mix(mix(c[1], c[3], u), mix(c[7], c[5], u), v) })), () => true);
    },
    /** The old runs, on the table or in the hand. */
    older() {
      const { scene, frame } = inside;
      const papers = meshes(scene, 'uPicture').map(mesh => ({ mesh, at: project(mesh.position.clone()) }));
      return frame.older.flatMap((slab, index) => {
        const near = papers.sort((a, b) => Math.hypot(a.at.x - slab.x, a.at.y - slab.y) - Math.hypot(b.at.x - slab.x, b.at.y - slab.y))[0];
        if (!near || !near.mesh.material.uniforms.uPicture.value) return [];
        const { x, y, z, w } = near.mesh.material.uniforms.uCrop.value;
        const { place, edge } = onPaper(near.mesh, near.mesh.material.uniforms);
        const seen = (px, py) => {
          const hit = at(px, py);
          return hit.kind === 'older' && hit.index === index;
        };
        const patch = flat(place, seen);
        return patch.share > 0.2 ? [{ index, near: slab.near, crop: [x, y, z, w], ...patch, cream: margin(edge, seen) }] : [];
      });
    },
    /** Takes a picture of the whole page instead, for what the page draws by itself. */
    async take(png) {
      const file = await fetch(`data:image/png;base64,${png}`).then(answer => answer.blob());
      const bitmap = await createImageBitmap(file, { imageOrientation: 'flipY', colorSpaceConversion: 'none' });
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      Object.assign(shot, { w: bitmap.width, h: bitmap.height, scale: bitmap.width / innerWidth, px: data });
    },
    /** The photo cut out in the shape of the circuit. */
    circuit() {
      const image = [...document.querySelectorAll('.track image')].pop();
      const shape = /** @type {SVGPathElement | null} */ (document.querySelector('.track clipPath path'));
      if (!image || !shape) return null;
      const { x, y, width: w, height: h } = image.getBoundingClientRect();
      const from = /** @type {SVGGraphicsElement} */ (document.querySelector('.track__paper')).getScreenCTM().inverse();
      const inShape = (px, py) => [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].every(([dx, dy]) => shape.isPointInFill(new DOMPoint(px + dx, py + dy).matrixTransform(from)));
      return { href: image.getAttribute('href'), crop: [0, 0, 1, 1], cream: [], ...flat((u, v) => ({ x: x + u * w, y: y + v * h }), inShape, 1400, 60) };
    },
    /** Photos that the page lays down as pictures, in whatever perspective. */
    pictures(selector) {
      return [...document.querySelectorAll(selector)].flatMap(image => {
        const paper = image.parentElement;
        const sheet = new DOMMatrix(getComputedStyle(paper).transform);
        const [air, side] = [parseFloat(getComputedStyle(image).paddingTop), parseFloat(getComputedStyle(image).paddingLeft)];
        const [left, top, w, h] = [image.offsetLeft + side, image.offsetTop + air, image.offsetWidth - 2 * side, image.offsetHeight - air];
        const box = paper.parentElement.getBoundingClientRect();
        const onPage = (x, y) => {
          const p = sheet.transformPoint(new DOMPoint(x, y));
          return { x: box.x + p.x / p.w, y: box.y + p.y / p.w };
        };
        if (!w || !image.naturalWidth || paper.hidden) return [];
        const seen = (x, y) => x > 0 && y > 0 && x < innerWidth && y < innerHeight;
        const edge = sides(left, top, left, top, w, h).map(([u, v]) => onPage(left + u * w, top + v * h));
        const patch = flat((u, v) => onPage(left + u * w, top + v * h), seen);
        return patch.share > 0.2 ? [{ src: new URL(image.src).pathname, z: Number(paper.style.zIndex) || 0, crop: [0, 0, 1, 1], ...patch, cream: margin(edge, seen) }] : [];
      });
    },
    /** Px of the globe or of the open planet, each with its place on the map. */
    ball(across = 260) {
      const { kit, scene } = inside;
      const { light, camera } = kit;
      const open = light.uPeel.value > 9;
      const [mesh] = meshes(scene, open ? 'uNowTurn' : 'uPaper');
      const [middle, eye, ray] = [light.uBall.value, camera.lens.position, vec(0, 0, 0)];
      const turn = open ? mesh.material.uniforms.uNowTurn.value : null;
      const toOwn = open ? null : mesh.matrixWorld.clone().invert();
      const c = project(middle.clone());
      const r = (camera.focal / camera.distance) * 1.12;
      const step = (2 * r) / across;
      const out = [];
      const colour = [0, 0, 0];
      const divide = open ? mesh.material.uniforms.uDivide.value : 10;
      for (let y = c.y - r; y < c.y + r; y += step) for (let x = c.x - r; x < c.x + r; x += step) {
        camera.ray(x, y, ray);
        const from = eye.clone().sub(middle);
        const way = ray.clone();
        if (open) {
          from.applyMatrix3(light.uBallIn.value);
          way.applyMatrix3(light.uBallIn.value);
        }
        const [a, b, k] = [way.dot(way), from.dot(way), from.dot(from) - 1];
        if (b * b < a * k) continue;
        const s = from.addScaledVector(way, (-b - Math.sqrt(b * b - a * k)) / a);
        const kind = at(x, y).kind;
        if (kind !== 'wedge' && kind !== 'planet') continue;
        const rim = -s.clone().normalize().dot(way.normalize());
        let side = 0;
        if (open && divide < 9) {
          const v = s.clone().applyMatrix3(light.uPeelView.value.clone().transpose());
          side = Math.atan2(v.x, v.z) > divide ? 1 : 0;
        }
        const q = open ? s.applyMatrix3(turn) : s.add(middle).applyMatrix4(toOwn).normalize();
        if (!read(x, y, colour, 0)) continue;
        out.push(0.5 + Math.atan2(q.x, q.z) / TAU, 0.5 - Math.asin(Math.max(-1, Math.min(1, q.y))) / Math.PI, ...colour, rim, side, (x - c.x) / r, (y - c.y) / r);
      }
      return { open, r, each: 9, px: base64(new Uint8Array(new Float32Array(out).buffer)) };
    }
  };
})();
