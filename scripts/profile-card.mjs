// Renders the animated hero (assets/hero.svg) and the profile stats image (assets/profile.svg), each with a
// narrow cut for phones.
// Pure CSS animation with embedded fonts, so it plays inside a README <img>. Every animated element's
// resting style is its final state, so reduced motion simply shows the finished image.
import { readFileSync } from 'node:fs';

// drixot.com design tokens.
const C = { bg: '#0e0d0c', surface: '#161513', line: '#2b2824', lineStrong: '#3e3a34', ink: '#f3efe8', muted: '#9e978d', ember: '#e8763c', emberHi: '#f2874e' };
const EASE = 'cubic-bezier(.22,1,.36,1)'; // drixot.com --ease
const font = (file) => readFileSync(new URL(`./fonts/${file}`, import.meta.url)).toString('base64');
const FONT_FILES = {
  Instrument: [400, 'instrument-serif-latin-400-normal.woff2'],
  Geist: [400, 'geist-sans-latin-400-normal.woff2'],
  GMono: [400, 'geist-mono-latin-400-normal.woff2'],
};
const fonts = (...families) => families.map((f) => [f, ...FONT_FILES[f]]).map(([family, weight, file]) => `@font-face{font-family:${family};font-weight:${weight};src:url(data:font/woff2;base64,${font(file)})}`).join('');
const FONTS = fonts('Instrument', 'Geist', 'GMono');
// Instrument Serif advance widths (2000 units per em), for laying out the rolling digits.
const ADV = { 0: 920, 1: 498, 2: 808, 3: 742, 4: 786, 5: 764, 6: 808, 7: 728, 8: 866, 9: 704, ',': 434 };

const LAYOUTS = {
  wide: { W: 1200, pad: 64, num: 280, line: 31, mono: 20, rows: 11, chart: 7.4, monthStep: 1 },
  narrow: { W: 600, pad: 36, num: 176, line: 30, mono: 21, rows: 8, chart: 9, monthStep: 2 },
};

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (x) => x.toLocaleString('en-US');
const f1 = (v) => Math.round(v * 10) / 10;
const plural = (k, word) => `${n(k)} ${word}${k === 1 ? '' : 's'}`;
const utc = (iso) => new Date(`${iso}T00:00:00Z`);
const md = (iso, year) => utc(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year && { year: 'numeric' }), timeZone: 'UTC' });
const WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

// weeks: [[{ date: 'YYYY-MM-DD', count }]] in calendar order.
export function summarize(weeks) {
  const days = weeks.flat();
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // Today may simply not have started yet, so a streak can end yesterday.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i -= 1;
  let current = 0;
  for (; i >= 0 && days[i].count > 0; i -= 1) current += 1;
  const best = days.reduce((b, d) => (d.count > b.count ? d : b), { count: 0, date: null });
  return { days, current, longest, best };
}

// Longest run of whole calendar months under a tenth of the busiest month, if at least two long.
export function quietStretch(days) {
  const months = [];
  days.forEach((d, i) => {
    const key = d.date.slice(0, 7);
    if (months.at(-1)?.key !== key) months.push({ key, from: i, to: i, sum: 0 });
    Object.assign(months.at(-1), { to: i, sum: months.at(-1).sum + d.count });
  });
  const full = months.slice(1, -1); // the first and last months are partial
  const peak = Math.max(0, ...full.map((m) => m.sum));
  let best = null;
  let start = 0;
  full.forEach((m, i) => {
    if (m.sum >= peak / 10) start = i + 1;
    else if (i - start + 1 > (best?.length ?? 1)) best = { length: i - start + 1, from: full[start].from, to: m.to };
  });
  return peak > 0 && best?.length >= 2 && best.length <= 12 ? best : null;
}

