import { CLIP } from './clip.js';
import { NUMBERS } from './numbers.js';

const $ = (q, from = document) => from.querySelector(q);
const $$ = (q, from = document) => [...from.querySelectorAll(q)];
const root = document.documentElement;
/** The 3D board shows the clip; the flat page draws it on the two canvases under the slanted bar. */
const inThree = () => root.classList.contains('three');

// --- opening: a viewfinder around every number, a tag with what Miru read, and the bar between game and stream
const TAGGED = /^(timer|\w+Kills|(blue|red)Gold|\w+Turrets|\w+Kda)$/;
$('.boxes').innerHTML = CLIP.map(({ id, box: [x, y, w, h] }, i) => {
  const l = Math.min(w, h) * 0.45;
  const [a, b, c, d] = [x - 5, y - 5, x + w + 5, y + h + 5];
  const path = `<path style="--i:${i}" d="M${a} ${b + l}V${b}H${a + l}M${c - l} ${b}H${c}V${b + l}M${c} ${d - l}V${d}H${c - l}M${a + l} ${d}H${a}V${d - l}"/>`;
  if (!TAGGED.test(id)) return path;
  // Under the numbers at the top, beside the players' own.
  const side = id.endsWith('Kda') ? (id.startsWith('blue') ? 1 : -1) : 0;
  const tw = side ? 78 : Math.max(w + 10, 34);
  const tx = side ? (side > 0 ? c + 6 : a - 6 - tw) : x + w / 2 - tw / 2;
  const ty = side ? y + h / 2 - 17 : d + 5;
  return `${path}<g data-id="${id}"><rect x="${tx}" y="${ty}" width="${tw}" height="34"/><text x="${tx + tw / 2}" y="${ty + 28}" text-anchor="middle"></text></g>`;
}).join('');
const tags = CLIP.filter((c) => TAGGED.test(c.id)).map((c) => ({
  ...c,
  g: $(`[data-id=${c.id}]`),
  text: $(`[data-id=${c.id}] text`),
}));
function tagsAt(seconds) {
  for (const { reads, g, text } of tags) {
    const now = reads.findLast(([at]) => at <= seconds + 0.02)?.[1] ?? reads[0][1];
    if (text.textContent === now) continue;
    const first = !text.textContent;
    text.textContent = now;
    if (first) continue;
    g.classList.remove('new');
    void g.getBBox();
    g.classList.add('new');
  }
}
tagsAt(0);

// The clip holds both views in one picture, game above and stream below, so they can never drift apart.
const clip = $('#clip');
const views = [$('#game'), $('#stream')].map((c) => c.getContext('2d'));
let lastTime = 0;
function draw(time) {
  const h = clip.videoHeight / 2;
  views.forEach((v, i) => v.drawImage(clip, 0, h * i, clip.videoWidth, h, 0, 0, 1440, 900));
  tagsAt(time);
  // Starting over: the stream opens in lines again.
  if (time < lastTime - 1) {
    const after = $('.after');
    after.classList.remove('again');
    void after.offsetWidth;
    after.classList.add('again');
  }
  lastTime = time;
}
const eachFrame = clip.requestVideoFrameCallback
  ? (next) => clip.requestVideoFrameCallback((_, { mediaTime }) => next(mediaTime))
  : (next) => requestAnimationFrame(() => next(clip.currentTime));
(function loop() {
  eachFrame((time) => {
    if (clip.readyState >= 2 && !inThree()) draw(time);
    loop();
  });
})();

const play = $('#play');
const label = () => (play.textContent = clip.paused ? 'Play the video' : 'Pause the video');
play.hidden = false;
label();
// Someone who asked for less motion or less data starts it themselves. Without a clip, the still pictures stay.
let wanted =
  !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
