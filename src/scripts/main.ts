import { initOrbitGL } from './orbit-gl';
import { initPile } from './pile';
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// ---------- Loader ----------
document.body.classList.add('is-loading');
window.addEventListener('load', () => {
  setTimeout(() => {
    document.getElementById('loader')?.classList.add('is-done');
    document.body.classList.remove('is-loading');
  }, 700);
});

// ---------- Kyiv clock ----------
const clock = document.getElementById('clock');
const tick = () => {
  if (clock) clock.textContent = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Kyiv' }).format(new Date());
};
tick();
setInterval(tick, 10_000);

// ---------- Menu: blur scrim, staggered items, sliding highlight ----------
const menuBtn = document.getElementById('menuBtn');
const menuPanel = document.getElementById('menuPanel');
const menuList = document.getElementById('menuList');
const menuHl = document.getElementById('menuHl');
const setMenu = (open: boolean) => {
  document.body.classList.toggle('menu-open', open);
  menuBtn?.setAttribute('aria-expanded', String(open));
  menuPanel?.setAttribute('aria-hidden', String(!open));
};
menuBtn?.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
document.getElementById('menuClose')?.addEventListener('click', () => setMenu(false));
document.getElementById('menuScrim')?.addEventListener('click', () => setMenu(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
menuPanel?.querySelectorAll<HTMLElement>('.menu__item').forEach((a) => {
  a.addEventListener('click', () => setMenu(false));
  const move = () => {
    if (!menuHl) return;
    menuHl.style.transform = `translateY(${a.offsetTop}px)`;
    menuHl.style.height = `${a.offsetHeight}px`;
    menuHl.style.opacity = '1';
  };
  a.addEventListener('mouseenter', move);
  a.addEventListener('focus', move);
});
menuList?.addEventListener('mouseleave', () => { if (menuHl) menuHl.style.opacity = '0'; });

// ---------- Reveal on scroll ----------
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
}, { threshold: 0.15 });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

// ---------- Scroll-driven pieces ----------
const words = [...document.querySelectorAll<HTMLElement>('#statement .w')];
const statement = document.getElementById('statement');
const wmSpans = [...document.querySelectorAll<HTMLElement>('#wordmark .wm__word span')];
const wordmark = document.getElementById('wordmark');

const process = document.querySelector<HTMLElement>('.process');
const steps = [...document.querySelectorAll<HTMLElement>('.step')];
const nums = [...document.querySelectorAll<HTMLElement>('.dial__n')];
const dial = document.getElementById('dial');
const stepNow = document.getElementById('stepNow');
let current = -1;
let onStep: ((i: number) => void) | null = null;

// Work orbit
const orbit = document.querySelector<HTMLElement>('.orbit');
const ring = document.getElementById('orbitRing');
const cards = [...document.querySelectorAll<HTMLElement>('.orbit__card')];
const orbitName = document.getElementById('orbitName');
const orbitTag = document.getElementById('orbitTag');
const orbitNow = document.getElementById('orbitNow');
const orbitGo = document.getElementById('orbitGo') as HTMLAnchorElement | null;
const orbitTitle = document.getElementById('orbitTitle');
let orbitIdx = -1;
const orbitData = cards.map((c) => ({ name: c.dataset.name || '', tag: c.dataset.tag || '', url: c.dataset.url || '#' }));
// scroll range: 0–0.12 title intro, then one full turn
const ORBIT_START = 0.12;
const orbitGL = { angle: 0, show: 0 };
const orbitStage = orbit?.querySelector<HTMLElement>('.orbit__stage');
if (orbit && orbitStage && matchMedia('(min-width: 992px)').matches) {
  try { if (initOrbitGL(orbitStage, cards.map((c) => ({ name: c.dataset.name || '', tag: c.dataset.tag || '', url: c.dataset.url || '#', img: c.dataset.img })), () => orbitGL)) orbit.classList.add('is-gl'); } catch (e) { console.warn('orbit gl', e); }
}

