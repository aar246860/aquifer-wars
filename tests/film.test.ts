import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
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
