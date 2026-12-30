'use strict';
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// The Korean page (ko/index.html) shares this file: files are found from here, and only the words and app pictures differ.
const korean = document.documentElement.lang === 'ko';
const root = new URL('.', document.currentScript.src);
const say = korean
  ? {
      names: { windows: '윈도우용', mac: '맥용' }, working: (name) => `${name} 준비 중`, get: (name) => `${name} 받기`, soon: (name) => `${name} 곧 공개`,
      version: (n) => `버전 ${n}`, notYet: '설치 파일을 준비하고 있어요. 나오면 이 버튼으로 바로 받을 수 있어요.', copied: '주소를 복사했어요.', failed: '받을 수 있는 버전을 읽지 못했어요. 새로 고침해 주세요.',
    }
  : {
      names: { windows: 'Windows', mac: 'Mac' }, working: (name) => `${name} version in progress`, get: (name) => `Download for ${name}`, soon: (name) => `Coming soon for ${name}`,
      version: (n) => `Version ${n}`, notYet: 'The installer isn’t out yet. This button will download it once it is.', copied: 'Link copied.', failed: 'Couldn’t load the downloads. Refresh the page to try again.',
    };

// ---- Downloads. Once public, the buttons follow GitHub's latest release by themselves ----
const agent = navigator.userAgent;
const onPhone = /Android|iPhone|iPad/.test(agent) || (/Mac/.test(agent) && navigator.maxTouchPoints > 1);
const mine = /Mac/.test(agent) && !onPhone ? 'mac' : 'windows';

let toastTimer;
function toast(text) {
  $('#toast').textContent = text;
  $('#toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 3600);
}

const ENDS = { windows: /setup\.exe$/i, mac: /\.dmg$/i };
/** Fills in the newest release's version and installers. With no release yet it stays 'Coming soon'; if GitHub can't be read, the buttons go to the releases page. */
async function findLatest(release) {
  if (!release.live) return release;
  const page = `https://github.com/${release.repo}/releases/latest`;
  try {
    const reply = await fetch(`https://api.github.com/repos/${release.repo}/releases/latest`);
    if (reply.status === 404) return release;
    if (!reply.ok) throw new Error(reply.status);
    const latest = await reply.json();
    release.version = latest.tag_name.replace(/^v/, '');
    for (const os of Object.keys(say.names)) {
      const file = latest.assets.find(({ name }) => ENDS[os].test(name));
      if (file) Object.assign(release[os], { ready: true, url: file.browser_download_url, size: `${(file.size / 1e6).toFixed(1)}MB` });
      else if (release[os].ready) release[os].url = page;
    }
  } catch {
    for (const os of Object.keys(say.names)) if (release[os].ready) release[os].url = page;
  }
  return release;
}

function fillReleases(release) {
  $('[data-version]').textContent = release.windows.url || release.mac.url ? release.version : '';
  for (const [os, name] of Object.entries(say.names)) {
    const { url, ready, size, signed } = release[os];
    const card = $(`[data-os=${os}]`);
    card.querySelector('[data-facts]').textContent = !ready || !url ? '' : [say.version(release.version), size].filter(Boolean).join(', ');
    $(`[data-help=${os}]`).hidden = signed || !ready || !url;
    for (const button of $$(`[data-get=${os}]`)) {
      button.querySelector('span').textContent = (!ready ? say.working : url ? say.get : say.soon)(name);
      button.classList.toggle('wait', !ready);
      button.classList.toggle('soon', ready && !url);
      if (!ready) button.removeAttribute('href');
      else if (url) button.href = url;
      else {
        button.addEventListener('click', (event) => {
          event.preventDefault();
          toast(say.notYet);
        });
      }
    }
  }
  // 보는 사람의 컴퓨터에 맞는 것을 앞에 둔다. 아직 받을 수 없으면 앞에 두지 않는다.
  if (mine === 'mac' && release.mac.ready) {
    const [first, second] = $$('#hello [data-get]');
    second.after(first);
    first.className = 'soft';
    second.className = 'key';
    $('#cards').append($('[data-os=windows]'));
  }
}
// The top bar's button steps back once the download section shows, so only one white button is on screen.
new IntersectionObserver(([entry]) => $('#bar').classList.toggle('there', entry.isIntersecting)).observe($('#cards'));
$('#phone').hidden = !onPhone;
$('#copy').addEventListener('click', () => {
  const link = location.href.split('#')[0];
  navigator.clipboard.writeText(link).then(() => toast(say.copied), () => toast(link));
});
fetch(new URL('releases.json', root)).then((r) => r.json()).then(findLatest).then(fillReleases).catch(() => toast(say.failed));

// ---- 화면에 들어온 영상만 불러와 돌린다 ----
/** 통째로 받아서 건다. 올리는 곳(Cloudflare)이 영상을 조각으로 내주지 않아, 주소를 바로 걸면 사파리에서 재생되지 않는다. */
async function loadVideo(video, file) {
  try {
    const reply = await fetch(file);
    if (!reply.ok) throw new Error(reply.status);
    const address = URL.createObjectURL(await reply.blob());
    video.addEventListener('error', () => { video.src = file; }, { once: true });
    video.src = address;
  } catch {
    video.src = file;
  }
}
if (!calm) {
  const watch = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) {
        target.seen = false;
        target.pause();
      }
      else {
        target.ready ??= loadVideo(target, target.dataset.src);
        target.seen = true;
        target.ready.then(() => target.seen && target.play().catch(() => {}));
      }
    }
  }, { rootMargin: '200px' });
  $$('video[data-src]').forEach((video) => watch.observe(video));
}

