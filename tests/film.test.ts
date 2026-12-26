import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FADE, FILM, PATIENCE, introPlays } from '../src/ui/shell/film';

describe('opening film', () => {
  it('plays by itself once, and never for whoever wants less motion', () => {
    expect(introPlays('', false, false)).toBe(true);
    expect(introPlays('?utm_source=mail', false, false)).toBe(true);
    expect(introPlays('', true, false)).toBe(false);
    expect(introPlays('', false, true)).toBe(false);
  });
  it('is asked for or refused by the address, and an address that leads elsewhere comes first', () => {
    for (const seen of [true, false]) for (const calm of [true, false]) {
      expect(introPlays('?intro=1', seen, calm)).toBe(true);
      expect(introPlays('?intro=0', seen, calm)).toBe(false);
      for (const q of ['mode=spectate', 'mode=spectate&faction=analytical&opponent=numeric&map=standard', 'faction=agents', 'tutorial=2', 'campaign', 'intro=1&mode=spectate']) expect(introPlays(`?${q}`, seen, calm), q).toBe(false);
    }
  });
  it('gives way within the promised times', () => {
    expect(PATIENCE).toBe(4000);
    expect(FADE).toBeLessThan(250);
    expect(readFileSync('src/ui/shell/shell.css', 'utf8')).toContain(`transition: opacity ${FADE / 1000}s linear`);
  });
  it('is there in two formats and nothing else, each below 10 MB and with its index in front', () => {
    const names = FILM.map((f) => f.src.split('/').at(-1)!);
    expect(names).toEqual(['aquifer-wars-intro-web.mp4', 'aquifer-wars-intro-web.webm']);
    expect(readdirSync('public').sort()).toEqual(['og-cover.jpg', 'video']);
    expect(readdirSync('public/video').sort()).toEqual(names);
    for (const n of names) { expect(existsSync(`public/video/${n}`)).toBe(true); expect(statSync(`public/video/${n}`).size).toBeLessThanOrEqual(10e6); }
    const mp4 = readFileSync(`public/video/${names[0]}`).toString('latin1');
    expect(mp4.indexOf('moov')).toBeGreaterThan(0);
    expect(mp4.indexOf('moov')).toBeLessThan(mp4.indexOf('mdat'));
    // The type in the page must name the very profile, or a browser may pass the file over.
    const at = mp4.indexOf('avcC');
    const codec = `avc1.${[5, 6, 7].map((i) => mp4.charCodeAt(at + i).toString(16).padStart(2, '0')).join('')}`;
    expect(FILM[0].type).toContain(codec);
  });
});

describe('words around the film', () => {
  it('every character is in the lettering that comes along', () => {
    const text = [...`${readFileSync('src/ui/shell/Intro.tsx', 'utf8')}${readFileSync('src/ui/shell/TitleScreen.tsx', 'utf8').split('\n').find((l) => l.includes('title-film'))!}`.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').matchAll(/[\u2026\u3000-\uffef]/g)].map((m) => m[0]);
    expect(new Set(text).size).toBeGreaterThan(15);
    // WOFF 1: tables are deflated one by one; the character map is format 4 or 12.
    const b = readFileSync('assets/shell/film-font.woff'), have = new Set<number>();
    for (let i = 0; i < b.readUInt16BE(12); i++) {
      const e = 44 + i * 20;
      if (b.toString('latin1', e, e + 4) !== 'cmap') continue;
      const raw = b.subarray(b.readUInt32BE(e + 4), b.readUInt32BE(e + 4) + b.readUInt32BE(e + 8)), t = raw.length < b.readUInt32BE(e + 12) ? inflateSync(raw) : raw;
      for (let k = 0; k < t.readUInt16BE(2); k++) {
        const at = t.readUInt32BE(4 + k * 8 + 4);
        if (t.readUInt16BE(at) !== 4) continue;
        const n = t.readUInt16BE(at + 6) / 2;
        for (let s = 0; s < n; s++) for (let c = t.readUInt16BE(at + 16 + n * 2 + s * 2); c <= t.readUInt16BE(at + 14 + s * 2); c++) have.add(c);
      }
    }
    expect([...new Set(text)].filter((c) => !have.has(c.charCodeAt(0))).join('')).toBe('');
    expect(b.length).toBeLessThan(24 * 1024);
  });
});