const start = () => clip.play().catch(() => {});
clip.addEventListener('play', label);
clip.addEventListener('pause', label);
clip.addEventListener('error', () => (play.hidden = true));
play.addEventListener('click', () => {
  wanted = clip.paused;
  if (wanted) start();
  else clip.pause();
});
new IntersectionObserver(([e]) => {
  if (inThree()) return;
  if (e.isIntersecting && wanted) start();
  else clip.pause();
}).observe($('.stage'));

const seam = $('.seam');
seam.addEventListener('input', () => $('.stage').style.setProperty('--s', `${seam.value}%`));

// --- the model
let engine; // loaded once, by whichever part needs it first
const load = () => (engine ??= import('./engine/reader.js'));
let read = null;
const screen = $('.screen canvas');
const pen = screen.getContext('2d', { willReadFrequently: true });
const marquee = $('.marquee');
let sample = true;

function show(img) {
  // Miru reads the picture at its own size. Very large ones are reduced to keep a phone's memory free.
  const k = Math.min(1, 2560 / img.naturalWidth);
  screen.width = Math.round(img.naturalWidth * k);
  screen.height = Math.round(img.naturalHeight * k);
  pen.drawImage(img, 0, 0, screen.width, screen.height);
  marquee.hidden = true;
  $('.crop').hidden = true;
}
const picture = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This file is not a picture your browser can open.'));
    img.src = src;
  });
const showSample = async () => show(await picture('img/match.webp'));
showSample();

function say(what, text, sure) {
  $('.what').textContent = what;
  $('.text').textContent = text;
  $('.sure').textContent = sure;
}
const cut = ([x, y, w, h]) => pen.getImageData(x, y, w, h);

async function readBox(box, known) {
  if (!read) return;
  const [x, y, w, h] = box;
  Object.assign(marquee.style, {
    left: `${(x / screen.width) * 100}%`,
    top: `${(y / screen.height) * 100}%`,
    width: `${(w / screen.width) * 100}%`,
    height: `${(h / screen.height) * 100}%`,
  });
  marquee.hidden = false;
  const crop = $('.crop');
  crop.hidden = false;
  crop.width = w;
  crop.height = h;
  crop.getContext('2d').drawImage(screen, x, y, w, h, 0, 0, w, h);
  const [{ text, confidence }] = await read([cut(box)]);
  const percent = Math.floor(confidence * 100);
  if (!text) say(known?.label ?? 'Your box', 'None', 'Miru Focus sees no number here. Draw the box close around one number.');
  else
    say(
      known?.label ?? 'Your box',
      text,
      confidence >= 0.85
        ? `${percent}% sure. The app accepts a read like this once it sees it twice.`
        : `Only ${percent}% sure. The app would not trust this read by itself. Try a box close around one number.`,
    );
}

$('#start').addEventListener('click', async (e) => {
  const button = e.currentTarget;
  button.disabled = true;
  button.textContent = 'Loading Miru Focus';
  try {
    const [{ openModel }, onnx] = await Promise.all([
      load(),
      fetch('engine/model.onnx').then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      }),
    ]);
    read = await openModel(new Uint8Array(onnx));
  } catch (err) {
    console.error(err);
    engine = undefined;
    button.disabled = false;
    button.textContent = 'Try loading again';
    $('.gate p').textContent = 'Miru Focus did not load. Check your connection, then try again.';
    return;
  }
  $('.gate').hidden = true;
  $$('.bench :disabled').forEach((el) => (el.disabled = false));
  const first = NUMBERS.find((n) => n.id === 'redKills');
  await readBox(first.box, first);
  $('[data-read]').focus({ preventScroll: true });
});

$$('[data-read]').forEach((b) =>
  b.addEventListener('click', () => {
    const n = NUMBERS.find((x) => x.id === b.dataset.read);
    readBox(n.box, n);
  }),
);
$('#all').addEventListener('click', async () => {
  marquee.hidden = true;
  const crops = NUMBERS.map((n) => cut(n.box));
  const start = performance.now();
  const out = await read(crops);
  const ms = Math.max(1, Math.round(performance.now() - start));
  const right = out.filter((r, i) => r.text === NUMBERS[i].text).length;
  $('.crop').hidden = true;
  say('All 39 numbers', `${right}/39`, `${right} of 39 right, read in ${ms} milliseconds on your device.`);
});

