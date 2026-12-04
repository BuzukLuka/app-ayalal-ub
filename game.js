/* Апп Аялал УБ — судалгааны тоглоом.
   Тоглогч УБ-ын гудамжаар алхаж, 7 дүртэй ярилцан Google Form-ын асуултад хариулна.
   Хариултыг яг тэр Google Form руу (formResponse) илгээнэ — энгийн маягтаар бөглөсөнтэй адил нэг хүснэгтэд орно. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const cv = $('game'), cx = cv.getContext('2d');
const T = 48, MW = 60, MH = 40;              // tile size, map size (tiles)
let VW = 0, VH = 0, DPR = 1;

/* ---------------- storage (optional) ---------------- */
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};

/* ---------------- world ---------------- */
const B = []; // solid rects in tiles {x,y,w,h,kind,label}
function bld(x, y, w, h, kind, label, door) { B.push({ x, y, w, h, kind, label, door }); }
bld(3, 2, 20, 13, 'mall', 'ХОТЫН ШОПИНГ ТӨВ', 13);
bld(26, 5, 11, 10, 'bank', 'БАНКНЫ САЛБАР', 31);
bld(40, 8, 9, 7, 'cafe', 'КОФЕ ШОП', 44);
bld(51, 3, 7, 12, 'apt', '', null);
bld(51, 25, 7, 12, 'apt', '', null);
bld(40, 27, 8, 8, 'apt2', '', null);
const ROAD = { y: 18, h: 4 };               // tiles 18..21
const SIDE_N = 16, SIDE_S = 22;              // sidewalk rows (2 tiles each)
const PARK = { x: 3, y: 25, w: 22, h: 12 };
const TREES = [];
for (let i = 0; i < 26; i++) { const tx = PARK.x + 1 + (i * 7) % (PARK.w - 2), ty = PARK.y + 1 + ((i * 5) % (PARK.h - 2)); if (Math.abs(tx - 13) > 2 || Math.abs(ty - 31) > 2) TREES.push({ x: tx + .5, y: ty + .5 }); }
[[25, 16], [38, 16], [49, 16], [2, 23], [30, 24], [37, 24], [49, 24]].forEach(([x, y]) => TREES.push({ x: x + .5, y: y + .5, street: true }));
const SOLID_TREES = TREES.map(t => ({ x: t.x - .3, y: t.y - .3, w: .6, h: .6 }));

/* ---------------- NPCs & quests ---------------- */
const NPC = [
  { id: 'nomin', name: 'Номин', role: 'Судалгааны хөтөч · талбай', x: 29, y: 25.5, av: '🧑‍🎓', g: 'f', coat: '#2457d6', hair: '#2b1b14' },
  { id: 'bat', name: 'Бат ах', role: 'Банкны салбарын менежер', x: 31, y: 16.4, av: '🧑‍💼', g: 'm', coat: '#1d3c78', hair: '#111' },
  { id: 'saraa', name: 'Сараа', role: 'Кофе шопын бариста', x: 44, y: 16.4, av: '☕', g: 'f', coat: '#7a4a2a', hair: '#3b2416' },
  { id: 'temuulen', name: 'Тэмүүлэн', role: 'Шопинг төвийн мэдээллийн ажилтан', x: 13, y: 16.4, av: '🛍️', g: 'm', coat: '#c0392b', hair: '#1a1a1a' },
  { id: 'anu', name: 'Ану', role: 'Автобус хүлээж буй оюутан', x: 35, y: 23.6, av: '🚌', g: 'f', coat: '#8e44ad', hair: '#1c120c' },
  { id: 'dorj', name: 'Дорж өвөө', role: 'Цэцэрлэгт хүрээлэнд зугаалж буй', x: 8, y: 29.5, av: '👴', g: 'm', coat: '#6b5b3e', hair: '#cfcfcf' },
  { id: 'oyuka', name: 'Оюука', role: 'Залуу сэтгүүлч · мөсөн баримал', x: 16, y: 31.8, av: '🎤', g: 'f', coat: '#e67e22', hair: '#2a1a10' },
];
const npc = id => NPC.find(n => n.id === id);