// Digits roll up from blank into place, inside a clip exactly as tall as the figures.
function odometer(value, x, baseline, size, id) {
  let cx = x;
  let col = 0;
  const digits = [];
  const marks = [];
  for (const ch of n(value)) {
    const adv = ((ADV[ch] ?? 920) / 2000) * size;
    if (/\d/.test(ch)) {
      const d = Number(ch);
      const glyphs = Array.from({ length: 10 + d + 1 }, (_, k) => `<text y="${f1((k + 1) * size)}">${k % 10}</text>`).join('');
      digits.push(`<g transform="translate(${f1(cx + adv / 2)} ${baseline})"><g class="roll" style="transform:translateY(${f1(-(11 + d) * size)}px);animation-delay:${f1(0.3 + col * 0.09)}s">${glyphs}</g></g>`);
      col += 1;
    } else {
      marks.push(`<text class="fade" style="animation-delay:1.2s" x="${f1(cx + adv / 2)}" y="${baseline}">${esc(ch)}</text>`);
    }
    cx += adv;
  }
  const top = f1(baseline - size * 0.82);
  return `<clipPath id="${id}"><rect x="0" y="${top}" width="100%" height="${f1(size * 0.84)}"/></clipPath>
<g fill="${C.ink}" font-family="Instrument" font-size="${size}" text-anchor="middle"><g clip-path="url(#${id})">${digits.join('')}</g>${marks.join('')}</g>`;
}

// Stable pseudo-random word lengths per date, so a day's redaction never changes between refreshes.
function words(date, length, unit) {
  let h = 2166136261;
  for (const ch of date) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 2 ** 32);
  const out = [];
  let left = length;
  while (left > unit * 0.6) {
    const w = Math.min(left, unit * (1.2 + rnd() * 3.4));
    out.push(w);
    left -= w + unit * 0.38;
  }
  return out;
}

function hero(L, total, privateCount) {
  const { pad, num, line } = L;
  const yNum = pad + 14 + num * 0.82;
  const y1 = yNum + num * 0.2 + line * 1.15; // clear of the comma's tail
  const lines = privateCount > 0
    ? [`of my ${plural(total, 'contribution')} this year`, `${privateCount === total ? 'all ' : ''}went into private repos.`]
    : [`${total === 1 ? 'contribution' : 'contributions'} this year,`, 'every one of them in public.'];
  return {
    bottom: y1 + line * 1.2,
    svg: `${odometer(privateCount > 0 ? privateCount : total, pad - num * 0.02, f1(yNum), num, `odo-${L.W}`)}
<g font-family="Geist" font-size="${line}">
<text class="up" style="animation-delay:1.3s" x="${pad}" y="${f1(y1)}" fill="${C.ink}">${lines[0]}</text>
<text class="up" style="animation-delay:1.42s" x="${pad}" y="${f1(y1 + line * 1.2)}" fill="${C.ember}">${lines[1]}</text>
</g>`,
  };
}

// Streak sentences, one line wide or two lines narrow, ending on the given baseline.
function streaks(L, s, x, yLast, oneLine) {
  if (!s.longest) return '';
  const dim = (t) => `<tspan fill-opacity=".6">${t}</tspan>`;
  const hot = (t) => `<tspan fill="${C.ember}">${t}</tspan>`;
  const parts = [dim('Longest streak ') + hot(plural(s.longest, 'day')) + dim('.')];
  if (s.current) parts.push(dim('Right now, ') + hot(n(s.current)) + dim(' in a row.'));
  const lines = oneLine ? [parts.join(dim(' '))] : parts;
  return lines.map((t, i) => `<text class="fade" style="animation-delay:${f1(2 + i * 0.12)}s" x="${x}" y="${f1(yLast - (lines.length - 1 - i) * L.mono * 1.6)}" font-family="GMono" font-size="${L.mono}" fill="${C.ink}">${t}</text>`).join('');
}

