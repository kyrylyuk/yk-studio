// Word pile: pills drop in when the section comes into view, stack up with real
// physics (matter-js) and can be grabbed and thrown with the mouse.
import Matter from 'matter-js';

const { Engine, Bodies, Body, Composite, Mouse, MouseConstraint, Events } = Matter;

export function initPile(pile: HTMLElement) {
  const pills = [...pile.querySelectorAll<HTMLElement>('.pill')];
  if (!pills.length) return;
  pile.classList.add('is-live');

  const engine = Engine.create({ gravity: { x: 0, y: 1, scale: 0.0014 } });
  const world = engine.world;
  let W = pile.clientWidth, H = pile.clientHeight;
  const WALL = 200;

  const walls = [
    Bodies.rectangle(W / 2, H + WALL / 2, W * 3, WALL, { isStatic: true }),          // floor
    Bodies.rectangle(-WALL / 2, -H, WALL, H * 6, { isStatic: true }),                // left
    Bodies.rectangle(W + WALL / 2, -H, WALL, H * 6, { isStatic: true }),             // right
  ];
  Composite.add(world, walls);

  type Item = { el: HTMLElement; body: Matter.Body; w: number; h: number };
  const items: Item[] = [];
  let dropped = false;

  const drop = () => {
    dropped = true;
    // shuffle so the order is different each visit
    const order = pills.map((_, i) => i).sort(() => Math.random() - 0.5);
    order.forEach((i, k) => {
      const el = pills[i];
      const w = el.offsetWidth, h = el.offsetHeight;
      const x = w / 2 + Math.random() * Math.max(1, W - w);
      const y = -h - k * (h * 0.55) - Math.random() * 60;
      const body = Bodies.rectangle(x, y, w, h, {
        chamfer: { radius: h / 2 - 0.5 },
        restitution: 0.15, friction: 0.6, frictionAir: 0.012, density: 0.0016,
        angle: (Math.random() - 0.5) * Math.PI * 0.9,
      });
      Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.08);
      items.push({ el, body, w, h });
      Composite.add(world, body);
      el.style.opacity = '1';
    });
  };

  // grab and throw (mouse and pen only: on touch screens the page must keep scrolling)
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const mouse = Mouse.create(pile);
    // let the wheel scroll the page
    const m = mouse as unknown as { mousewheel: EventListener };
    pile.removeEventListener('wheel', m.mousewheel);
    pile.removeEventListener('mousewheel', m.mousewheel);
    pile.removeEventListener('DOMMouseScroll', m.mousewheel);
    const grab = MouseConstraint.create(engine, { mouse, constraint: { stiffness: 0.2, damping: 0.1, render: { visible: false } } });
    Composite.add(world, grab);
    pile.classList.add('can-grab');
    Events.on(grab, 'startdrag', () => pile.classList.add('is-grabbing'));
    Events.on(grab, 'enddrag', () => pile.classList.remove('is-grabbing'));
  }

  const sync = () => {
    for (const { el, body, w, h } of items) {
      const { x, y } = body.position;
      el.style.transform = `translate(${(x - w / 2).toFixed(1)}px, ${(y - h / 2).toFixed(1)}px) rotate(${body.angle.toFixed(4)}rad)`;
    }
  };

  let visible = false, raf = 0, last = 0;
  const tick = (now: number) => {
    if (!visible) { raf = 0; return; }
    const dt = Math.min(32, last ? now - last : 16.7);
    last = now;
    Engine.update(engine, dt);
    // a pill thrown out of the box comes back from the top
    for (const { body, h } of items) {
      if (body.position.y > H + 200 || body.position.x < -200 || body.position.x > W + 200) {
        Body.setPosition(body, { x: W / 2, y: -h * 2 });
        Body.setVelocity(body, { x: 0, y: 0 });
      }
    }
    sync();
    raf = requestAnimationFrame(tick);
  };

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !dropped && e.intersectionRatio > 0.25) drop();
    if (visible && !raf) { last = 0; raf = requestAnimationFrame(tick); }
  }, { threshold: [0, 0.3] }).observe(pile);

  // keep the walls on the edges when the window changes size
  let rt = 0;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = window.setTimeout(() => {
      const nw = pile.clientWidth, nh = pile.clientHeight;
      if (nw === W && nh === H) return;
      W = nw; H = nh;
      Body.setPosition(walls[0], { x: W / 2, y: H + WALL / 2 });
      Body.setPosition(walls[2], { x: W + WALL / 2, y: -H });
      for (const { body, w } of items) {
        if (body.position.x > W - w / 2) Body.setPosition(body, { x: W - w / 2, y: body.position.y - 40 });
      }
    }, 150);
  });
}