const onScroll = () => {
  const vh = innerHeight;

  if (statement) {
    const r = statement.getBoundingClientRect();
    const p = clamp01((vh * 0.85 - r.top) / (r.height + vh * 0.35));
    const lit = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('is-lit', i < lit));
  }

  if (wordmark && !reduced) {
    const p = clamp01(scrollY / (vh * 0.8));
    const n = wmSpans.length / 2;
    wmSpans.forEach((s, k) => {
      const i = k % n;
      s.style.setProperty('--t', clamp01(p * 1.8 - (i / n) * 0.8).toFixed(4));
    });
  }

  if (process) {
    const rect = process.getBoundingClientRect();
    const p = Math.min(0.999, clamp01(-rect.top / (process.offsetHeight - vh)));
    const idx = Math.floor(p * steps.length);
    if (idx !== current) {
      current = idx;
      steps.forEach((s, i) => s.classList.toggle('is-active', i === idx));
      nums.forEach((n, i) => n.classList.toggle('is-active', i === idx));
      dial?.style.setProperty('--rot', `${-idx * 22}deg`);
      if (stepNow) stepNow.textContent = '0' + (idx + 1);
      onStep?.(idx);
    }
  }

  if (orbit && ring && cards.length) {
    const rect = orbit.getBoundingClientRect();
    const p = clamp01(-rect.top / (orbit.offsetHeight - vh));
    // title rises in, then the ring turns once
    const intro = clamp01(p / ORBIT_START);
    orbitTitle?.style.setProperty('--in', intro.toFixed(3));
    const turn = clamp01((p - ORBIT_START) / (1 - ORBIT_START));
    const n = cards.length, step = 360 / n;
    const angle = turn * 360 * ((n - 1) / n);
    ring.style.setProperty('--turn', `${-angle}deg`);
    ring.style.setProperty('--show', intro.toFixed(3));
    orbitGL.angle = angle; orbitGL.show = intro;
    cards.forEach((c, i) => {
      // facing factor: 1 at the front, 0 at the back
      let a = ((i * step - angle) % 360 + 360) % 360; if (a > 180) a -= 360;
      const f = Math.cos((a * Math.PI) / 180);
      c.style.setProperty('--f', f.toFixed(3));
      c.style.zIndex = String(Math.round(f * 100) + 100);
    });
    const idx = Math.round(angle / step) % n;
    if (idx !== orbitIdx) {
      orbitIdx = idx;
      const d = orbitData[idx];
      if (orbitName) orbitName.textContent = d.name;
      if (orbitTag) orbitTag.textContent = d.tag;
      if (orbitNow) orbitNow.textContent = String(idx + 1).padStart(2, '0');
      if (orbitGo) orbitGo.href = d.url;
    }
  }
};
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);

const orbitJump = (dir: number) => {
  if (!orbit) return;
  const n = cards.length, vh = innerHeight;
  const target = (orbitIdx + dir + n) % n;
  const turn = target / (n - 1);
  const p = ORBIT_START + turn * (1 - ORBIT_START);
  const top = orbit.offsetTop + p * (orbit.offsetHeight - vh);
  scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
};
document.getElementById('orbitPrev')?.addEventListener('click', () => orbitJump(-1));
document.getElementById('orbitNext')?.addEventListener('click', () => orbitJump(1));

// ---------- Dot field: a picture made of dots, with a cursor lens ----------
type Layout = (W: number, H: number) => { size: number; x: number; y: number; h?: number };
class DotField {
  ctx: CanvasRenderingContext2D;
  W = 0; H = 0; count = 0;
  hx = new Float32Array(0); hy = new Float32Array(0);
  px = new Float32Array(0); py = new Float32Array(0);
  vx = new Float32Array(0); vy = new Float32Array(0);
  jit = new Float32Array(0);
  mouse = { x: -9999, y: -9999, active: false, ring: 0 };
  visible = true; running = false;
  img: HTMLImageElement | null = null;