const at = (e) => {
  const r = screen.getBoundingClientRect();
  const clamp = (v, max) => Math.min(Math.max(v, 0), max);
  return [
    clamp(((e.clientX - r.left) / r.width) * screen.width, screen.width),
    clamp(((e.clientY - r.top) / r.height) * screen.height, screen.height),
  ];
};
let from = null;
screen.addEventListener('pointerdown', (e) => {
  if (!read || !e.isPrimary) return;
  from = at(e);
  screen.setPointerCapture(e.pointerId);
});
const boxOf = (a, b) => {
  const x = Math.floor(Math.min(a[0], b[0]));
  const y = Math.floor(Math.min(a[1], b[1]));
  return [x, y, Math.ceil(Math.abs(a[0] - b[0])), Math.ceil(Math.abs(a[1] - b[1]))];
};
screen.addEventListener('pointermove', (e) => {
  if (!from) return;
  const [x, y, w, h] = boxOf(from, at(e));
  marquee.hidden = false;
  Object.assign(marquee.style, {
    left: `${(x / screen.width) * 100}%`,
    top: `${(y / screen.height) * 100}%`,
    width: `${(w / screen.width) * 100}%`,
    height: `${(h / screen.height) * 100}%`,
  });
});
screen.addEventListener('pointercancel', () => {
  from = null;
  marquee.hidden = true;
});
screen.addEventListener('pointerup', (e) => {
  if (!from) return;
  const to = at(e);
  const box = boxOf(from, to);
  from = null;
  if (box[2] >= 6 && box[3] >= 6) return readBox(box);
  // A tap: the nearest number on the sample, or a box around the finger on someone's own picture.
  if (sample) {
    const far = ({ box: [x, y, w, h] }) => Math.hypot(x + w / 2 - to[0], y + h / 2 - to[1]);
    const n = NUMBERS.reduce((a, b) => (far(b) < far(a) ? b : a));
    return readBox(n.box, n);
  }
  marquee.hidden = true;
  say('Your box', '?', 'Drag a box around one number.');
});

$('.own input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    show(await picture(url));
    setSample(false);
    say('Your screenshot', '?', 'Drag a box around one number.');
  } catch (err) {
    say('Your screenshot', '?', err.message);
  } finally {
    URL.revokeObjectURL(url);
  }
});
function setSample(on) {
  sample = on;
  $('.picks').hidden = !on;
  $('#reset').hidden = on;
}
$('#reset').addEventListener('click', async () => {
  await showSample();
  setSample(true);
  say('Sample match', '?', 'Drag a box around one number, or tap one.');
});

// --- match screens
const tabs = $$('[role=tab]');
const view = $('.view img');
function choose(tab, animate = true) {
  tabs.forEach((t) => {
    t.setAttribute('aria-selected', t === tab);
    t.tabIndex = t === tab ? 0 : -1;
  });
  const { img, alt } = tab.dataset;
  view.src = `img/${img}.webp`;
  view.alt = alt;
  $('#step').setAttribute('aria-labelledby', tab.id);
  $$('[data-for]').forEach((p) => (p.hidden = p.dataset.for !== img));
  if (!animate) return;
  view.classList.remove('in');
  void view.offsetWidth; // starts the animation again
  view.classList.add('in');
}
choose(tabs[0], false);
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => inThree() || choose(tab));
  tab.addEventListener('keydown', (e) => {
    const to = { ArrowRight: i + 1, ArrowLeft: i + 3, Home: 0, End: 3 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    tabs[to % 4].focus({ preventScroll: true });
    if (inThree()) tabs[to % 4].click();
    else choose(tabs[to % 4]);
  });
});

