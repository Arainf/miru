// Runs the page's motion: the board follows the scroll, and headings and pictures open in lines, as the logo is drawn.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Vector2, Vector4 } from 'three';
import { createBoard } from './board.js';

gsap.registerPlugin(ScrollTrigger);
const $ = (q, from = document) => from.querySelector(q);
const $$ = (q, from = document) => [...from.querySelectorAll(q)];

const picture = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

/** Headings and pictures below the opening. */
export function reveal() {
  for (const el of $$('[data-lines]'))
    gsap.fromTo(
      el,
      { '--open': '0%' },
      {
        '--open': '100%',
        duration: 0.9,
        ease: 'power2.inOut',
        scrollTrigger: { trigger: el, start: 'top 86%', once: true },
        // A mask costs something on every repaint, so it goes once everything shows.
        onComplete: () => el.classList.add('opened'),
      },
    );
  // The feature that is being read decides what the screen beside it shows.
  const monitor = $('.monitor img');
  const jobs = $$('.jobs article');
  let shown = 0;
  jobs[0].classList.add('on');
  jobs.forEach((job, i) =>
    ScrollTrigger.create({
      trigger: job,
      start: 'top 50%',
      end: 'bottom 50%',
      onToggle: ({ isActive }) => {
        if (!isActive || i === shown) return;
        jobs[shown].classList.remove('on');
        job.classList.add('on');
        shown = i;
        if (monitor.offsetParent) turnPicture(monitor, `img/app/${job.dataset.img}.webp`);
      },
    }),
  );
}

const SLATS = 14;
const running = new WeakMap();
/** Turns a picture to another one, slat by slat from the top. The picture's box must be positioned. */
export async function turnPicture(img, src) {
  running.get(img)?.();
  const from = img.currentSrc || img.src;
  let current = true;
  running.set(img, () => (current = false));
  const next = new Image();
  next.src = src;
  await next.decode().catch(() => {});
  if (!current) return;
  const box = img.parentElement;
  const style = getComputedStyle(img);
  const h = box.clientHeight / SLATS;
  // The same crop as `object-fit: cover` gives the picture.
  const ratio = next.naturalWidth / next.naturalHeight || 16 / 9;
  const w = Math.max(box.clientWidth, box.clientHeight * ratio);
  const x = style.objectPosition.startsWith('0') ? 0 : (box.clientWidth - w) / 2;
  const slats = Object.assign(document.createElement('div'), { className: 'slats' });
  for (let i = 0; i < SLATS; i++) {
    const slat = document.createElement('i');
    slat.style.cssText = `top:${i * h}px;height:${h + 0.6}px`;
    for (const [url, turn] of [[from, ''], [src, 'rotateX(90deg) ']]) {
      const face = document.createElement('b');
      face.style.cssText = `background:url("${url}") ${x}px ${-i * h}px / ${w}px auto;transform:${turn}translateZ(${h / 2}px)`;
      slat.append(face);
    }
    slats.append(slat);
  }
  box.append(slats);
  img.src = src;
  const motion = gsap.fromTo(
    slats.children,
    { z: -h / 2, rotateX: 0 },
    {
      z: -h / 2,
      rotateX: -90,
      duration: 0.62,
      stagger: 0.034,
      ease: 'power2.inOut',
      onComplete: () => slats.remove(),
    },
  );
  running.set(img, () => {
    current = false;
    motion.kill();
    slats.remove();
  });
}

