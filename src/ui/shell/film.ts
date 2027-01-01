/**
 * The opening film: public/video/, two files of the same 36 seconds. Only this file may name them. They are copied beside the
 * page as they are, and nothing refers to them before somebody is going to watch: whoever does not, loads nothing.
 * The beta is a single page and goes without.
 */
const BASE = import.meta.env.BASE_URL;
export const FILM: readonly { src: string; type: string }[] = import.meta.env.MODE === 'beta' ? [] : [
  { src: `${BASE}video/aquifer-wars-intro-web.mp4`, type: 'video/mp4; codecs="avc1.64001f, mp4a.40.2"' },
  { src: `${BASE}video/aquifer-wars-intro-web.webm`, type: 'video/webm; codecs="vp9, opus"' },
];

const SEEN = 'aquifer_wars_intro_seen_v1';
/** Some browsers refuse storage: then the film plays again on the next visit, and can be skipped again. */
export const introSeen = (): boolean => { try { return localStorage.getItem(SEEN) !== null; } catch { return false; } };
export const markIntroSeen = (): void => { try { localStorage.setItem(SEEN, '1'); } catch { /* refused */ } };

/** An address with one of these leads somewhere, and the film would stand in the way. */
const LEADS = ['mode', 'faction', 'opponent', 'map', 'difficulty', 'seed', 'tutorial', 'campaign', 'arc', 'scenario', 'battle', 'debug'];

/** Whether the film plays by itself. `intro=1` asks for it, whatever has been seen; an address that leads elsewhere comes first. */
export function introPlays(search: string, seen: boolean, calm: boolean): boolean {
  const q = new URLSearchParams(search), asked = q.get('intro');
  if (FILM.length === 0 || asked === '0' || LEADS.some((k) => q.has(k))) return false;
  return asked === '1' || (!seen && !calm);
}

/** Without a picture for so long, in milliseconds, the film gives way to the cover. */
export const PATIENCE = 4000;
/** The film fades out over so many milliseconds (shell.css has the same number). */
export const FADE = 180;