// --- the gallery: a press puts an overlay on the big screen; until then a tour shows them in turn
/** Changes a picture. With motion on, js/stage.js replaces this by a turn in slats. */
let turn = (img, src) => (img.src = src);
const program = $('.program img');
const wall = $$('.wall a');
let onAir = 0;
function putOnAir(i) {
  if (i === onAir) return;
  wall[onAir].removeAttribute('aria-current');
  onAir = i;
  const { href, dataset } = wall[i];
  wall[i].setAttribute('aria-current', 'true');
  program.alt = `${dataset.title}, ${dataset.teams}`;
  $('.card h3').textContent = dataset.title;
  $('.card .teams').textContent = dataset.teams;
  $('.card .detail').textContent = dataset.text;
  turn(program, href);
}
const tour = $('#tour');
let touring = null;
const stopTour = () => {
  clearInterval(touring);
  touring = null;
  tour.textContent = 'Start the tour';
};
const startTour = () => {
  clearInterval(touring);
  touring = setInterval(() => galleryInView && putOnAir((onAir + 1) % wall.length), 4200);
  tour.textContent = 'Stop the tour';
};
let galleryInView = false;
new IntersectionObserver(([e]) => (galleryInView = e.isIntersecting), { threshold: 0.4 }).observe($('.program'));
wall.forEach((a, i) =>
  a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    stopTour();
    putOnAir(i);
  }),
);
tour.addEventListener('click', () => (touring ? stopTour() : startTour()));

// --- the checks, with the app's own code and its normal settings
const RULES = { agree: 2, minConfidence: 0.85, maxKillJump: 5, staleMs: 5000 };
let state = null;
let clock = 0;
let queue = Promise.resolve();
async function send(text) {
  const { step, initialState } = await load();
  state ??= { ...initialState, accepted: '6', acceptedNum: 6 };
  const before = state.acceptedNum;
  const next = step(state, 'integer', text, 0.99, (clock += 500), RULES);
  state = next.state;
  const n = Number(text);
  const verdict = $('.verdict');
  if (next.event === 'accepted') {
    const kills = $('#kills');
    kills.textContent = state.accepted;
    kills.classList.remove('new');
    void kills.offsetWidth;
    kills.classList.add('new');
    verdict.textContent = `Seen twice in a row. ${text} goes on stream.`;
  } else if (next.event === 'refused')
    verdict.textContent = Number.isNaN(n)
      ? `Refused. ${text} is not a number of kills. The stream still shows ${before}.`
      : n < before
        ? `Refused. Kills never go down. The stream still shows ${before}.`
        : `Refused. From ${before} to ${n} is too big a jump between two looks. The stream still shows ${before}.`;
  else if (n === before) verdict.textContent = `${text} is already on stream. Nothing changes.`;
  else verdict.textContent = `Possible, but seen only once. The stream still shows ${before}. Send ${text} again.`;
}
$$('[data-text]').forEach((b) =>
  b.addEventListener('click', () => {
    queue = queue
      .then(() => send(b.dataset.text))
      .catch(() => {
        engine = undefined;
        $('.verdict').textContent = 'The rules did not load. Check your connection and send it again.';
      });
  }),
);
$('#again').addEventListener('click', () => {
  state = null;
  $('#kills').textContent = '6';
  $('.verdict').textContent = 'Send 7 once. Then send it again.';
});

// --- motion: the 3D board and the parts that open in lines. Without it, the page above is complete.
if (root.classList.contains('moving')) {
  const stage = import('./js/stage.js');
  stage
    .then(({ board }) =>
      inThree() ? board({ CLIP, video: clip, choose, tabs, wantsVideo: () => wanted }) : null,
    )
    .catch((err) => {
      console.error('The 3D board could not start, so the flat page shows.', err);
      root.classList.remove('three');
      if (wanted) start();
    })
    .then(() => stage)
    .then(({ reveal, turnPicture }) => {
      turn = turnPicture;
      tour.hidden = false;
      startTour();
      reveal();
    })
    .catch(() => root.classList.remove('moving'));
  import('./js/islands.js').catch(console.error);
}