// Each quest: npc, intro line, list of steps. Step = {code} | {say} ; conditions via `if`.
const QUESTS = [
  { npc: 'nomin', goal: 'Талбай дээрх Номинтой ярилц', intro: 'Сайн уу! Би мобайл банк, финтек аппын талаар судалгаа явуулж байна. Хотоор алхаж, хүмүүстэй ярилцаад туслах уу? Эхлээд хэдэн асуулт асууя.',
    steps: ['CONSENT', 'A1', 'A2a', 'A2b', 'A3', 'A4', 'A5'] },
  { npc: 'bat', goal: 'Банкны салбарын үүдэнд Бат ахтай уулз', intro: 'Сайн байна уу! Би банкинд ажилладаг болохоор аппын хэрэглэхэд хялбар байдал, найдвартай ажиллагааг сонирхдог. {APP}-ын талаар хэлээч.',
    steps: ['EOU1', 'EOU2', 'EOU3', 'EOU4', 'REL1', 'REL2', 'REL3', 'REL4'] },
  { npc: 'saraa', goal: 'Кофе шопын бариста Сараатай ярилц', intro: 'Кофе захиалахдаа би бүгдийг аппаар төлдөг 😊 Аюулгүй байдал, үйлчилгээний хүртээмжийн талаар {APP}-ыг үнэлээд өгөөч.',
    steps: ['SEC1', 'SEC2', 'SEC3', 'FUN1', 'FUN2', 'FUN3', 'ATT1'] },
  { npc: 'temuulen', goal: 'Шопинг төвийн үүдэнд Тэмүүлэнтэй уулз', intro: 'Сайн байна уу! Худалдан авалт хийхэд шимтгэл, тусламжийн үйлчилгээ их чухал. {APP}-ыг энэ талаас нь үнэлээрэй.',
    steps: ['SUP1', 'SUP2', 'SUP3', 'FEE1', 'FEE2', 'FEE3'] },
  { npc: 'anu', goal: 'Автобусны буудал дээрх Ануд туслаарай', intro: 'Өчигдөр миний апп гацаад автобусны карт цэнэглэж чадаагүй 😩 Чамд ийм зүйл тохиолдож байсан уу?',
    steps: ['B1', { code: 'B2', if: a => a.B1 === 'Тийм' }, { code: 'B3', if: a => a.B1 === 'Тийм' },
      { code: 'REC1', if: a => a.B1 === 'Тийм' && /^Тийм/.test(a.B3 || '') }, { code: 'REC2', if: a => a.B1 === 'Тийм' && /^Тийм/.test(a.B3 || '') }, { code: 'REC3', if: a => a.B1 === 'Тийм' && /^Тийм/.test(a.B3 || '') }] },
  { npc: 'dorj', goal: 'Цэцэрлэгт хүрээлэн дэх Дорж өвөөтэй ярилц', intro: 'Миний ач охин надад утсаар мөнгө шилжүүлэхийг заасан юм. Чи {APP}-даа ерөнхийдөө сэтгэл хангалуун байдаг уу?',
    steps: ['SAT1', 'SAT2', 'SAT3', 'CI1', 'CI2', 'CI3', 'WOM1', 'WOM2', 'WOM3'] },
  { npc: 'oyuka', goal: 'Мөсөн баримлын дэргэд сэтгүүлч Оюукатай ярилц', intro: 'Сайн уу! Би «Дижитал Монгол» нийтлэл бичиж байна. Өөрийн үгээр хэдэн өгүүлбэр хэлээч — хүсэхгүй бол алгасаж болно.',
    steps: ['D1', 'D2', 'D3', 'D4', 'D5', 'D6'] },
  { npc: 'nomin', goal: 'Номин руу буцаж очоод судалгаагаа дуусга', intro: 'Гоё байна, бараг дууслаа! Сүүлд нь өөрийн тухай ерөнхий мэдээлэл — нэр, утас асуухгүй.',
    steps: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'], final: true },
];
const FACES = ['😞', '🙁', '😐', '🙂', '😄'];

/* ---------------- state ---------------- */
const S = { mode: 'start', g: 'm', nick: '', quest: 0, ans: {}, x: 28, y: 27.5, dir: 1, walk: 0, submitted: false, endedEarly: false };
const saved = store.get('appaylal_state');
const keys = {};
let joy = { active: false, dx: 0, dy: 0 };
let near = null, t0 = performance.now(), time = 0;

/* ---------------- canvas sizing ---------------- */
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  VW = window.innerWidth; VH = window.innerHeight;
  cv.width = VW * DPR; cv.height = VH * DPR;
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();
// zoom so map is readable on phones
const zoom = () => Math.max(.62, Math.min(1.15, Math.min(VW, VH) / 620));

/* ---------------- drawing helpers ---------------- */
function rr(x, y, w, h, r, fill) { cx.beginPath(); cx.roundRect(x, y, w, h, r); cx.fillStyle = fill; cx.fill(); }
function drawPerson(px, py, o, scale = 1, dir = 1, phase = 0) {
  const s = scale, bob = Math.sin(phase) * 2 * s;
  cx.save(); cx.translate(px, py);
  cx.fillStyle = 'rgba(0,0,0,.22)'; cx.beginPath(); cx.ellipse(0, 20 * s, 15 * s, 5 * s, 0, 0, Math.PI * 2); cx.fill();
  // legs
  const lg = Math.sin(phase) * 4 * s;
  rr(-8 * s, 8 * s + bob, 6 * s, 13 * s + lg, 3 * s, '#2b2f3a'); rr(2 * s, 8 * s + bob, 6 * s, 13 * s - lg, 3 * s, '#2b2f3a');
  // coat (deel-like winter coat)
  rr(-13 * s, -12 * s + bob, 26 * s, 24 * s, 9 * s, o.coat);
  cx.fillStyle = 'rgba(255,255,255,.25)'; cx.fillRect(-1 * s, -12 * s + bob, 2 * s, 22 * s);
  // scarf
  rr(-11 * s, -14 * s + bob, 22 * s, 6 * s, 3 * s, o.scarf || '#f1c40f');
  // head
  cx.fillStyle = '#f2c8a0'; cx.beginPath(); cx.arc(0, -22 * s + bob, 11 * s, 0, Math.PI * 2); cx.fill();
  // hair
  cx.fillStyle = o.hair;
  if (o.g === 'f') {
    cx.beginPath(); cx.arc(0, -25 * s + bob, 12 * s, Math.PI, 0); cx.fill();
    rr(-12 * s, -26 * s + bob, 6 * s, 22 * s, 3 * s, o.hair); rr(6 * s, -26 * s + bob, 6 * s, 22 * s, 3 * s, o.hair);
  } else { cx.beginPath(); cx.arc(0, -25 * s + bob, 11.5 * s, Math.PI * 1.05, -0.05); cx.fill(); }
  // hat (winter)
  if (o.hat) { rr(-11 * s, -36 * s + bob, 22 * s, 9 * s, 5 * s, o.hat); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(0, -37 * s + bob, 3.5 * s, 0, Math.PI * 2); cx.fill(); }
  // eyes
  cx.fillStyle = '#222'; cx.beginPath(); cx.arc(-4 * s + dir * 1.5 * s, -22 * s + bob, 1.6 * s, 0, 7); cx.arc(4 * s + dir * 1.5 * s, -22 * s + bob, 1.6 * s, 0, 7); cx.fill();
  cx.restore();
}
const PLAYER = g => g === 'f' ? { g: 'f', coat: '#0e9f8f', hair: '#1b1210', scarf: '#ff6b6b', hat: '#ff6b6b' } : { g: 'm', coat: '#2c3e8f', hair: '#16110d', scarf: '#ffb547', hat: '#ffb547' };

/* ---------------- world render ---------------- */
const snow = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), s: .5 + Math.random() * 1.5, v: .2 + Math.random() * .5 }));
const cars = Array.from({ length: 7 }, (_, i) => ({ x: i * 9 * T, lane: i % 2, c: ['#e74c3c', '#f1c40f', '#ecf0f1', '#3498db', '#2ecc71', '#34495e', '#e67e22'][i], v: 70 + (i * 17) % 40 }));