// The last few days as a blacked-out log: real dates and counts, bar length is the count, contents hidden.
function log(L, days, x, y, w) {
  const { mono, rows: count } = L;
  const rows = days.slice(-count).reverse();
  const max = Math.max(1, ...rows.map((d) => d.count));
  const pitch = mono * 1.9;
  const bx = x + mono * 4.4;
  const bw = w - mono * 4.4 - mono * 2.6;
  const body = rows.map((d, i) => {
    const yy = f1(y + mono * 2.6 + i * pitch);
    const t = 1 + i * 0.13;
    let mid = '';
    if (d.count > 0) {
      let cx = bx;
      mid = words(d.date, Math.max(mono * 1.2, (d.count / max) * bw), mono).map((ww, j) => {
        const r = `<rect class="swipe" style="animation-delay:${f1(t + 0.12 + j * 0.07)}s" x="${f1(cx)}" y="${f1(yy - mono * 0.86)}" width="${f1(ww)}" height="${f1(mono * 1.1)}" rx="2"/>`;
        cx += ww + mono * 0.38;
        return r;
      }).join('');
      mid = `<g fill="${C.ember}" fill-opacity="${f1(0.68 + (0.32 * d.count) / max)}">${mid}</g>`;
      if (i === 0) mid += `<rect class="caret" x="${f1(cx + 2)}" y="${f1(yy - mono * 0.86)}" width="${f1(mono * 0.5)}" height="${f1(mono * 1.1)}" fill="${C.emberHi}"/>`;
    } else {
      mid = `<text class="fade" style="animation-delay:${f1(t + 0.12)}s" x="${f1(bx)}" y="${yy}" fill-opacity=".55">${i === 0 ? 'not yet' : 'nothing'}</text>`;
      if (i === 0) mid += `<rect class="caret" x="${f1(bx + mono * 4.6)}" y="${f1(yy - mono * 0.86)}" width="${f1(mono * 0.5)}" height="${f1(mono * 1.1)}" fill="${C.emberHi}"/>`;
    }
    return `<g class="fade" style="animation-delay:${f1(t)}s"><text x="${x}" y="${yy}" fill-opacity=".72">${md(d.date)}</text><text x="${x + w}" y="${yy}" text-anchor="end">${n(d.count)}</text></g>${mid}`;
  }).join('');
  return {
    bottom: y + mono * 2.6 + (rows.length - 1) * pitch,
    svg: `<g font-family="GMono" font-size="${mono}" fill="${C.ink}">
<text class="fade" style="animation-delay:.8s" x="${x}" y="${y}" fill="${C.ember}" font-size="${f1(mono * 0.8)}">// LAST ${rows.length} DAYS / CONTENTS REDACTED</text>${body}</g>`,
  };
}

// Every day of the year as one plotted line, labelled in plain sentences as the pen reaches them.
function year(L, s, top) {
  const { W, pad, mono } = L;
  const { days, best } = s;
  const base = top + mono * L.chart;
  const [x0, x1] = [pad, W - pad];
  const max = Math.max(1, best.count);
  const x = (i) => x0 + (i / Math.max(1, days.length - 1)) * (x1 - x0);
  const y = (c) => base - (Math.sqrt(c) / Math.sqrt(max)) * (base - top - mono * 2.2); // sqrt keeps the quiet days visible
  const [start, dur] = [1.6, 2.6];
  const at = (i) => f1(start + (i / Math.max(1, days.length - 1)) * dur);
  const pts = days.map((d, i) => `${f1(x(i))},${f1(y(d.count))}`).join(' L');
  const months = days.map((d, i) => [d, i]).filter(([d, i]) => d.date.endsWith('-01') && i > 3 && i < days.length - 4).filter((_, k) => k % L.monthStep === 0);
  const ticks = months.map(([d, i]) => `<text x="${f1(x(i))}" y="${f1(base + mono * 1.7)}">${utc(d.date).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`).join('');
  const notes = [];
  if (best.count > 0) {
    const bi = days.findIndex((d) => d.date === best.date);
    const right = x(bi) < (x0 + x1) / 2;
    const tx = x(bi) + (right ? 14 : -14);
    notes.push(`<text class="fade" style="animation-delay:${at(bi)}s" x="${f1(tx)}" y="${f1(y(best.count) + mono * 0.35)}" text-anchor="${right ? 'start' : 'end'}">${md(best.date)}. <tspan fill="${C.ember}">${n(best.count)}</tspan> in one day.</text>`);
  }
  const q = quietStretch(days);
  if (q && x(q.to) - x(q.from) > mono * 12) {
    const mid = (q.from + q.to) / 2;
    notes.push(`<text class="fade" style="animation-delay:${at(mid)}s" x="${f1(x(mid))}" y="${f1(base - mono * 2.4)}" text-anchor="middle" fill-opacity=".55">${WORDS[q.length]} quiet months.</text>`);
  }
  const last = days.length - 1;
  const [lx, ly] = [f1(x(last)), f1(y(days[last]?.count ?? 0))];
  return `<g font-family="GMono" font-size="${mono}" fill="${C.ink}">
<text class="fade" style="animation-delay:${start - 0.3}s" x="${x0}" y="${f1(top)}" fill="${C.ember}" font-size="${f1(mono * 0.8)}">// EVERY DAY SINCE ${md(days[0].date, true).toUpperCase()}</text>
<line class="fade" style="animation-delay:${start - 0.3}s" x1="${x0}" x2="${x1}" y1="${f1(base)}" y2="${f1(base)}" stroke="${C.ink}" stroke-opacity=".16"/>
<path class="draw" style="animation-delay:${start}s;animation-duration:${dur}s" pathLength="1" d="M${pts}" fill="none" stroke="${C.ember}" stroke-width="2" stroke-linejoin="round"/>
<g class="fade" style="animation-delay:${start - 0.3}s" font-size="${f1(mono * 0.82)}" fill-opacity=".58" text-anchor="middle">${ticks}</g>
${notes.join('\n')}
<circle class="ripple" cx="${lx}" cy="${ly}" r="7" fill="none" stroke="${C.emberHi}" stroke-width="2"/>
<circle class="fade" style="animation-delay:${f1(start + dur)}s" cx="${lx}" cy="${ly}" r="6" fill="${C.emberHi}"/>
</g>`;
}