// --- the reads: a viewfinder around every number, and a tag with what Miru read
const TAGGED = /^(timer|\w+Kills|(blue|red)Gold|\w+Turrets|\w+Kda)$/;
function readsPicture(CLIP) {
  const source = Object.assign(document.createElement('canvas'), { width: 1920, height: 1200 });
  const pen = source.getContext('2d');
  const items = CLIP.map(({ id, box: [x, y, w, h], reads }) => {
    const [a, b, c, d] = [x - 5, y - 5, x + w + 5, y + h + 5];
    if (!TAGGED.test(id)) return { reads, frame: [a, b, c, d], area: { x: a - 4, y: b - 4, w: c - a + 8, h: d - b + 8 } };
    const side = id.endsWith('Kda') ? (id.startsWith('blue') ? 1 : -1) : 0;
    const tw = side ? 82 : Math.max(w + 12, 38);
    const tx = side ? (side > 0 ? c + 6 : a - 6 - tw) : x + w / 2 - tw / 2;
    const ty = side ? y + h / 2 - 18 : d + 5;
    const left = Math.min(a, tx) - 4;
    const top = Math.min(b, ty) - 4;
    return {
      reads,
      frame: [a, b, c, d],
      tag: [tx, ty, tw, 36],
      area: { x: left, y: top, w: Math.max(c, tx + tw) + 4 - left, h: Math.max(d, ty + 36) + 4 - top },
    };
  });
  let shown = '';
  return {
    source,
    areas: items.map((i) => i.area),
    /** Draws what was read at this moment of the clip. Returns whether anything changed. */
    at(seconds) {
      const texts = items.map((i) => i.reads.findLast(([t]) => t <= seconds + 0.02)?.[1] ?? i.reads[0][1]);
      if (texts.join() === shown) return false;
      shown = texts.join();
      pen.clearRect(0, 0, 1920, 1200);
      pen.lineWidth = 4;
      pen.strokeStyle = pen.fillStyle = '#f5b400';
      pen.textAlign = 'center';
      items.forEach(({ frame: [a, b, c, d], tag }, i) => {
        const l = Math.min(c - a, d - b) * 0.4;
        pen.beginPath();
        for (const [x, y, sx, sy] of [[a, b, 1, 1], [c, b, -1, 1], [c, d, -1, -1], [a, d, 1, -1]]) {
          pen.moveTo(x, y + l * sy);
          pen.lineTo(x, y);
          pen.lineTo(x + l * sx, y);
        }
        pen.stroke();
        if (!tag) return;
        pen.fillStyle = '#f5b400';
        pen.fillRect(...tag);
        pen.fillStyle = '#1f1e1c';
        pen.font = "32px 'Bebas Neue'";
        pen.fillText(texts[i], tag[0] + tag[2] / 2, tag[1] + 30);
      });
      return true;
    },
  };
}

/** The first and last side of the board: Miru's name on a chalk plate. */
async function wordPicture() {
  const word = await picture('img/miru-word.svg');
  const c = Object.assign(document.createElement('canvas'), { width: 1920, height: 1200 });
  const pen = c.getContext('2d');
  pen.fillStyle = '#fbfaf7';
  pen.fillRect(0, 0, 1920, 1200);
  const w = 1240;
  const h = (w * 121.75) / 305.82;
  pen.drawImage(word, (1920 - w) / 2, (1200 - h) / 2, w, h);
  return c;
}