function render(dt) {
  const z = zoom();
  const camX = Math.max(0, Math.min(MW * T - VW / z, S.x * T - VW / z / 2));
  const camY = Math.max(0, Math.min(MH * T - VH / z, S.y * T - VH / z / 2));
  cx.save(); cx.scale(z, z); cx.translate(-camX, -camY);
  // snow ground
  cx.fillStyle = '#eef3f8'; cx.fillRect(0, 0, MW * T, MH * T);
  // subtle ground texture
  cx.fillStyle = '#e2eaf2';
  for (let i = 0; i < 90; i++) { const gx = (i * 977) % (MW * T), gy = (i * 613) % (MH * T); cx.beginPath(); cx.ellipse(gx, gy, 40, 12, 0, 0, 7); cx.fill(); }
  // sidewalks
  cx.fillStyle = '#c9d3df'; cx.fillRect(0, SIDE_N * T, MW * T, 2 * T); cx.fillRect(0, SIDE_S * T, MW * T, 2 * T);
  cx.strokeStyle = '#b5c0cd'; cx.lineWidth = 1;
  for (let x = 0; x < MW * T; x += T) { cx.strokeRect(x, SIDE_N * T, T, 2 * T); cx.strokeRect(x, SIDE_S * T, T, 2 * T); }
  // road
  cx.fillStyle = '#4a515c'; cx.fillRect(0, ROAD.y * T, MW * T, ROAD.h * T);
  cx.fillStyle = '#f5f5f5'; for (let x = 0; x < MW * T; x += 120) cx.fillRect(x, (ROAD.y + 2) * T - 3, 60, 6);
  // crosswalks
  [12, 33].forEach(c => { for (let i = 0; i < 8; i++) { cx.fillStyle = '#f4f4f4'; cx.fillRect(c * T, ROAD.y * T + i * 24 + 4, 3 * T, 12); } });
  cx.fillStyle = 'rgba(255,255,255,.85)'; cx.font = 'bold 22px Segoe UI'; cx.fillText('ЭНХТАЙВНЫ ӨРГӨН ЧӨЛӨӨ', 18 * T, ROAD.y * T + 2 * T + 40);
  // park
  rr(PARK.x * T, PARK.y * T, PARK.w * T, PARK.h * T, 30, '#dfeee6');
  cx.strokeStyle = '#c6d9cd'; cx.lineWidth = 26; cx.beginPath(); cx.moveTo(PARK.x * T + 20, (PARK.y + 6) * T); cx.lineTo((PARK.x + PARK.w) * T - 20, (PARK.y + 6) * T); cx.moveTo((PARK.x + 10) * T, PARK.y * T + 20); cx.lineTo((PARK.x + 10) * T, (PARK.y + PARK.h) * T - 20); cx.stroke();
  cx.fillStyle = '#7b8b80'; cx.font = 'bold 20px Segoe UI'; cx.fillText('ЦЭЦЭРЛЭГТ ХҮРЭЭЛЭН', (PARK.x + 1) * T, (PARK.y + 1) * T);
  // ice sculpture
  const isx = 13.5 * T, isy = 31 * T;
  cx.fillStyle = 'rgba(160,215,255,.85)'; cx.beginPath(); cx.moveTo(isx, isy - 70); cx.lineTo(isx + 38, isy + 10); cx.lineTo(isx - 38, isy + 10); cx.closePath(); cx.fill();
  cx.fillStyle = 'rgba(255,255,255,.7)'; cx.beginPath(); cx.moveTo(isx - 6, isy - 50); cx.lineTo(isx + 6, isy - 30); cx.lineTo(isx - 14, isy); cx.fill();
  rr(isx - 46, isy + 8, 92, 14, 5, '#b8d8ec');
  // benches
  [[7, 30.4], [19, 28.4]].forEach(([bx, by]) => { rr(bx * T, by * T, 70, 14, 4, '#8d6e4f'); });
  // booth (start)
  rr(27 * T, 23.9 * T, 4 * T, 1.2 * T, 10, '#2457d6'); cx.fillStyle = '#fff'; cx.font = 'bold 16px Segoe UI'; cx.fillText('СУДАЛГААНЫ МУХЛАГ', 27 * T + 12, 24.5 * T + 6);
  // bus stop
  rr(33 * T, 22.2 * T, 5 * T, 1.1 * T, 8, '#ffb547'); cx.fillStyle = '#3a2200'; cx.font = 'bold 15px Segoe UI'; cx.fillText('🚌 АВТОБУСНЫ БУУДАЛ', 33 * T + 10, 22.9 * T);
  // buildings
  B.forEach(b => drawBuilding(b));
  // trees (sorted later with people for depth—simple: draw now)
  TREES.forEach(t => drawTree(t.x * T, t.y * T));
  // cars
  cars.forEach(c => {
    c.x += (c.lane ? -1 : 1) * c.v * dt; if (c.x > MW * T + 100) c.x = -100; if (c.x < -100) c.x = MW * T + 100;
    const cy2 = (ROAD.y + (c.lane ? 2.6 : .6)) * T;
    rr(c.x - 38, cy2, 76, 34, 9, c.c); rr(c.x - 20, cy2 + 5, 40, 24, 6, 'rgba(30,40,60,.55)');
    cx.fillStyle = c.lane ? '#ff5a5a' : '#fff7b0'; cx.fillRect(c.lane ? c.x - 40 : c.x + 36, cy2 + 5, 4, 8); cx.fillRect(c.lane ? c.x - 40 : c.x + 36, cy2 + 21, 4, 8);
  });
  // NPCs + player sorted by y
  const ents = NPC.map(n => ({ y: n.y, draw: () => drawNPC(n) }));
  ents.push({ y: S.y, draw: () => { drawPerson(S.x * T, S.y * T, PLAYER(S.g), 1, S.dir, S.walk); if (S.nick) label(S.nick, S.x * T, S.y * T - 50, '#0e1e4d'); } });
  ents.sort((a, b) => a.y - b.y).forEach(e => e.draw());
  // objective arrow
  const q = QUESTS[S.quest];
  if (q && S.mode === 'play') {
    const n = npc(q.npc), tx = n.x * T, ty = n.y * T, ang = Math.atan2(ty - S.y * T, tx - S.x * T), dist = Math.hypot(tx - S.x * T, ty - S.y * T);
    if (dist > 140) { cx.save(); cx.translate(S.x * T + Math.cos(ang) * 60, S.y * T + Math.sin(ang) * 60); cx.rotate(ang); cx.fillStyle = 'rgba(255,181,71,.95)'; cx.beginPath(); cx.moveTo(18, 0); cx.lineTo(-8, -11); cx.lineTo(-3, 0); cx.lineTo(-8, 11); cx.fill(); cx.restore(); }
    // marker bounce over target
    const by2 = ty - 62 + Math.sin(time * 4) * 5; cx.fillStyle = '#ffb547'; cx.beginPath(); cx.arc(tx, by2, 13, 0, 7); cx.fill(); cx.fillStyle = '#3a2200'; cx.font = 'bold 18px Segoe UI'; cx.textAlign = 'center'; cx.fillText('!', tx, by2 + 6); cx.textAlign = 'start';
  }
  cx.restore();
  // snowfall (screen space)
  cx.fillStyle = 'rgba(255,255,255,.85)';
  snow.forEach(p => { p.y += p.v * dt * .25; p.x += Math.sin(time + p.y * 10) * .0004; if (p.y > 1) { p.y = 0; p.x = Math.random(); } cx.beginPath(); cx.arc(p.x * VW, p.y * VH, p.s * 1.6, 0, 7); cx.fill(); });
}
function label(txt, x, y, bg) { cx.font = 'bold 13px Segoe UI'; const w = cx.measureText(txt).width + 14; rr(x - w / 2, y - 12, w, 20, 8, bg); cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.fillText(txt, x, y + 3); cx.textAlign = 'start'; }
function drawNPC(n) {
  const done = QUESTS.every((q, i) => q.npc !== n.id || i < S.quest);
  drawPerson(n.x * T, n.y * T, n, 1, 1, Math.sin(time * 2 + n.x) * .3);
  label((done ? '✓ ' : '') + n.name, n.x * T, n.y * T - 52, done ? '#1e8e5a' : '#2457d6');
}
function drawTree(x, y) {
  cx.fillStyle = 'rgba(0,0,0,.15)'; cx.beginPath(); cx.ellipse(x, y + 18, 20, 7, 0, 0, 7); cx.fill();
  rr(x - 4, y - 4, 8, 22, 3, '#6d4c33');
  [['#2f6e4f', 26, -10], ['#3d8b63', 20, -26], ['#4fa676', 13, -39]].forEach(([c, r, dy]) => { cx.fillStyle = c; cx.beginPath(); cx.moveTo(x, y + dy - r); cx.lineTo(x + r, y + dy + r * .55); cx.lineTo(x - r, y + dy + r * .55); cx.fill(); });
  cx.fillStyle = 'rgba(255,255,255,.85)'; cx.beginPath(); cx.moveTo(x, y - 52); cx.lineTo(x + 8, y - 42); cx.lineTo(x - 8, y - 42); cx.fill();
}
function drawBuilding(b) {
  const x = b.x * T, y = b.y * T, w = b.w * T, h = b.h * T;
  const pal = { mall: ['#3c6fd8', '#2a56b8', '#bfe0ff'], bank: ['#e8e2d4', '#cfc6b2', '#9cc3e6'], cafe: ['#a0623a', '#7e4a2a', '#ffe1a8'], apt: ['#d8b98f', '#c19f74', '#ffe9b8'], apt2: ['#9fb4c7', '#8399ad', '#fff1c6'] }[b.kind];
  cx.fillStyle = 'rgba(0,0,0,.18)'; cx.fillRect(x + 10, y + 14, w, h);
  rr(x, y, w, h, 10, pal[0]);
  cx.fillStyle = pal[1]; cx.fillRect(x, y, w, 26);
  // snow on roof
  rr(x - 4, y - 8, w + 8, 16, 8, '#ffffff');
  // windows
  const lit = (i) => ((i * 7919 + Math.floor(time / 3)) % 5) !== 0;
  for (let yy = y + 40, r = 0; yy < y + h - 70; yy += 46, r++) for (let xx = x + 18, c = 0; xx < x + w - 30; xx += 44, c++) rr(xx, yy, 28, 30, 4, lit(r * 31 + c) ? pal[2] : '#5d6b80');
  if (b.label) {
    cx.font = 'bold 22px Segoe UI'; const tw = cx.measureText(b.label).width + 26;
    rr(x + w / 2 - tw / 2, y + h - 64, tw, 34, 8, b.kind === 'mall' ? '#ffb547' : b.kind === 'bank' ? '#0e1e4d' : '#3a1f10');
    cx.fillStyle = b.kind === 'mall' ? '#3a2200' : '#fff'; cx.textAlign = 'center'; cx.fillText(b.label, x + w / 2, y + h - 40); cx.textAlign = 'start';
  }
  if (b.door) { rr(b.door * T - 26, y + h - 26, 52, 26, 4, '#29323f'); cx.fillStyle = '#9fd3ff'; cx.fillRect(b.door * T - 22, y + h - 22, 20, 22); cx.fillRect(b.door * T + 2, y + h - 22, 20, 22); }
}