export function renderCard({ total, privateCount, weeks, layout = 'wide' }) {
  const L = LAYOUTS[layout];
  const s = summarize(weeks);
  const h = hero(L, total, privateCount);
  let body;
  let yTop;
  if (layout === 'wide') {
    const lg = log(L, s.days, 660, L.pad + 28, L.W - L.pad - 660);
    const yLast = Math.max(lg.bottom, h.bottom + L.mono * 2.6); // sits on the log's last row
    body = `${h.svg}\n${streaks(L, s, L.pad, yLast, true)}\n${lg.svg}`;
    yTop = yLast + L.mono * 4.6;
  } else {
    const yStreak = h.bottom + L.mono * (s.current ? 4.2 : 2.6);
    const lg = log(L, s.days, L.pad, yStreak + L.mono * 3.6, L.W - L.pad * 2);
    body = `${h.svg}\n${streaks(L, s, L.pad, yStreak, false)}\n${lg.svg}`;
    yTop = lg.bottom + L.mono * 4.6;
  }
  const H = Math.ceil(yTop + L.mono * (L.chart + 1.7) + L.pad * 0.9);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.W} ${H}" width="${L.W}" height="${H}">
<style>${FONTS}
.up{animation:up .8s ${EASE} backwards}
.fade{animation:fade .6s ease-out backwards}
.roll{animation:roll 1.8s ${EASE} backwards}
.swipe{transform-box:fill-box;transform-origin:0 50%;animation:swipe .34s cubic-bezier(.3,.7,.2,1) backwards}
.draw{animation:draw linear backwards}
.caret{animation:fade .3s 2.4s backwards,blink 1.1s 2.7s step-end infinite}
.ripple{opacity:0;transform-box:fill-box;transform-origin:center;animation:ripple 2.6s ${EASE} 4.4s infinite}
@keyframes up{from{opacity:0;transform:translateY(14px)}}
@keyframes fade{from{opacity:0}}
@keyframes roll{from{transform:translateY(0)}}
@keyframes swipe{from{transform:scaleX(0)}}
@keyframes draw{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}
@keyframes blink{50%{opacity:0}}
@keyframes ripple{from{opacity:.7;transform:scale(1)}to{opacity:0;transform:scale(3.4)}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
</style>
<rect width="${L.W}" height="${H}" rx="${layout === 'wide' ? 18 : 14}" fill="${C.bg}"/>
${body}
${year(L, s, yTop)}
</svg>`;
}

export function cardAlt({ login, total, privateCount, weeks }) {
  const { days, current, longest, best } = summarize(weeks);
  const shown = LAYOUTS.narrow.rows; // both images show at least this many days, so the alt fits either
  const recent = days.slice(-shown).reduce((a, d) => a + d.count, 0);
  return [
    `${login}. ${plural(total, 'contribution')} in the last year, ${n(privateCount)} of them in private repositories.`,
    `${plural(recent, 'contribution')} in the last ${Math.min(days.length, shown)} days.`,
    longest ? `Longest streak ${plural(longest, 'day')}${current ? `, current ${n(current)}` : ''}.` : '',
    best.count ? `Busiest day ${md(best.date, true)}, with ${n(best.count)}.` : '',
  ].filter(Boolean).join(' ');
}

// The hero, after drixot.com: the wordmark is denoised out of pixel noise while a diffusion timestep
// counts from T=1000 down to T=0. Instrument Serif "DrixoT" in em: ink from 0.019 to 2.289, ascent 0.735.
// Geist Mono advances 0.6 em.
const HERO = {
  wide: { W: 1200, pad: 64, tag: 15, px: 12, sub: 22, note: 18 },
  narrow: { W: 600, pad: 32, tag: 14, px: 6, sub: 22, note: 16.5 },
};
const STEPS = 20;

function rng(seed) {
  let h = seed;
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function renderHero(layout = 'wide') {
  const L = HERO[layout];
  const { W, pad, tag, px } = L;
  const size = Math.floor((W - pad * 2) / 2.27);
  const tagH = Math.round(tag * 2.3);
  const inkTop = pad + tagH + tag * 2.4;
  const base = f1(inkTop + size * 0.735);
  const boxY = f1(base + size * 0.09);
  const boxH = Math.round(L.sub * 1.5 + L.note * 1.9);
  const H = Math.ceil(boxY + boxH + pad * 0.85);
  const at = (k) => f1(0.3 + 2.6 * (k / STEPS) ** 1.3); // the reverse process slows down as detail resolves
  const done = at(STEPS);

  // One grid of pixels over the wordmark. Each noise pixel drops out at a random step, and each signal
  // pixel (clipped to the letters) comes in at a random step, so the name resolves the way a sample does.
  const rnd = rng(1000);
  const [gx, gy] = [pad - px, Math.floor(inkTop - px * 2)];
  const cols = Math.ceil((W - pad * 2 + px * 2) / px);
  const rows = Math.ceil((base - gy + px * 2) / px);
  const tones = [C.ember, C.ink, C.muted, C.lineStrong];
  const noise = Array.from({ length: STEPS }, () => tones.map(() => ''));
  const signal = Array.from({ length: STEPS }, () => '');
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const cell = `M${gx + c * px} ${gy + r * px}h${px}v${px}h-${px}z`;
      signal[Math.floor(rnd() * STEPS)] += cell;
      if (rnd() < 0.58) {
        const u = rnd();
        noise[Math.floor(rnd() * STEPS)][u < 0.22 ? 0 : u < 0.4 ? 1 : u < 0.72 ? 2 : 3] += cell;
      }
    }
  }
  const noiseSvg = noise.map((byTone, k) => `<g class="out" style="animation-delay:${at(k + 1)}s">${byTone.map((d, t) => (d ? `<path fill="${tones[t]}" d="${d}"/>` : '')).join('')}</g>`).join('\n');
  const signalSvg = signal.map((d, k) => `<path class="in" style="animation-delay:${at(k + 1)}s" d="${d}"/>`).join('\n');

  // A few pixels of residual noise keep flickering just above and below the name once it has resolved.
  const flick = Array.from({ length: 12 }, () => {
    const [c, r] = [Math.floor(rnd() * cols), rnd() < 0.5 ? Math.floor(rnd() * 2) : rows - 1 - Math.floor(rnd() * 2)];
    return `<rect class="flick" style="animation-delay:${f1(done + 0.6 + rnd() * 6)}s;animation-duration:${f1(5 + rnd() * 5)}s" x="${gx + c * px}" y="${gy + r * px}" width="${px}" height="${px}" fill="${C.ember}"/>`;
  }).join('');

  // Timestep tag: T counts down in fixed-width digits, then the status flips to DENOISED.
  const ch = tag * 0.6;
  const tx = pad + tag * 0.9;
  const ty = f1(pad + tagH * 0.5 + tag * 0.36);
  const digitsX = f1(tx + ch * 14);
  const ticks = Array.from({ length: STEPS + 1 }, (_, k) => {
    const t = String(Math.round(1000 * (1 - k / STEPS))).padStart(4, '0');
    if (k === STEPS) return `<text class="fade" style="animation-delay:${done}s;animation-duration:.01s" x="${digitsX}" y="${ty}">${t}</text>`;
    return `<text class="tick" style="animation-delay:${k ? at(k) : 0}s;animation-duration:${f1(at(k + 1) - (k ? at(k) : 0))}s" x="${digitsX}" y="${ty}">${t}</text>`;
  }).join('');
  const statusX = f1(tx + ch * 21);
  const word = `font-family="Instrument" font-size="${size}"`;
  const x0 = f1(pad - size * 0.019);
  const id = `h${W}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<style>${fonts('Instrument', 'Geist', 'GMono')}
.out{opacity:0;animation:out .22s ease-in backwards}
.in{animation:fade .22s ease-out backwards}
.fade{animation:fade .5s ease-out backwards}
.up{animation:up .9s ${EASE} backwards}
.tick{opacity:0;animation:hold linear}
.busy{opacity:0;animation:hold ${done}s linear}
.flick{opacity:0;animation:flick 7s step-end infinite}
@keyframes out{from{opacity:1}}
@keyframes fade{from{opacity:0}}
@keyframes up{from{opacity:0;transform:translateY(12px)}}
@keyframes hold{from,to{opacity:1}}
@keyframes flick{0%,100%{opacity:0}2%{opacity:.9}6%{opacity:0}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
</style>
<defs><clipPath id="${id}m"><text x="${x0}" y="${base}" ${word}>DrixoT</text></clipPath></defs>
<rect width="${W}" height="${H}" rx="${layout === 'wide' ? 12 : 10}" fill="${C.bg}"/>
<g font-family="GMono" font-size="${tag}" fill="${C.ember}">
<rect x="${pad + 0.5}" y="${pad + 0.5}" width="${f1(ch * 30 + tag * 1.8)}" height="${tagH}" fill="none" stroke="${C.line}"/>
<text x="${tx}" y="${ty}" xml:space="preserve">// TIMESTEP T=</text>${ticks}<text x="${f1(tx + ch * 19)}" y="${ty}">/</text>
<text class="busy" x="${statusX}" y="${ty}">DENOISING</text><text class="fade" style="animation-delay:${done}s;animation-duration:.01s" x="${statusX}" y="${ty}">DENOISED</text>
</g>
<g clip-path="url(#${id}m)" fill="${C.ink}">
${signalSvg}
<rect class="fade" style="animation-delay:${f1(done - 0.1)}s;animation-duration:.4s" x="0" y="0" width="${W}" height="${H}"/>
</g>
${noiseSvg}
${flick}
<g class="up" style="animation-delay:${f1(done - 0.3)}s">
<rect x="${pad}" y="${boxY}" width="${f1(Math.min(W - pad * 2, L.note * 0.5 * 56 + L.sub * 1.4))}" height="${boxH}" fill="${C.surface}" stroke="${C.line}"/>
<rect x="${pad}" y="${boxY}" width="3" height="${boxH}" fill="${C.ember}"/>
<text x="${f1(pad + L.sub * 1.1)}" y="${f1(boxY + L.sub * 1.45)}" font-family="Geist" font-size="${L.sub}" fill="${C.ink}">Building Meaningful Apps</text>
<text x="${f1(pad + L.sub * 1.1)}" y="${f1(boxY + L.sub * 1.45 + L.note * 1.55)}" font-family="Geist" font-size="${L.note}" fill="${C.muted}">AI developer focused on intelligent, real-world systems.</text>
</g>
</svg>`;
}
