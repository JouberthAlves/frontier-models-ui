/* global window, GPUSupportedFeatures, GPUDevice, GPURenderPassEncoder, GPUCanvasContext */
// Runs in the page of a WebGPU project, before its own code. The project keeps its renderer; this keeps what it hands to
// the graphics card, so that one planet can be drawn again with the same maps, numbers and shader, laid flat.

export function probe() {
  const seen = (window.seen = { device: null, draws: new Map(), canvas: null, only: null });

  // Frames only on demand: without a graphics card each one takes seconds, so the clock of the project cannot be the real one.
  let queue = [];
  let id = 0;
  let now = 1000;
  window.requestAnimationFrame = fn => {
    id += 1;
    queue.push([id, fn]);
    return id;
  };
  window.cancelAnimationFrame = which => { queue = queue.filter(([n]) => n !== which); };
  performance.now = () => now;
  seen.step = async (frames = 1, ms = 16.7) => {
    for (let i = 0; i < frames; i += 1) {
      const due = queue;
      queue = [];
      now += ms;
      for (const [, fn] of due) fn(now);
      await new Promise(done => setTimeout(done, 0));
    }
    await seen.device?.queue.onSubmittedWorkDone();
  };

  // The software card offers these and is slower, or wrong, with them.
  const has = GPUSupportedFeatures.prototype.has;
  GPUSupportedFeatures.prototype.has = function (feature) { return !/compression|timestamp/.test(feature) && has.call(this, feature); };

  const wrap = (type, name, fn) => {
    const was = type.prototype[name];
    type.prototype[name] = function (...args) { return fn.call(this, was, args); };
  };
  // The canvas of a page without a window never shows: draw into a texture that can be read back.
  wrap(GPUCanvasContext, 'configure', function (was, [setup]) {
    this.setup = setup;
    was.call(this, setup);
  });
  wrap(GPUCanvasContext, 'getCurrentTexture', function () {
    const { width, height } = this.canvas;
    if (!this.own || this.own.width !== width || this.own.height !== height) {
      this.own = this.setup.device.createTexture({ size: [width, height], format: this.setup.format, usage: 17 });
    }
    return (seen.canvas = this.own);
  });
  wrap(GPUDevice, 'createShaderModule', function (was, [setup]) {
    seen.device = this;
    return Object.assign(was.call(this, setup), { code: setup.code });
  });
  wrap(GPUDevice, 'createRenderPipeline', function (was, [setup]) { return Object.assign(was.call(this, setup), { setup }); });
  wrap(GPUDevice, 'createRenderPipelineAsync', function (was, [setup]) {
    return was.call(this, setup).then(pipe => Object.assign(pipe, { setup }));
  });

  const passes = new WeakMap();
  const stateOf = pass => {
    if (!passes.has(pass)) passes.set(pass, { groups: [] });
    return passes.get(pass);
  };
  wrap(GPURenderPassEncoder, 'setPipeline', function (was, [pipe]) {
    stateOf(this).pipe = pipe;
    was.call(this, pipe);
  });
  wrap(GPURenderPassEncoder, 'setBindGroup', function (was, args) {
    stateOf(this).groups[args[0]] = args[1];
    was.apply(this, args);
  });
  const drawn = (pass, first) => {
    const { pipe, groups } = stateOf(pass);
    if (!pipe?.setup) return;
    const { vertex, fragment } = pipe.setup;
    const key = `${vertex.entryPoint}/${fragment?.entryPoint}`;
    if (!seen.draws.has(key)) seen.draws.set(key, []);
    const list = seen.draws.get(key);
    list.push({ pipe, groups: [...groups], first, code: vertex.module.code });
    if (list.length > 300) list.splice(0, 150);
  };
  wrap(GPURenderPassEncoder, 'draw', function (was, args) {
    drawn(this, args[3] ?? 0);
    was.apply(this, args);
  });
  wrap(GPURenderPassEncoder, 'drawIndexed', function (was, args) {
    drawn(this, args[4] ?? 0);
    was.apply(this, args);
  });

  const base64 = buffer => {
    const bytes = new Uint8Array(buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return btoa(text);
  };
  const read = async (texture, width, height, size) => {
    const row = Math.ceil((width * size) / 256) * 256;
    const buffer = seen.device.createBuffer({ size: row * height, usage: 9 });
    const encoder = seen.device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: row }, [width, height]);
    seen.device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(1);
    const data = base64(buffer.getMappedRange());
    buffer.destroy();
    return { width, height, row, data, format: texture.format };
  };

  // What the projects need to say how a planet sits on the screen.
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => a.map((v, k) => v - b[k]);
  const unit = v => v.map(x => x / Math.hypot(...v));
  /** A vector turned by a quaternion, x y z w. */
  const turn = ([x, y, z, w], v) => {
    const t = cross([x, y, z], v).map(k => 2 * k);
    const u = cross([x, y, z], t);
    return v.map((k, i) => k + w * t[i] + u[i]);
  };
  /** A vector turned around an axis. */
  const around = (v, axis, angle) => {
    const side = cross(axis, v);
    return v.map((k, i) => k * Math.cos(angle) + side[i] * Math.sin(angle));
  };
  Object.assign(seen, { dot, cross, sub, unit, turn, around });
  /** Planet to view, 3 x 3, row major. `axes`: its 90 degrees east, its north and its longitude 0 in the world; `view`: right, up and to the eye. */
  seen.pose = (axes, view) => view.flatMap(row => axes.map(axis => dot(axis, row)));

  /** The last frame of the project, as it would be on the screen. */
  seen.frame = () => read(seen.canvas, seen.canvas.width, seen.canvas.height, 4);

  /** A draw call of the last frames. `mark`: text of its shader, `by`: its entry points, `index`: its first instance. */
  const find = ({ mark, by, at = -1, index }) =>
    [...seen.draws]
      .filter(([key]) => !by || key === by)
      .flatMap(([, list]) => list)
      .filter(draw => draw.code.includes(mark) && (index === undefined || draw.first === index) && (!seen.only || draw.groups.includes(seen.only)))
      .at(at);
  seen.code = draw => find(draw)?.code;

  /** Draws it again with another shader, over a whole texture: linear light, 16 bits per channel. */
  seen.flat = async ({ draw, instance, code, width, height, parts }) => {
    const from = find(draw);
    if (!from) throw new Error(`no draw with ${draw.mark}`);
    const device = seen.device;
    const module = device.createShaderModule({ code });
    const wrong = (await module.getCompilationInfo()).messages.filter(message => message.type === 'error');
    if (wrong.length) throw new Error(wrong.map(m => `${m.lineNum}:${m.linePos} ${m.message}\n${code.split('\n')[m.lineNum - 1]}`).join('\n'));
    const pipe = await device.createRenderPipelineAsync({
      layout: from.pipe.setup.layout,
      vertex: { module, entryPoint: 'flatV' },
      fragment: { module, entryPoint: 'flatF', targets: [{ format: 'rgba16float' }] }
    });
    const texture = device.createTexture({ size: [width, height], format: 'rgba16float', usage: 17 });
    // In bands: a single long draw makes the browser give the card up.
    for (let i = 0; i < parts; i += 1) {
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: texture.createView(), loadOp: i ? 'load' : 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }]
      });
      pass.setPipeline(pipe);
      from.groups.forEach((group, k) => group && pass.setBindGroup(k, group));
      pass.setScissorRect(0, (i * height) / parts, width, height / parts);
      pass.draw(3, 1, 0, instance ?? from.first);
      pass.end();
      device.queue.submit([encoder.finish()]);
      await device.queue.onSubmittedWorkDone();
    }
    const out = await read(texture, width, height, 8);
    texture.destroy();
    return out;
  };
}