/* ---------------- movement & collision ---------------- */
function blocked(nx, ny) {
  if (nx < .5 || ny < 1 || nx > MW - .5 || ny > MH - .3) return true;
  const r = .28;
  for (const b of B) if (nx + r > b.x && nx - r < b.x + b.w && ny > b.y && ny - r < b.y + b.h) return true;
  for (const t of SOLID_TREES) if (nx + r > t.x && nx - r < t.x + t.w && ny > t.y && ny - r < t.y + t.h) return true;
  for (const n of NPC) if (Math.hypot(nx - n.x, ny - n.y) < .55) return true;
  return false;
}
function update(dt) {
  if (S.mode !== 'play') return;
  let dx = 0, dy = 0;
  if (keys.ArrowLeft || keys.a || keys.A) dx -= 1; if (keys.ArrowRight || keys.d || keys.D) dx += 1;
  if (keys.ArrowUp || keys.w || keys.W) dy -= 1; if (keys.ArrowDown || keys.s || keys.S) dy += 1;
  if (joy.active) { dx = joy.dx; dy = joy.dy; }
  const m = Math.hypot(dx, dy);
  if (m > .1) {
    const sp = 4.6 * dt / Math.max(1, m);
    const nx = S.x + dx * sp, ny = S.y + dy * sp;
    if (!blocked(nx, S.y)) S.x = nx; if (!blocked(S.x, ny)) S.y = ny;
    if (dx) S.dir = Math.sign(dx); S.walk += dt * 12;
  }
  // nearest NPC
  near = null; let best = 1.6;
  NPC.forEach(n => { const d = Math.hypot(n.x - S.x, n.y - S.y); if (d < best) { best = d; near = n; } });
  $('talkBtn').classList.toggle('hidden', !near);
  if (near) $('talkBtn').textContent = '💬 ' + near.name + 'тай ярих';
}