// ---- 빛 고르기. 누르기 전에는 저절로 넘어간다 ----
const lights = $$('#lights button');
let light = 1, touched = calm, lightSeen = false;
function setLight(next) {
  lights.forEach((button, i) => button.setAttribute('aria-pressed', i === next));
  light = next;
}
lights.forEach((button, i) => {
  button.addEventListener('click', () => {
    touched = true;
    setLight(i);
  });
});
new IntersectionObserver(([entry]) => (lightSeen = entry.isIntersecting), { threshold: 0.5 }).observe($('#lights'));
setInterval(() => {
  if (!touched && lightSeen) setLight((light + 1) % lights.length);
}, 2800);

// ---- 움직이는 조합을 옆으로 넘긴다 ----
const row = $('#mix ul');
const [before, after] = $$('#turn button');
[before, after].forEach((button, i) =>
  button.addEventListener('click', () => row.scrollBy({ left: (i ? 1 : -1) * row.firstElementChild.offsetWidth * 1.03, behavior: calm ? 'instant' : 'smooth' })),
);
row.addEventListener('scroll', () => {
  before.disabled = row.scrollLeft < 8;
  after.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 8;
}, { passive: true });

// ---- 무대. 흩어진 장면이 앱 캔버스로 모이고, 스토리보드를 거쳐 타임라인에서 한 편이 된다 ----
const film = $('#film');
if (!calm) fetch(new URL(`media/${korean ? 'ko/' : ''}layout.json`, root)).then((r) => r.json()).then(startStage).catch(() => {});

/** 첫 화면에 흩어진 자리. [가운데 x, 가운데 y, 너비, 가까운 정도]. 앞의 셋은 화면 크기를 1로 본다. */
const WIDE = [
  [0.088, 0.17, 0.235, 1], [0.4, 0.118, 0.19, 0.45], [0.93, 0.18, 0.235, 0.9], [0.075, 0.645, 0.215, 0.5],
  [0.632, 0.1, 0.165, 0.4], [0.935, 0.675, 0.22, 0.55], [0.275, 0.925, 0.24, 0.8], [0.69, 0.94, 0.29, 1],
];
const TALL = [
  [0.27, 0.175, 0.6, 1], [0.83, 0.115, 0.34, 0.35], [0.8, 0.255, 0.5, 0.9], [0.09, 0.29, 0.3, 0.5],
  [0.1, 0.812, 0.42, 0.4], [0.9, 0.832, 0.44, 0.55], [0.17, 0.945, 0.46, 0.7], [0.68, 0.925, 0.64, 1],
];