export async function board({ CLIP, video, choose, tabs, wantsVideo }) {
  const canvas = $('#board');
  const it = createBoard(canvas);
  const [word, game, stream] = await Promise.all([
    wordPicture(),
    picture('img/hero-game.webp'),
    picture('img/hero-stream.webp'),
    document.fonts.load("32px 'Bebas Neue'"),
  ]);
  const plate = it.picture(word);
  it.pictures.push(plate, it.picture(game), it.picture(stream), null, null, null, null, plate, it.picture(stream));
  // The clip holds both views in one picture, game above and stream below, so they can never drift apart.
  const top = new Vector4(1, 0.5, 0, 0.5);
  const bottom = new Vector4(1, 0.5, 0, 0);
  video.addEventListener(
    'playing',
    () => {
      const { texture } = it.video(video, top);
      it.pictures[1] = { texture, crop: top };
      it.pictures[2] = it.pictures[8] = { texture, crop: bottom };
    },
    { once: true },
  );
  const screens = () =>
    ['lineup', 'draft', 'ingame', 'results'].forEach((name, i) =>
      picture(`img/${name}.webp`).then((img) => (it.pictures[3 + i] = it.picture(img))),
    );
  ScrollTrigger.create({ trigger: '.flow', start: 'top 300%', once: true, onEnter: screens });

  const reads = readsPicture(CLIP);
  reads.at(0);
  const redraw = it.setReads(reads.source, reads.areas);

  // --- three places: the opening, the four screens and the download. Each has its own pose.
  const still = { roll: 0, lift: 0, found: 0, mirror: 0, pitch: 0, height: 9, turn: 0 };
  const intro = { turn: 0 };
  const a = { ...still, height: 10, mirror: 1 };
  const b = { ...still };
  const c = { ...still, height: 10 };
  const zones = [
    { el: $('.hero .pin'), pose: a, first: 0, extra: intro },
    { el: $('.flow .pin'), pose: b, first: 2 },
    { el: $('.get'), pose: c, first: 6 },
  ];
  const flow = $('.flow');
  const plateBox = $('.plate');

  const media = gsap.matchMedia();
  media.add({ wide: '(min-width: 901px)', narrow: '(max-width: 900px)' }, ({ conditions: { wide } }) => {
    const cover = () => Math.max(1.03, (canvas.clientHeight / canvas.clientWidth) * 1.6 * 1.03);

    // Opening: the numbers lift off the game, then the slats turn it into the stream.
    Object.assign(
      a,
      wide
        ? { fill: 0.62, x: 0.4, y: 0.06, yaw: -0.5, pitch: 0.05 }
        : { fill: 1.16, x: 0.1, y: 0.5, yaw: -0.38, pitch: 0.05 },
      { lift: 0, found: 0, turn: 0, mirror: 1 },
    );
    const open = gsap.timeline({
      defaults: { ease: 'power1.inOut' },
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom bottom', scrub: 0.7 },
    });
    open
      .to('.hero .first', { autoAlpha: 0, x: wide ? -70 : 0, y: wide ? 0 : -30, duration: 9 }, 5)
      .to(a, wide ? { fill: 0.66, x: 0.36, y: 0.05, yaw: 0.4, pitch: 0.1, duration: 26 } : { fill: 1.34, x: -0.06, y: 0.36, yaw: 0.36, duration: 26 }, 5)
      .to(a, { found: 1, duration: 11 }, 17)
      .to(a, { lift: 1.5, duration: 18 }, 18)
      .fromTo('.beat-1', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 7 }, 23)
      .to(a, { yaw: wide ? 0.24 : 0.2, duration: 14, ease: 'none' }, 34)
      .to('.beat-1', { autoAlpha: 0, y: -40, duration: 6 }, 46)
      .to(a, { lift: 0, duration: 9, ease: 'power2.in' }, 45)
      .to(a, { found: 0, duration: 4 }, 54)
      .to(a, { turn: 1, duration: 22, ease: 'none' }, 53)
      .to(a, wide ? { yaw: -0.36, x: 0.37, pitch: 0.04, duration: 24 } : { yaw: -0.3, x: 0.05, duration: 24 }, 52)
      .fromTo('.beat-2', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 7 }, 60)
      .to('.beat-2', { autoAlpha: 0, y: -40, duration: 6 }, 82)
      .to(a, { fill: wide ? cover : 1, x: 0, y: wide ? 0 : 0.1, yaw: 0, pitch: 0, mirror: 0, duration: 16 }, 82)
      .to('.hero .bar, #play', { autoAlpha: 0, duration: 6 }, 84)
      .to({}, { duration: 5 }, 98);

    // Four screens: with every turn, the teams' colours open behind the board.
    Object.assign(b, wide ? { fill: 0.6, x: 0.34, y: 0, yaw: -0.42, pitch: 0.04 } : { fill: 1.06, x: 0, y: 0.34, yaw: -0.3 }, {
      turn: 0,
    });
    const step = 20;
    const through = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: '.flow',
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.6,
      },
    });
    through
      .to('.flow .first', { autoAlpha: 0, y: -40, duration: 6 }, 8)
      .fromTo('.flow .turns', { autoAlpha: 0 }, { autoAlpha: 1, duration: 6 }, 14);
    [0, 1, 2, 3].forEach((i) => {
      const at = 8 + i * step;
      through.to(b, { turn: i + 1, duration: 11 }, at);
      through.fromTo(`.flood i:nth-child(${i + 1})`, { '--open': '0%' }, { '--open': '100%', duration: 9, ease: 'power1.inOut' }, at + 1);
      // The words change while they are out of sight.
      if (i > 0)
        through
          .to('.flow .turns', { opacity: 0, duration: 2.5 }, at + 0.5)
          .to('.flow .turns', { opacity: 1, duration: 2.5 }, at + 7.5);
      if (wide)
        through.to(b, { yaw: [-0.24, -0.38, -0.2, -0.3][i], pitch: [0.02, 0.07, 0.02, 0.04][i], duration: 13, ease: 'sine.inOut' }, at);
    });
    through.to({}, { duration: 8 });
    // A press on a screen's name goes to the moment the board shows it.
    const jump = tabs.map((_, i) => () => {
      const { start, end } = through.scrollTrigger;
      const moment = (8 + i * step + 14) / through.duration();
      scrollTo({ top: start + (end - start) * moment, behavior: 'smooth' });
    });
    tabs.forEach((t, i) => t.addEventListener('click', jump[i]));

    // Download: back to Miru's name.
    Object.assign(c, { yaw: wide ? -0.34 : -0.26, pitch: 0.05, turn: 0 });
    gsap.to(c, {
      turn: 1,
      ease: 'none',
      scrollTrigger: { trigger: '.get', start: 'top 75%', end: 'top 5%', scrub: 0.6 },
    });
    return () => tabs.forEach((t, i) => t.removeEventListener('click', jump[i]));
  });

  // --- the pointer turns the slats under it, to look at the other side
  const point = new Vector2(9, 9);
  let touched = -1e4;
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    point.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / canvas.clientHeight) * 2);
    touched = performance.now();
  });
  document.documentElement.addEventListener('pointerleave', () => point.set(9, 9));

  let near = null;
  let width = 0;
  let last = performance.now();
  let wave = 2.6;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const vh = canvas.clientHeight;
    const zone = zones.find(({ el }) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < vh;
    });
    if (zone !== near) {
      near = zone;
      canvas.style.visibility = zone ? 'visible' : 'hidden';
      // The clip only plays where it can be seen.
      if (zone && zone !== zones[1] && wantsVideo()) video.play().catch(() => {});
      else video.pause();
    }
    if (!zone) return;
    if (canvas.clientWidth !== width || canvas.clientHeight !== it.seen) {
      width = canvas.clientWidth;
      it.seen = canvas.clientHeight;
      it.resize();
    }
    if (zone === zones[1]) {
      // Read from the board, which arrives a moment after the scroll does.
      const i = Math.floor(b.turn + 0.5) - 1;
      if (flow.dataset.screen !== `${i}`) {
        flow.dataset.screen = i;
        if (i >= 0) choose(tabs[i], true);
      }
    }
    const { pose, first, extra } = zone;
    Object.assign(it.pose, pose, { turn: first + pose.turn + (extra?.turn ?? 0) });
    if (zone === zones[2]) {
      const r = plateBox.getBoundingClientRect();
      it.pose.fill = r.width / canvas.clientWidth;
      it.pose.x = ((r.left + r.width / 2) / canvas.clientWidth) * 2 - 1;
      it.pose.y = 1 - ((r.top + r.height / 2) / vh) * 2;
    } else {
      // The board comes and goes with its section.
      it.pose.y -= (zone.el.getBoundingClientRect().top / vh) * 2;
    }
    const ease = 1 - Math.exp(-dt * 6);
    const looking = point.x < 2;
    it.lean.yaw += ((looking ? point.x * 0.05 : 0) - it.lean.yaw) * ease;
    it.lean.pitch += ((looking ? -point.y * 0.03 : 0) - it.lean.pitch) * ease;

    const { uHover, uHoverRow } = it.uniforms;
    const whole = Math.abs(it.pose.turn - Math.round(it.pose.turn)) < 0.01;
    const row = looking && whole ? it.rowAt(point) : null;
    if (row !== null) {
      if (uHover.value < 0.05) uHoverRow.value = row;
      uHoverRow.value += (row - uHoverRow.value) * (1 - Math.exp(-dt * 14));
      uHover.value += (1 - uHover.value) * ease;
      wave = 5;
    } else if (whole && zone === zones[0] && it.pose.turn === 1 && now - touched > 1500 && pose.found < 0.01) {
      // Nobody is touching it: now and then the other side runs down the board by itself.
      wave -= dt;
      if (wave < 0) {
        uHover.value = 1;
        uHoverRow.value = -8 - wave * 21;
        if (uHoverRow.value > it.rows + 8) wave = 5;
      } else uHover.value += (0 - uHover.value) * ease;
    } else uHover.value += (0 - uHover.value) * ease;

    if (pose.found > 0 && reads.at(video.currentTime)) redraw();
    it.render();
  }
  requestAnimationFrame(frame);
  gsap.to(intro, { turn: 1, duration: 1.9, delay: 0.5, ease: 'power1.inOut' });
  document.fonts.ready.then(() => ScrollTrigger.refresh());
}