/* ---------------- HUD ---------------- */
function totalSteps() { return QUESTS.reduce((s, q) => s + q.steps.filter(st => !st.if || st.if(S.ans)).length, 0); }
function doneSteps() { let c = 0; QUESTS.forEach(q => q.steps.forEach(st => { const code = st.code || st; if ((!st.if || st.if(S.ans)) && S.ans[code] !== undefined) c++; })); return c; }
function hud() {
  const q = QUESTS[S.quest];
  $('questText').textContent = q ? q.goal : 'Судалгаа дууслаа — баярлалаа!';
  const p = Math.round(100 * doneSteps() / totalSteps());
  $('progressBar').style.width = p + '%'; $('progressText').textContent = p + '% бөглөгдсөн';
}

/* ---------------- dialogue ---------------- */
let dlg = null; // {quest, idx, list}
const appName = () => (S.ans.A3 && !/^Бусад/.test(S.ans.A3)) ? S.ans.A3 : 'таны апп';
function openTalk(n) {
  const q = QUESTS[S.quest];
  const nObj = n;
  showDlgShell(nObj);
  if (!q || q.npc !== n.id) {
    // chit-chat with NPCs that are not the current target
    const idx = QUESTS.findIndex((qq, i) => qq.npc === n.id && i >= S.quest);
    const target = q ? npc(q.npc).name : null;
    $('dlgSay').textContent = idx === -1 || !q ? 'Баярлалаа! Чи надад аль хэдийн тусалсан 😊' : `Сайн уу! Эхлээд ${target}-тай ярилцаарай, тэгээд над дээр ирээрэй 😉`;
    $('dlgQ').textContent = ''; $('dlgOpts').innerHTML = ''; $('dlgStep').textContent = '';
    nav([{ t: 'Ойлголоо', cls: 'next', fn: closeDlg }]);
    return;
  }
  dlg = { q, idx: -1 };
  $('dlgSay').textContent = q.intro.replace('{APP}', appName());
  $('dlgQ').textContent = ''; $('dlgOpts').innerHTML = ''; $('dlgStep').textContent = '';
  nav([{ t: 'Тэгье! ▶', cls: 'next', fn: () => step(+1) }]);
}
function showDlgShell(n) {
  S.mode = 'talk'; $('talkBtn').classList.add('hidden');
  $('dlg').classList.remove('hidden');
  $('dlgAvatar').textContent = n.av; $('dlgName').textContent = n.name; $('dlgRole').textContent = n.role;
}
function closeDlg() { $('dlg').classList.add('hidden'); S.mode = 'play'; dlg = null; save(); }
function activeSteps() { return dlg.q.steps.filter(st => !st.if || st.if(S.ans)).map(st => st.code || st); }
function step(delta) {
  const list = activeSteps();
  dlg.idx += delta;
  if (dlg.idx < 0) dlg.idx = 0;
  // A1 = Үгүй → судалгаа дуусна (Google Form-ын логиктой адил)
  if (S.ans.A1 && /^Үгүй/.test(S.ans.A1) && dlg.q === QUESTS[0] && list[dlg.idx] !== 'CONSENT' && list[dlg.idx] !== 'A1') return finishEarly();
  if (dlg.idx >= list.length) return questDone();
  ask(list[dlg.idx], dlg.idx, list.length);
}
function nav(btns) {
  const el = $('dlgNav'); el.innerHTML = '';
  btns.forEach(b => { const e = document.createElement('button'); e.className = b.cls; e.textContent = b.t; if (b.disabled) e.disabled = true; e.onclick = b.fn; el.appendChild(e); b.el = e; });
  return btns;
}
const PROMPTS = {
  scale: ['Энэ өгүүлбэртэй хэр санал нийлэх вэ?', 'Үүнийг хэр үнэлэх вэ?', 'Чиний бодлоор?', 'Санал чинь ямар байна?'],
};
function ask(code, i, n) {
  const q = Q[code]; const box = $('dlgOpts'); box.innerHTML = '';
  $('dlgStep').textContent = `${i + 1} / ${n}`;
  $('dlgSay').textContent = code === 'ATT1' ? 'Нэг шалгах асуулт байна — анхааралтай уншаарай 👀' : q.type === 'scale' ? PROMPTS.scale[i % 4] + ` (${appName()})` : '';
  $('dlgQ').textContent = q.text;
  const prev = S.ans[code];
  const backBtn = { t: '◀ Буцах', cls: 'back', fn: () => step(-1) };
  const answer = (v) => { S.ans[code] = v; save(); hud(); step(+1); };
  if (q.type === 'scale') {
    const g = document.createElement('div'); g.className = 'likert';
    q.options.forEach((o, k) => { const b = document.createElement('button'); b.className = 'lk' + (prev === o ? ' opt on' : ''); b.innerHTML = `<span class="f">${FACES[k]}</span><span class="n">${o}</span>`; b.onclick = () => answer(o); g.appendChild(b); });
    box.appendChild(g);
    const l = document.createElement('div'); l.className = 'lk-labels'; l.innerHTML = '<span>Огт санал нийлэхгүй</span><span>Бүрэн санал нийлж байна</span>'; box.appendChild(l);
    nav(i > 0 ? [backBtn] : []);
  } else if (q.type === 'radio' || q.type === 'list') {
    const wrap = document.createElement('div'); wrap.className = q.options.length > 6 ? 'grid2' : 'dlg-opts';
    q.options.forEach(o => { const b = document.createElement('button'); b.className = 'opt' + (prev === o ? ' on' : ''); b.textContent = o; b.onclick = () => answer(o); wrap.appendChild(b); });
    box.appendChild(wrap);
    if (q.other) {
      const inp = document.createElement('input'); inp.className = 'other'; inp.placeholder = 'Бусад (бичнэ үү)…'; inp.value = prev && prev.other ? prev.other : ''; box.appendChild(inp);
      const btns = nav([...(i > 0 ? [backBtn] : []), { t: 'Бусад гэж хариулах ▶', cls: 'next', disabled: !inp.value.trim(), fn: () => answer({ other: inp.value.trim() }) }]);
      inp.oninput = () => btns[btns.length - 1].el.disabled = !inp.value.trim();
    } else nav([...(i > 0 ? [backBtn] : []), ...(!q.required ? [{ t: 'Алгасах', cls: 'skip', fn: () => answer('') }] : [])]);
  } else if (q.type === 'checkbox') {
    const sel = new Set(Array.isArray(prev) ? prev : (prev && prev.list) || []);
    const wrap = document.createElement('div'); wrap.className = 'grid2';
    q.options.forEach(o => { const b = document.createElement('button'); b.className = 'opt' + (sel.has(o) ? ' on' : ''); b.textContent = (sel.has(o) ? '☑ ' : '☐ ') + o; b.onclick = () => { sel.has(o) ? sel.delete(o) : sel.add(o); b.classList.toggle('on'); b.textContent = (sel.has(o) ? '☑ ' : '☐ ') + o; upd(); }; wrap.appendChild(b); });
    box.appendChild(wrap);
    let inp = null;
    if (q.other) { inp = document.createElement('input'); inp.className = 'other'; inp.placeholder = 'Бусад (бичнэ үү)…'; inp.value = prev && prev.other ? prev.other : ''; inp.oninput = () => upd(); box.appendChild(inp); }
    const btns = nav([...(i > 0 ? [backBtn] : []), { t: 'Үргэлжлүүлэх ▶', cls: 'next', fn: () => answer({ list: [...sel], other: inp ? inp.value.trim() : '' }) }]);
    const upd = () => { btns[btns.length - 1].el.disabled = q.required && sel.size === 0 && !(inp && inp.value.trim()); };
    upd();
  } else if (q.type === 'text') {
    const ta = document.createElement('textarea'); ta.placeholder = 'Энд бичнэ үү… (кирилл, латин аль нь ч болно)'; ta.value = prev || ''; box.appendChild(ta);
    nav([...(i > 0 ? [backBtn] : []), { t: 'Алгасах', cls: 'skip', fn: () => answer('') }, { t: 'Хадгалах ▶', cls: 'next', fn: () => answer(ta.value.trim()) }]);
    setTimeout(() => ta.focus(), 50);
  }
  if (code === 'CONSENT') { $('dlgSay').textContent = 'Оролцох нь сайн дурынх, нэр, утас, дансны мэдээлэл асуухгүй. Хүссэн үедээ зогсоож болно.'; }
}
function questDone() {
  const q = dlg.q;
  if (q.final) return submit();
  S.quest++; save(); hud();
  $('dlgQ').textContent = ''; $('dlgOpts').innerHTML = ''; $('dlgStep').textContent = '';
  const next = QUESTS[S.quest];
  $('dlgSay').textContent = `Маш их баярлалаа! 🙏 Одоо ${next.goal.charAt(0).toLowerCase() + next.goal.slice(1)}.`;
  nav([{ t: 'За ▶', cls: 'next', fn: closeDlg }]);
}
function finishEarly() { S.endedEarly = true; submit(); }