  constructor(public canvas: HTMLCanvasElement, host: HTMLElement, public layout: Layout,
              public opt = { gap: 5, size: 1.7, radius: 170, color: css('--accent') }) {
    this.ctx = canvas.getContext('2d')!;
    host.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top; this.mouse.active = true;
    });
    host.addEventListener('pointerleave', () => { this.mouse.active = false; });
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.start(); }).observe(host);
    let rt = 0;
    addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(() => this.sample(false), 150); });
  }

  load(src: string, scatter = true) {
    const img = new Image();
    img.onload = () => { this.img = img; this.sample(scatter); this.start(); };
    img.src = src;
  }

  sample(scatter: boolean) {
    if (!this.img) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = this.canvas.clientWidth; this.H = this.canvas.clientHeight;
    if (!this.W || !this.H) return;
    this.canvas.width = this.W * dpr; this.canvas.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { size, x: ox, y: oy, h } = this.layout(this.W, this.H);
    const s = Math.max(1, Math.round(size)), sh = Math.max(1, Math.round(h ?? size));
    const off = document.createElement('canvas');
    off.width = s; off.height = sh;
    const o = off.getContext('2d', { willReadFrequently: true })!;
    o.drawImage(this.img, 0, 0, s, sh);
    const data = o.getImageData(0, 0, s, sh).data;
    const xs: number[] = [], ys: number[] = [];
    const g = this.opt.gap;
    for (let y = 0; y < sh; y += g) for (let x = 0; x < s; x += g) {
      if (data[(y * s + x) * 4 + 3] > 128) {
        const gx = ox + x, gy = oy + y;
        if (gx > -10 && gx < this.W + 10 && gy < this.H + 10) { xs.push(gx); ys.push(gy); }
      }
    }
    const n = xs.length, old = this.count;
    const px = new Float32Array(n), py = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (!scatter && old) {
        const j = i < old ? i : Math.floor(Math.random() * old);
        px[i] = this.px[j]; py[i] = this.py[j];
      } else {
        const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 220;
        px[i] = xs[i] + Math.cos(a) * r; py[i] = ys[i] + Math.sin(a) * r;
      }
    }
    this.hx = Float32Array.from(xs); this.hy = Float32Array.from(ys);
    this.px = px; this.py = py; this.vx = new Float32Array(n); this.vy = new Float32Array(n); this.count = n;
    this.jit = Float32Array.from({ length: n }, () => Math.random());
  }

  start() { if (!this.running && this.visible) { this.running = true; requestAnimationFrame(this.frame); } }

  frame = () => {
    const { ctx, W, H, mouse, hx, hy, px, py, vx, vy, jit } = this;
    ctx.clearRect(0, 0, W, H);
    mouse.ring += ((mouse.active ? 1 : 0) - mouse.ring) * 0.12;
    const R = this.opt.radius * (0.6 + 0.4 * mouse.ring);
    ctx.fillStyle = this.opt.color;
    const sz = this.opt.size;
    for (let i = 0; i < this.count; i++) {
      let tx = hx[i], ty = hy[i];
      if (mouse.ring > 0.01) {
        const dx = tx - mouse.x, dy = ty - mouse.y, d = Math.hypot(dx, dy);
        if (d < R && d > 0.001) {
          const k = Math.pow(1 - d / R, 0.6) * mouse.ring;
          const nd = d + (R - d) * k * (0.55 + 0.45 * jit[i]);
          const ang = Math.atan2(dy, dx) + k * (0.2 + 0.5 * jit[i]);
          tx = mouse.x + Math.cos(ang) * nd; ty = mouse.y + Math.sin(ang) * nd;
        }
      }
      vx[i] = (vx[i] + (tx - px[i]) * 0.12) * 0.72;
      vy[i] = (vy[i] + (ty - py[i]) * 0.12) * 0.72;
      px[i] += vx[i]; py[i] += vy[i];
      ctx.fillRect(px[i], py[i], sz, sz);
    }
    if (this.visible) requestAnimationFrame(this.frame); else this.running = false;
  };
}

const heroCanvas = document.getElementById('dots') as HTMLCanvasElement | null;
if (heroCanvas) {
  const field = new DotField(heroCanvas, heroCanvas.parentElement as HTMLElement, (W, H) => W < 768
    ? { size: W * 0.9, x: W * 0.2, y: H * 0.08 }
    : { size: Math.min(W * 0.55, H * 0.85), x: W * 0.515, y: H * 0.2 });
  field.load('brand.svg');
}

