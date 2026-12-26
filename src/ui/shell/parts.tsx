import { useEffect, useRef, type ReactElement } from 'react';
import type { Game, HudState } from '../game';
import { FEEDBACK, HOME } from './links';

const CONTROLS: [string, string][] = [
  ['左鍵拖曳', '框選；雙擊選取同類單位'],
  ['右鍵', '移動、採集、攻擊、修復'],
  ['A + 左鍵', '攻擊移動，沿途交戰'],
  ['S / H / P', '停止、原地警戒、巡邏'],
  ['B', '工兵開啟建造選單；潛伏者潛地、鑽出'],
  ['Shift', '串接多個命令'],
  ['Ctrl + 1~9', '設定編隊，數字鍵呼叫，連按兩下回到編隊'],
  ['滾輪、中鍵拖曳', '以游標為中心縮放；平移畫面'],
  ['WASD、方向鍵', '移動視角；與指令熱鍵衝突時優先，可於暫停選單調整'],
  ['空白鍵', '回到警報處，沒有警報則回主堡'],
  ['U', '王牌；解析派另有 F 邊界力場牆'],
  ['R / E / D / V', '數值解派：修復、隱式模式、架設、停火'],
];

/** The same for whoever only watches. */
const WATCHING: [string, string][] = [
  ['拖曳、單指', '平移畫面；方向鍵與 WASD 也可以'],
  ['滾輪、雙指', '縮放，也可以按畫面右側的按鈕'],
  ['點選', '查看任一單位、建築或井群，不會下達命令'],
  ['空白鍵', '跳至最新交戰或警報點'],
  ['F10', '暫停或繼續；暫停時仍可平移、縮放、點選'],
  ['Esc', '取消選取'],
];

/** Music and the list of keys: in the corner of the cover and of the choice of sides. */
export function Tools({ game, hud }: { game: Game; hud: HudState }): ReactElement {
  const sheet = useRef<HTMLDialogElement>(null);
  return (
    <div className="shell-tools">
      {hud.music !== null && <button type="button" className="plate small" data-testid="menu-music" aria-pressed={!hud.music} onClick={() => game.toggleMusic()}>{hud.music ? '關閉音樂' : '開啟音樂'}</button>}
      <button type="button" className="plate small" data-testid="controls" onClick={() => sheet.current!.showModal()}>操作說明</button>
      <dialog ref={sheet} className="sheet keys" data-testid="keys" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <h2>操作說明</h2>
        <dl className="controls">{(hud.setup.spectate && hud.page === 'versus' ? WATCHING : CONTROLS).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <button type="button" className="primary" onClick={() => sheet.current!.close()}>關閉</button>
      </dialog>
    </div>
  );
}

/** What this is, who made it and where to write to: on the cover only. */
export function About(): ReactElement {
  const sheet = useRef<HTMLDialogElement>(null);
  return (
    <div className="shell-about">
      <button type="button" className="plate small" data-testid="about" onClick={() => sheet.current!.showModal()}>關於</button>
      <dialog ref={sheet} className="sheet keys about" data-testid="about-sheet" aria-labelledby="about-title" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <h2 id="about-title">關於《AQUIFER WARS》</h2>
        <p>這是一款免費、免安裝的地下水科普與教學互動模擬（公開測試版）。</p>
        <p>雙方共用同一座含水層，抽水會使水位下降，超抽則引發地層下陷；理論解析解派的王牌取材自延遲達西定律（Lagging Darcy's Law）。為配合遊戲節奏，物理與數值設定已適度簡化，僅供概念體驗與課堂輔助。</p>
        <p className="credits">圖示取自 game-icons.net，作者為 Lorc、Delapouite、Skoll、Sbed、Carl Olsen 與 Guard13007，採創用 CC 姓名標示 3.0 授權（CC BY 3.0），已去底改色。字型由源樣明體、思源黑體與 Oxanium 取部分字元製成，採 SIL 開放字型授權 1.1。</p>
        <p className="about-links">
          <a href={HOME} target="_blank" rel="noopener noreferrer" data-testid="about-home">作者的學術網頁（新分頁）</a>
          <a href={FEEDBACK} target="_blank" rel="noopener noreferrer" data-testid="about-feedback">回報問題與建議（GitHub，新分頁）</a>
        </p>
        <button type="button" className="primary" onClick={() => sheet.current!.close()}>關閉</button>
      </dialog>
    </div>
  );
}

export const still = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A canvas in the pixels of the display that is painted with every picture, or once for whoever wants less motion. */
export function Painted({ className, paint }: { className: string; paint: (g: CanvasRenderingContext2D, w: number, h: number, seconds: number) => void }): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, born = performance.now(), calm = still();
    let raf = 0;
    const draw = (now: number): void => {
      if (!calm) raf = requestAnimationFrame(draw);
      const k = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight, W = Math.round(w * k), H = Math.round(h * k);
      // A low window hides some of them, and there is nothing to paint on.
      if (!W || !H) return;
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      g.setTransform(k, 0, 0, k, 0, 0);
      g.clearRect(0, 0, w, h);
      paint(g, w, h, calm ? 4 : Math.max(0, now - born) / 1000);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [paint]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