/* ---------------- submit to Google Form ---------------- */
function buildPayload() {
  const a = S.ans, p = new URLSearchParams();
  const put = code => {
    const q = Q[code], v = a[code]; if (v === undefined || v === '' || v === null) return;
    const key = 'entry.' + q.entry;
    if (q.type === 'checkbox') { (v.list || []).forEach(x => p.append(key, x)); if (v.other) { p.append(key, '__other_option__'); p.append(key + '.other_option_response', v.other); } }
    else if (typeof v === 'object' && v.other) { p.append(key, '__other_option__'); p.append(key + '.other_option_response', v.other); }
    else p.append(key, v);
  };
  const pages = [0, 1];
  ['CONSENT', 'A1'].forEach(put);
  if (!/^Үгүй/.test(a.A1 || '')) {
    ['A2a', 'A2b', 'A3', 'A4', 'A5'].forEach(put);
    pages.push(2); QUESTS[1].steps.concat(QUESTS[2].steps, QUESTS[3].steps).forEach(put);
    pages.push(3); put('B1');
    if (a.B1 === 'Тийм') { pages.push(4); put('B2'); put('B3'); if (/^Тийм/.test(a.B3 || '')) { pages.push(5); ['REC1', 'REC2', 'REC3'].forEach(put); } }
    pages.push(6); QUESTS[5].steps.forEach(put);
    pages.push(7); QUESTS[6].steps.forEach(put);
    pages.push(8); QUESTS[7].steps.forEach(put);
  }
  p.append('pageHistory', pages.join(','));
  p.append('fvv', '1'); p.append('fbzx', FBZX); p.append('partialResponse', JSON.stringify([null, null, FBZX]));
  return p;
}
async function submit() {
  if (S.submitted) return showEnd(true);
  $('dlg').classList.add('hidden'); S.mode = 'end';
  showEnd(null);
  try {
    await fetch(SUBMIT_URL, { method: 'POST', mode: 'no-cors', body: buildPayload() });
    S.submitted = true; store.set('appaylal_done', true); store.del('appaylal_state'); showEnd(true);
  } catch (e) { showEnd(false); }
}
function showEnd(ok) {
  $('hud').classList.add('hidden'); $('end').classList.remove('hidden');
  $('btnFormEnd').href = FORM_URL;
  $('btnRetry').classList.toggle('hidden', ok !== false);
  if (ok === null) { $('endTitle').textContent = 'Илгээж байна…'; $('endText').textContent = 'Таны хариултыг судалгааны маягт руу илгээж байна.'; return; }
  if (ok === false) { $('endTitle').textContent = 'Илгээж чадсангүй'; $('endText').textContent = 'Интернэт холболтоо шалгаад «Дахин илгээх» дарна уу. Хариулт тань энэ төхөөрөмжид хадгалагдсан.'; return; }
  $('endTitle').textContent = S.endedEarly ? 'Баярлалаа!' : 'Судалгаа амжилттай илгээгдлээ! 🎉';
  $('endText').textContent = S.endedEarly ? 'Сүүлийн 3 сард мобайл банк, финтек апп ашиглаагүй тул асуулга энд дуусна. Цаг гаргасанд баярлалаа!'
    : `${S.nick ? S.nick + ', т' : 'Т'}аны хариулт Google Form-ын бусад хариулттай хамт нэгтгэгдэнэ. Найз нөхөддөө энэ тоглоомыг илгээж туслаарай 🙏`;
}
$('btnRetry').onclick = () => { S.submitted = false; submit(); };

