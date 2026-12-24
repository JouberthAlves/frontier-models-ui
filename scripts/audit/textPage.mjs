// What the audits ask of the page itself. Everything here runs inside the browser.
export function installAudit() {
  let asked = 0;
  const request = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => {
    asked = performance.now();
    return request(callback);
  };

  // Animations end at once instead of not being there: the photos of the still version wait for their end.
  const STILL = '*, *::before, *::after { transition: none !important; animation-duration: 1ms !important; animation-delay: 0s !important; caret-color: transparent !important; }';
  const ink = color => `
    body *, body *::before, body *::after { color: ${color} !important; -webkit-text-fill-color: ${color} !important; text-decoration-color: ${color} !important; }
    .icon { stroke: ${color} !important; }`;
  const paints = { seen: STILL, hidden: STILL + ink('transparent'), marked: STILL + ink('#f0f') };
  const sheet = document.createElement('style');

  const shows = element => {
    let opacity = 1;
    for (let at = element; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      // Only for who listens to the page.
      if (style.clipPath === 'inset(50%)') return 0;
      opacity *= Number(style.opacity);
    }
    return opacity;
  };
  /** How much the transforms over an element change the size of its letters. */
  const grown = element => {
    let scale = 1;
    for (let at = element; at; at = at.parentElement) {
      const { transform } = getComputedStyle(at);
      if (transform === 'none') continue;
      const { a, b, c, d } = new DOMMatrix(transform);
      scale *= Math.sqrt(Math.abs(a * d - b * c));
    }
    return scale;
  };
  const named = element => {
    const own = at => (at.id && !/^pile/.test(at.id) ? `#${at.id}` : at.classList.length ? `.${at.classList[0]}` : at.localName);
    const path = [own(element)];
    for (let at = element.parentElement; at && path.length < 3 && at !== document.body; at = at.parentElement) if (at.classList.length) path.unshift(own(at));
    return path.join(' ');
  };
  /** A paper of the studio lies over this line and the page cuts it there: it is not meant to be read whole. */
  const covered = (element, { left, top, right, bottom }) => {
    for (let at = element; at && at !== document.body; at = at.parentElement) {
      const path = /^path\(evenodd, "(.+)"\)$/.exec(getComputedStyle(at).clipPath)?.[1];
      if (!path) continue;
      const own = at.getBoundingClientRect();
      const pen = document.createElement('canvas').getContext('2d');
      const cut = new Path2D(path);
      for (const share of [0, 0.25, 0.5, 0.75, 1]) for (const y of [top, bottom]) if (!pen.isPointInPath(cut, left + (right - left) * share - own.left, y - own.top, 'evenodd')) return true;
    }
    return false;
  };
  const boxOf = ({ left, top, right, bottom }) => ({ left, top, right, bottom });

  const common = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  /** The boxes that cut what is in them, from the inside out, and in which direction each one slides. */
  function cutsOf(element) {
    const cuts = [];
    for (let at = element; at && at !== document.documentElement; at = at.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(at);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const slides = [at.scrollWidth > at.clientWidth + 1 && /auto|scroll/.test(overflowX), at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(overflowY)];
      cuts.push({ by: named(at), slides, box: boxOf(at.getBoundingClientRect()) });
    }
    return cuts;
  }

  /** Every line of text and every icon that is not hidden, with what can cut it. */
  function pieces() {
    const found = [];
    const add = (element, text, rects, size) => {
      const style = getComputedStyle(element);
      const opacity = shows(element);
      if (style.visibility === 'hidden' || opacity < 0.05 || element.closest('.hidden, .readable, script, style, [hidden]')) return;
      const cuts = cutsOf(element);
      const control = element.closest('a, button, [role=slider]');
      const block = blockOf(element);
      const path = [];
      for (let at = element; at && at !== document.body; at = at.parentElement) path.push(...[...at.classList].map(name => `.${name}`));
      for (const rect of rects) {
        if (covered(element, rect)) continue;
        found.push({ text, where: named(element), color: style.color, opacity, size, weight: Number(style.fontWeight), box: boxOf(rect), cuts, block, path: path.join(' '), control: control ? controls.indexOf(control) : -1, id: found.length, element: elements.push(element) - 1 });
      }
    };
    const elements = [];
    const blocks = [];
    /** The paragraph, the title or the item that a word is part of. */
    const blockOf = element => {
      const block = element.closest('h1, h2, h3, p, dd, dt, .button, .ink-link, .sheet__whole, li, a, button') ?? element;
      const text = block.closest('p, dd, h1, h2, h3') ?? block;
      return blocks.includes(text) ? blocks.indexOf(text) : blocks.push(text) - 1;
    };
    const controls = [...document.querySelectorAll('a, button')];
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      const text = node.nodeValue?.trim();
      if (!text) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter(({ width, height }) => width > 1 && height > 1);
      if (rects.length) add(node.parentElement, text.slice(0, 60), rects, parseFloat(getComputedStyle(node.parentElement).fontSize) * grown(node.parentElement));
    }
    document.querySelectorAll('.icon').forEach(icon => {
      const rect = icon.getBoundingClientRect();
      if (rect.width) add(icon, '(icon)', [rect], 0);
    });
    const tags = [...document.querySelectorAll('.tag, .guide__tag, .menu__tag, .names__tag, .zones__tag, .scenes__tag, .button, .ledge span')]
      .filter(tag => shows(tag) > 0.05 && tag.getBoundingClientRect().width > 1 && getComputedStyle(tag).visibility !== 'hidden')
      .map(tag => ({ where: named(tag), box: boxOf(tag.getBoundingClientRect()), holds: found.filter(({ element }) => tag.contains(elements[element])).map(({ id }) => id) }));
    const presses = controls
      .filter(control => getComputedStyle(control).visibility !== 'hidden' && !control.closest('[inert], .hidden, [hidden]') && shows(control) > 0.05 && control.getBoundingClientRect().width > 1)
      .map(control => ({ id: controls.indexOf(control), block: blockOf(control), where: named(control), box: cutsOf(control).reduce((left, { box }) => common(left, box), boxOf(control.getBoundingClientRect())) }))
      .filter(({ box }) => box.right > box.left && box.bottom > box.top);
    return { found, tags, presses, spills: document.documentElement.scrollWidth - window.innerWidth };
  }

  window.audit = {
    /** After a press or a turn of the window: the page has answered, and the studio was asked for a frame if it needs one. */
    turn: () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    quiet: ms => performance.now() - asked > ms,
    paint(how) {
      sheet.textContent = paints[how] ?? '';
      if (!sheet.isConnected) document.head.append(sheet);
    },
    pieces,
    step({ press, keys, at = 0, key, times, scroll, wheel }) {
      if (wheel) return void window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 * wheel }));
      if (scroll) return void document.querySelector(scroll)?.scrollTo(0, 1e4);
      const element = document.querySelectorAll(press ?? keys)[at];
      if (!element) return `nothing at ${press ?? keys} ${at}`;
      if (press) element.click();
      else for (let i = 0; i < times; i++) element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      return null;
    },
    /** By the keyboard of the page: the lamp goes as far as it can in a direction, from where it starts. */
    light(pushes) {
      const handle = document.querySelector('[data-piece="light"]');
      if (!handle) return;
      for (const key of ['Home', ...pushes]) handle.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    }
  };
}
