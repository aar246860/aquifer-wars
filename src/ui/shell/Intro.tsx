import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { FADE, FILM, PATIENCE, markIntroSeen } from './film';
import { t } from '../../i18n';

/**
 * The opening film over the cover. It is put on the page only when it is going to play, and leaves nothing behind.
 * `loud`: the user has asked for it, so that it may be heard from the start. Browsers allow a film that starts by itself no sound.
 */
export function Intro({ loud, onEnd }: { loud: boolean; onEnd: () => void }): ReactElement {
  const box = useRef<HTMLDialogElement>(null), film = useRef<HTMLVideoElement>(null), line = useRef<HTMLElement>(null), leave = useRef<() => void>(() => undefined);
  const [muted, setMuted] = useState(!loud), [ready, setReady] = useState(false), [leaving, setLeaving] = useState(false);

  // In the same turn as the click that asked for it: Safari allows sound no later than that.
  useLayoutEffect(() => {
    const v = film.current!, d = box.current!;
    let moved = performance.now(), over = false, timer = 0;
    leave.current = () => {
      if (over) return;
      over = true;
      clearInterval(watch);
      markIntroSeen();
      // Nothing more is loaded, and what has been is let go.
      v.pause();
      v.replaceChildren();
      v.removeAttribute('src');
      v.load();
      setLeaving(true);
      timer = window.setTimeout(() => { d.close(); onEnd(); }, FADE);
    };
    // One rule for a file that is missing, a line that is too slow and one that breaks: a film that does not move goes.
    const alive = (): void => { moved = performance.now(); };
    const watch = window.setInterval(() => {
      if (document.hidden || (v.paused && v.readyState >= 2)) alive();
      else if (performance.now() - moved > PATIENCE) leave.current();
    }, 100);
    const onTime = (): void => { alive(); line.current!.style.transform = `scaleX(${v.duration > 0 ? v.currentTime / v.duration : 0})`; };
    const onPicture = (): void => { alive(); setReady(true); };
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('loadeddata', onPicture);
    d.showModal();
    v.muted = !loud;
    v.play().catch(async () => {
      // Sound refused after all: then without. If even that is not allowed, there is no film.
      if (over || v.error || v.networkState === v.NETWORK_NO_SOURCE) return;
      v.muted = true;
      setMuted(true);
      await v.play();
    }).catch(() => leave.current());
    return () => { over = true; clearInterval(watch); clearTimeout(timer); v.removeEventListener('timeupdate', onTime); v.removeEventListener('loadeddata', onPicture); };
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    // Before anything else hears of it, the button in focus included.
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' && e.code !== 'Space') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      leave.current();
    }, { capture: true, signal: ac.signal });
    return () => ac.abort();
  }, []);

  const sound = (): void => { const v = film.current!; v.muted = !v.muted; setMuted(v.muted); };
  return (
    <dialog ref={box} className={leaving ? 'intro leaving' : 'intro'} data-testid="intro" aria-label={t('開場動畫')} onCancel={(e) => { e.preventDefault(); leave.current(); }}>
      <video ref={film} data-testid="intro-film" playsInline preload="metadata" disablePictureInPicture onEnded={() => leave.current()} onError={() => leave.current()}>
        {/* The last one is reached when no other could be played. */}
        {FILM.map(({ src, type }, i) => <source key={src} src={src} type={type} onError={i === FILM.length - 1 ? () => leave.current() : undefined} />)}
      </video>
      {!ready && <p className="intro-wait" role="status">{t('正在載入開場動畫…')}</p>}
      <div className="intro-keys">
        <button type="button" className="plate small" data-testid="intro-sound" onClick={sound}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path className="body" d="M3 9h4l6-5v16l-6-5H3z" />{muted ? <path d="M16 9l6 6M22 9l-6 6" /> : <path d="M16 9q2.5 3 0 6M19 6q5 6 0 12" />}</svg>
          <b>{muted ? t('開啟音效') : t('靜音')}</b><span role="status">{muted ? t('目前靜音') : t('音效已開啟')}</span>
        </button>
        <button type="button" className="plate small lit" data-testid="intro-skip" onClick={() => leave.current()}><b>{t('略過（Esc）')}</b></button>
      </div>
      <div className="intro-line" aria-hidden="true"><i ref={line} /></div>
    </dialog>
  );
}