/* ---------------- save / resume ---------------- */
function save() { store.set('appaylal_state', { g: S.g, nick: S.nick, quest: S.quest, ans: S.ans, x: S.x, y: S.y }); }

/* ---------------- input ---------------- */
window.addEventListener('keydown', e => {
  keys[e.key] = true;
  if (S.mode === 'play' && near && (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); openTalk(near); }
});
window.addEventListener('keyup', e => { keys[e.key] = false; });
$('talkBtn').onclick = () => near && openTalk(near);
const jz = $('joy'), jk = $('joyKnob');
function joyMove(t) { const r = jz.getBoundingClientRect(); let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2); const m = Math.hypot(dx, dy), max = 45; if (m > max) { dx *= max / m; dy *= max / m; } jk.style.left = 40 + dx + 'px'; jk.style.top = 40 + dy + 'px'; joy = { active: true, dx: dx / max, dy: dy / max }; }
jz.addEventListener('pointerdown', e => { jz.setPointerCapture(e.pointerId); joyMove(e); });
jz.addEventListener('pointermove', e => { if (joy.active) joyMove(e); });
const joyEnd = () => { joy = { active: false, dx: 0, dy: 0 }; jk.style.left = '40px'; jk.style.top = '40px'; };
jz.addEventListener('pointerup', joyEnd); jz.addEventListener('pointercancel', joyEnd);
// tap-to-walk on canvas (mobile & mouse)
let tapTarget = null;
cv.addEventListener('pointerdown', e => {
  if (S.mode !== 'play') return; const z = zoom();
  const camX = Math.max(0, Math.min(MW * T - VW / z, S.x * T - VW / z / 2)), camY = Math.max(0, Math.min(MH * T - VH / z, S.y * T - VH / z / 2));
  tapTarget = { x: (e.clientX / z + camX) / T, y: (e.clientY / z + camY) / T };
});
function tapWalk() {
  if (!tapTarget || S.mode !== 'play' || joy.active) return;
  const dx = tapTarget.x - S.x, dy = tapTarget.y - S.y, m = Math.hypot(dx, dy);
  if (m < .2) { tapTarget = null; joy.dx = joy.dy = 0; return; }
  joy.dx = dx / m; joy.dy = dy / m;
  const px = S.x, py = S.y; joy.active = true; update(1 / 60); joy.active = false;
  if (Math.hypot(S.x - px, S.y - py) < .001) tapTarget = null; // blocked
}