function startStage(layout) {
  document.documentElement.classList.add('live');
  const stage = $('#stage'), view = $('#view'), hello = $('#hello'), bar = $('#bar');
  const steps = $$('.step');
  const canvas = $('#screen');
  const pen = canvas.getContext('2d');
  const RATIO = 1440 / 900;
  const load = (src) => {
    const image = new Image();
    image.onload = () => draw();
    image.src = new URL(src, root);
    return image;
  };
  const screens = Object.fromEntries(['canvas', 'ask', 'board', 'timeline'].map((name) => [name, load(`media/${korean ? 'ko/' : ''}${name}.webp`)]));
  const shots = layout.canvas.shots.map((_, i) => load(`media/film/${i + 1}.jpg`));

  let wide, W, H, dpr, cameras, scatter;

  /** 창 안의 한 곳(focus)이 화면의 한 자리(box)에 다 들어오는 카메라. s는 창 너비, x와 y는 창 왼쪽 위. */
  const aim = ([fx, fy, fw, fh], box) => {
    const s = Math.min(box.w / fw, (box.h / fh) * RATIO);
    return {
      s,
      x: box.x + (box.w - fw * s) / 2 - fx * s,
      y: box.y + (box.h - (fh * s) / RATIO) / 2 - (fy * s) / RATIO,
    };
  };
  const measure = () => {
    W = view.clientWidth;
    H = view.clientHeight;
    wide = W > 760;
    dpr = Math.min(2, devicePixelRatio);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const captions = Math.max(...steps.map((e) => e.offsetHeight)) - 78;
    const top = 74;
    const box = { x: wide ? 24 : 10, y: top, w: W - (wide ? 48 : 20), h: Math.max(200, H - captions - top) };
    const [nx, ny, nw, nh] = layout.canvas.nodes;
    cameras = [
      aim(wide ? [nx - 0.02, ny - 0.03, nw + 0.04, nh + 0.06] : [nx - 0.015, ny - 0.02, 0.215, nh + 0.03], box),
      aim(wide ? [0, 0, 1, 1] : [0, 0.08, 0.325, 0.66], box),
      aim(wide ? [0, 0, 1, 0.8] : [0.005, 0.17, 0.5, 0.61], box),
      aim(wide ? [0, 0, 1, 1] : [0.19, 0.03, 0.62, 0.93], box),
    ];
    // 세로로 긴 창에서는 위아래로, 넓은 창에서는 둘레로 흩어 놓는다.
    scatter = (W / H < 0.95 ? TALL : WIDE).map(([x, y, w, near]) => {
      const width = w * (W / H < 0.95 ? Math.min(W, H * 0.62) : Math.min(W, H * 1.9));
      return { x: x * W, y: y * H, w: width, h: (width * 9) / 16, near };
    });
    draw();
  };

  /** 자리를 크기에 맞춰 옮겨야 한 점을 향해 곧장 다가가고 물러난다. */
  const between = (a, b, t) => {
    const s = a.s * (b.s / a.s) ** t;
    const u = Math.abs(b.s - a.s) < 1 ? t : (s - a.s) / (b.s - a.s);
    return { s, x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) };
  };
  const place = ([x, y, w, h], { s, x: left, y: top }) => [left + x * s, top + (y * s) / RATIO, w * s, (h * s) / RATIO];

  /** 그림을 자리에 꽉 차게, 넘치는 곳은 잘라 그린다. */
  const paint = (image, [x, y, w, h], radius, alpha) => {
    const width = image.videoWidth || image.naturalWidth, height = image.videoHeight || image.naturalHeight;
    if (alpha <= 0 || !width) return;
    const zoom = Math.max(w / width, h / height);
    const cw = w / zoom, ch = h / zoom;
    pen.save();
    pen.globalAlpha = alpha;
    pen.beginPath();
    pen.roundRect(x, y, w, h, radius);
    pen.clip();
    pen.drawImage(image, (width - cw) / 2, (height - ch) / 2, cw, ch, x, y, w, h);
    pen.restore();
  };

  // 화면 높이를 1로 본 스크롤 구간
  const GATHER = [0.06, 1.15], ASK = [1.9, 2.5], FLY = [3.2, 4.15], CUT = [4.9, 5.85];
  const span = (at, [from, to]) => clamp((at - from) / (to - from));

  // 마우스를 따라 장면이 조금씩 밀린다. 가까운 것이 더 많이.
  const lean = { x: 0, y: 0, toX: 0, toY: 0 };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    lean.toX = e.clientX / innerWidth - 0.5;
    lean.toY = e.clientY / innerHeight - 0.5;
  }, { passive: true });
  const born = performance.now();

  /** 첫 화면에서 i번째 장면이 떠 있는 자리. 열리자마자 가운데에서 흩어진다. */
  const afloat = (i, now) => {
    const { x, y, w, h, near } = scatter[i];
    const open = 1 - (1 - clamp((now - born - 60 - i * 45) / 1300)) ** 4;
    const cx = mix(W / 2, x, 0.55 + 0.45 * open) - lean.x * near * 46 + Math.sin(now / 3800 + i * 2.1) * 6 * near;
    const cy = mix(H / 2, y, 0.55 + 0.45 * open) - lean.y * near * 34 + Math.cos(now / 4300 + i * 1.7) * 7 * near;
    const size = 0.86 + 0.14 * open;
    return { box: [cx - (w * size) / 2, cy - (h * size) / 2, w * size, h * size], alpha: open * (0.5 + 0.5 * near) };
  };

  const [first, last] = [layout.timeline.shots[0], layout.timeline.shots.at(-1)];

  function draw(now = performance.now()) {
    const at = -stage.getBoundingClientRect().top / H;
    bar.classList.toggle('down', at > 0.5);
    if (!cameras || at > 7.4 || at < -1) return;
    const gather = span(at, GATHER), ask = ease(span(at, ASK)), fly = span(at, FLY), cut = span(at, CUT);
    const move = (t) => ease(wide ? t : clamp(t / 0.45));
    let camera = cameras[0];
    if (cut > 0) camera = between(cameras[2], cameras[3], move(cut));
    else if (fly > 0) camera = between(cameras[1], cameras[2], move(fly));
    else if (ask > 0) camera = between(cameras[0], cameras[1], ask);

    const px = camera.s / 1440;
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, W, H);
    pen.imageSmoothingQuality = 'high';

    // 앱 창
    const shown = ease(clamp((gather - 0.3) / 0.5));
    if (shown > 0) {
      const whole = place([0, 0, 1, 1], camera);
      whole[1] += (1 - shown) * H * 0.16;
      pen.globalAlpha = shown;
      pen.beginPath();
      pen.roundRect(...whole, 14);
      pen.fillStyle = '#131416';
      pen.fill();
      if (fly <= 0) paint(screens.canvas, whole, 14, shown);
      if (cut <= 0) paint(screens.ask, whole, 14, fly > 0 ? 1 - clamp((fly - 0.1) / 0.4) : clamp((ask - 0.25) / 0.6));
      paint(screens.board, whole, 14, cut > 0 ? 1 - clamp((cut - 0.1) / 0.4) : clamp((fly - 0.5) / 0.4));
      paint(screens.timeline, whole, 14, clamp((cut - 0.5) / 0.4));
      pen.globalAlpha = shown;
      pen.beginPath();
      pen.roundRect(...whole, 14);
      pen.strokeStyle = '#ffffff24';
      pen.stroke();
      pen.globalAlpha = 1;
    }

    // 장면이 도착하기 전에는 노드가 비어 있다
    const holdEmpty = (i) => {
      const [x, y, w, h] = place(layout.canvas.shots[i], camera);
      pen.globalAlpha = shown;
      pen.beginPath();
      pen.roundRect(x, y + (1 - shown) * H * 0.16, w, h, 8 * px);
      pen.fillStyle = '#1d1f22';
      pen.fill();
      pen.globalAlpha = 1;
    };
    // 장면들. 멀리 있는 것부터 그린다
    if (gather < 1) {
      const order = scatter.map((spot, i) => [spot.near, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
      for (const i of order) holdEmpty(i);
      order.forEach((i) => {
        const { box, alpha } = afloat(i, now);
        const t = ease(clamp((gather - 0.02 - i * 0.022) / 0.8));
        const to = place(layout.canvas.shots[i], camera);
        paint(shots[i], box.map((n, k) => mix(n, to[k], t)), mix(wide ? 16 : 12, 8 * px, t), mix(alpha, 1, t));
      });
    }
    const travel = (progress, from, to, lift) => {
      if (progress <= 0 || progress >= 1) return;
      shots.forEach((image, i) => {
        const t = ease(clamp((progress - 0.04 - i * 0.035) / 0.6));
        const spot = from[i].map((n, k) => mix(n, to[i][k], t));
        spot[1] -= Math.sin(t * Math.PI) * lift;
        paint(image, place(spot, camera), 8 * px, 1 - clamp((progress - 0.92) / 0.08));
      });
    };
    travel(fly, layout.canvas.shots, layout.board.shots, 0.06);
    travel(cut, layout.board.shots, layout.timeline.shots, 0.04);

    // 재생되는 영상. 캔버스에서는 영상 노드에, 타임라인에서는 큰 화면에 있다
    const inTimeline = cut > 0.5;
    if (film.readyState > 1) {
      if (inTimeline) {
        const seen = clamp((cut - 0.7) / 0.3);
        paint(film, place(layout.timeline.film, camera), 14 * px, seen);
        // 영상 위에 떠 있는 뽑기 버튼을 다시 얹는다
        const [x, y, w, h] = layout.timeline.button, from = screens.timeline;
        pen.save();
        pen.globalAlpha = seen;
        pen.beginPath();
        pen.roundRect(...place(layout.timeline.button, camera), 9 * px);
        pen.clip();
        pen.drawImage(from, x * from.naturalWidth, y * from.naturalHeight, w * from.naturalWidth, h * from.naturalHeight, ...place(layout.timeline.button, camera));
        pen.restore();
      } else paint(film, place(layout.canvas.film, camera), 7 * px, clamp((gather - 0.85) / 0.15) * (1 - clamp((ask > 0 ? fly : 0) / 0.25)));
    }
    if (cut >= 0.95 && film.duration) {
      const line = first[0] + (last[0] + last[2] - first[0]) * (film.currentTime / film.duration);
      const [lx, ly, , lh] = place([line, first[1] - 0.035, 0, first[3] + 0.105], camera);
      pen.fillStyle = '#fff';
      pen.fillRect(lx - 1, ly, 2, lh);
      pen.beginPath();
      pen.arc(lx, ly, 5, 0, Math.PI * 2);
      pen.fill();
    }

    const leave = clamp(at / 0.36);
    hello.style.opacity = 1 - leave;
    hello.style.transform = `scale(${1 - leave * 0.06})`;
    hello.inert = leave > 0.6;
    const seen = [
      span(at, [0.95, 1.2]) * (1 - span(at, [1.85, 2.05])),
      span(at, [2.25, 2.5]) * (1 - span(at, [3.15, 3.35])),
      span(at, [3.85, 4.1]) * (1 - span(at, [4.85, 5.05])),
      span(at, [5.55, 5.8]),
    ];
    steps.forEach((step, i) => {
      step.style.opacity = seen[i];
      step.style.visibility = seen[i] ? 'visible' : 'hidden';
      step.style.transform = `translateY(${(1 - seen[i]) * 24}px)`;
    });
    return at < 3.6 || at > 4.8;
  }

  // 장면이 떠 있거나 영상이 재생될 때는 계속, 그 밖에는 스크롤할 때만 그린다.
  let onScreen = true, queued = false;
  const tick = (now) => {
    queued = false;
    lean.x += (lean.toX - lean.x) * 0.05;
    lean.y += (lean.toY - lean.y) * 0.05;
    if (draw(now) && onScreen) queue();
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(tick);
  };
  addEventListener('scroll', queue, { passive: true });
  new ResizeObserver(measure).observe(view);
  document.fonts?.ready.then(measure);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) (film.ready ??= loadVideo(film, film.dataset.file)).then(() => onScreen && film.play().catch(() => {}));
    else film.pause();
    queue();
  }).observe(view);
}