const stepCanvas = document.getElementById('stepDots') as HTMLCanvasElement | null;
if (stepCanvas) {
  const icons: string[] = JSON.parse(stepCanvas.dataset.icons || '[]');
  const urls = icons.map((svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
  const field = new DotField(stepCanvas, stepCanvas.parentElement as HTMLElement, (W, H) => {
    const size = Math.min(W * 0.85, H * 0.72);
    return { size, x: (W - size) / 2, y: (H - size) / 2 + H * 0.04 };
  }, { gap: 4, size: 1.6, radius: 120, color: css('--accent') });
  field.load(urls[0]);
  onStep = (i) => {
    if (!urls[i]) return;
    const img = new Image();
    img.onload = () => { field.img = img; field.sample(false); field.start(); };
    img.src = urls[i];
  };
}
onScroll();

// ---------- Cursor pixel trail ----------
const trail = document.getElementById('trail') as HTMLCanvasElement | null;
if (trail && !reduced && matchMedia('(hover: hover)').matches) {
  const tctx = trail.getContext('2d')!;
  const CELL = 5, SZ = 3, LIFE = 650;
  const cells = new Map<string, { x: number; y: number; born: number; dark: boolean }>();
  const light = css('--trail-light'), dark = css('--trail-dark');
  let last: { x: number; y: number } | null = null, running = false;
  const resize = () => { trail.width = innerWidth; trail.height = innerHeight; };
  resize(); addEventListener('resize', resize);
  const isDark = (x: number, y: number) => !!(document.elementFromPoint(x, y)?.closest('.section--dark, .process'));
  const spawn = (x: number, y: number, now: number, dk: boolean) => {
    for (let k = 0; k < 7; k++) {
      const gx = Math.round((x + (Math.random() - 0.5) * 34) / CELL) * CELL;
      const gy = Math.round((y + (Math.random() - 0.5) * 22) / CELL) * CELL;
      cells.set(gx + ':' + gy, { x: gx, y: gy, born: now + Math.random() * 120, dark: dk });
    }
  };
  addEventListener('pointermove', (e) => {
    const now = performance.now(), dk = isDark(e.clientX, e.clientY);
    if (last) {
      const d = Math.hypot(e.clientX - last.x, e.clientY - last.y), n = Math.min(12, Math.ceil(d / 8));
      for (let s = 1; s <= n; s++) spawn(last.x + (e.clientX - last.x) * s / n, last.y + (e.clientY - last.y) * s / n, now, dk);
    }
    last = { x: e.clientX, y: e.clientY };
    if (!running) { running = true; requestAnimationFrame(draw); }
  }, { passive: true });
  addEventListener('scroll', () => { last = null; }, { passive: true });
  const draw = (now: number) => {
    tctx.clearRect(0, 0, trail.width, trail.height);
    for (const [key, c] of cells) {
      const age = now - c.born;
      if (age > LIFE) { cells.delete(key); continue; }
      if (age < 0) continue;
      tctx.globalAlpha = 1 - age / LIFE;
      tctx.fillStyle = c.dark ? dark : light;
      tctx.fillRect(c.x, c.y, SZ, SZ);
    }
    tctx.globalAlpha = 1;
    if (cells.size) requestAnimationFrame(draw); else running = false;
  };
}

// ---------- Word pile ----------
const pileEl = document.getElementById('pile');
if (pileEl && !reduced) initPile(pileEl);

// ---------- Contact form (no backend yet) ----------
document.getElementById('contactForm')?.addEventListener('submit', (e) => e.preventDefault());

// ---------- Footer: YK STUDIO wordmark made of dots ----------
const footCanvas = document.getElementById('footerDots') as HTMLCanvasElement | null;
if (footCanvas) {
  const makeMask = () => {
    const font = css('--display');
    const m = document.createElement('canvas');
    const x = m.getContext('2d')!;
    const F = 400, text = 'YK STUDIO';
    x.font = "600 " + F + "px " + font;
    const mt = x.measureText(text);
    const w = Math.ceil(mt.actualBoundingBoxLeft + mt.actualBoundingBoxRight);
    const h = Math.ceil(mt.actualBoundingBoxAscent + mt.actualBoundingBoxDescent);
    m.width = w; m.height = h;
    x.font = "600 " + F + "px " + font;
    x.fillStyle = '#fff';
    x.fillText(text, mt.actualBoundingBoxLeft, mt.actualBoundingBoxAscent);
    return { url: m.toDataURL(), ratio: h / w };
  };
  const start = () => {
    const { url, ratio } = makeMask();
    footCanvas.style.aspectRatio = String(1 / ratio);
    const field = new DotField(footCanvas, footCanvas.parentElement as HTMLElement,
      (W) => ({ size: W, h: W * ratio, x: 0, y: 0 }),
      { gap: 4, size: 2, radius: 110, color: css('--accent') });
    field.load(url);
  };
  // dots fly in and assemble the first time the footer comes into view
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    const family = css('--display').split(',')[0];
    (document.fonts ? document.fonts.load('600 100px ' + family).catch(() => null) : Promise.resolve()).then(start);
  }, { rootMargin: '0px 0px -10% 0px' });
  io.observe(footCanvas);
}