/* ---------------- screens ---------------- */
$('btnForm').href = FORM_URL; $('btnFormEnd').href = FORM_URL;
$('btnGame').onclick = () => {
  $('start').classList.add('hidden');
  if (saved && saved.ans && Object.keys(saved.ans).length && !store.get('appaylal_done')) {
    Object.assign(S, saved); startPlay(); return;
  }
  $('pick').classList.remove('hidden');
};
['pvM', 'pvF'].forEach((id, i) => {
  const k = $(id).getContext('2d');
  k.fillStyle = 'rgba(255,255,255,.12)'; k.beginPath(); k.arc(70, 95, 62, 0, 7); k.fill();
  const g = i ? 'f' : 'm', o = PLAYER(g), s = 2.3;
  // simple standalone preview (same look as in-game)
  k.save(); k.translate(70, 112);
  const R = (x, y, w, h, r, f) => { k.beginPath(); k.roundRect(x, y, w, h, r); k.fillStyle = f; k.fill(); };
  R(-8 * s, 8 * s, 6 * s, 13 * s, 3 * s, '#2b2f3a'); R(2 * s, 8 * s, 6 * s, 13 * s, 3 * s, '#2b2f3a');
  R(-13 * s, -12 * s, 26 * s, 24 * s, 9 * s, o.coat); R(-11 * s, -14 * s, 22 * s, 6 * s, 3 * s, o.scarf);
  k.fillStyle = '#f2c8a0'; k.beginPath(); k.arc(0, -22 * s, 11 * s, 0, 7); k.fill(); k.fillStyle = o.hair;
  if (g === 'f') { k.beginPath(); k.arc(0, -25 * s, 12 * s, Math.PI, 0); k.fill(); R(-12 * s, -26 * s, 6 * s, 22 * s, 3 * s, o.hair); R(6 * s, -26 * s, 6 * s, 22 * s, 3 * s, o.hair); }
  else { k.beginPath(); k.arc(0, -25 * s, 11.5 * s, Math.PI * 1.05, -0.05); k.fill(); }
  R(-11 * s, -36 * s, 22 * s, 9 * s, 5 * s, o.hat); k.fillStyle = '#fff'; k.beginPath(); k.arc(0, -37 * s, 3.5 * s, 0, 7); k.fill();
  k.fillStyle = '#222'; k.beginPath(); k.arc(-4 * s, -22 * s, 1.6 * s, 0, 7); k.arc(4 * s, -22 * s, 1.6 * s, 0, 7); k.fill();
  k.restore();
});
document.querySelectorAll('.char').forEach(b => b.onclick = () => {
  document.querySelectorAll('.char').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); S.g = b.dataset.g; $('btnPlay').disabled = false;
});
$('btnPlay').onclick = () => { S.nick = $('nick').value.trim().slice(0, 16); $('pick').classList.add('hidden'); startPlay(); };
function startPlay() { S.mode = 'play'; $('hud').classList.remove('hidden'); hud(); save(); }

/* ---------------- loop ---------------- */
function loop(now) {
  const dt = Math.min(.05, (now - t0) / 1000); t0 = now; time += dt;
  if (S.mode === 'play') { if (tapTarget && !joy.active) tapWalk(); else update(dt); }
  render(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
// expose for testing
window.__appAyalal = { S, buildPayload, QUESTS, NPC, openTalk: id => openTalk(npc(id)) };
})();
