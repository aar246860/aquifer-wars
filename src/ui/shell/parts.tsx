import { useEffect, useRef, type ReactElement } from 'react';
import type { Game, HudState } from '../game';
import { FEEDBACK, HOME } from './links';
import { OTHER, english, switchLanguage, t } from '../../i18n';

const CONTROLS: [string, string][] = [
  [t('左鍵拖曳'), t('框選；雙擊選取同類單位')],
  [t('右鍵'), t('移動、採集、攻擊、修復')],
  [t('A + 左鍵'), t('攻擊移動，沿途交戰')],
  ['S / H / P', t('停止、原地警戒、巡邏')],
  ['B', t('工兵開啟建造選單；潛伏者潛地、鑽出')],
  ['Shift', t('串接多個命令')],
  ['Ctrl + 1~9', t('設定編隊，數字鍵呼叫，連按兩下回到編隊')],
  [t('滾輪、中鍵拖曳'), t('以游標為中心縮放；平移畫面')],
  [t('WASD、方向鍵'), t('移動視角；與指令熱鍵衝突時優先，可於暫停選單調整')],
  [t('空白鍵'), t('回到警報處，沒有警報則回主堡')],
  ['U', t('王牌；解析派另有 F 邊界力場牆')],
  ['R / E / D / V', t('數值解派：修復、隱式模式、架設、停火')],
];

/** The same for fingers. */
const FINGERS: [string, string][] = [
  [t('點一下'), t('選取我方；選好後，點地面移動、點敵人攻擊、點資源採集')],
  [t('點兩下'), t('選取畫面內的同類單位')],
  [t('按住單位'), t('只選取這一個')],
  [t('單指拖曳'), t('平移畫面')],
  [t('雙指'), t('縮放畫面')],
  [t('框選'), t('點一下框選一次，按住鈕則持續框選')],
  [t('按住指令'), t('查看說明與費用，也可以先點「?」')],
  [t('建造與技能'), t('拖曳到目標位置，再按「建造」或「施放」')],
  [t('編隊 1–3'), t('點一下叫回，按住存入目前選取的單位')],
  [t('全軍'), t('點一下全選，再點一次移到主力所在')],
  [t('小地圖'), t('點一下展開；按住回到警報處或主堡')],
  [t('速度鈕'), t('慢速或戰術暫停；暫停時仍可下令')],
];

/** The same for whoever only watches. */
const WATCHING: [string, string][] = [
  [t('拖曳、單指'), t('平移畫面；方向鍵與 WASD 也可以')],
  [t('滾輪、雙指'), t('縮放，也可以按畫面右側的按鈕')],
  [t('點選'), t('查看任一單位、建築或井群，不會下達命令')],
  [t('空白鍵'), t('跳至最新交戰或警報點')],
  ['F10', t('暫停或繼續；暫停時仍可平移、縮放、點選')],
  ['Esc', t('取消選取')],
];

/** Music and the list of keys: in the corner of the cover and of the choice of sides. The cover also offers the other language, in its own words. */
export function Tools({ game, hud, language = false }: { game: Game; hud: HudState; language?: boolean }): ReactElement {
  const sheet = useRef<HTMLDialogElement>(null);
  return (
    <div className="shell-tools">
      {language && <button type="button" className="plate small" data-testid="language" lang={english ? 'zh-Hant' : 'en'} onClick={() => switchLanguage(english ? 'zh' : 'en')}>{OTHER}</button>}
      {hud.music !== null && <button type="button" className="plate small" data-testid="menu-music" aria-pressed={!hud.music} onClick={() => game.toggleMusic()}>{hud.music ? t('關閉音樂') : t('開啟音樂')}</button>}
      <button type="button" className="plate small" data-testid="controls" onClick={() => { sheet.current!.showModal(); sheet.current!.scrollTop = 0; }}>{t('操作說明')}</button>
      <dialog ref={sheet} className="sheet keys" data-testid="keys" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <h2>{t('操作說明')}</h2>
        <dl className="controls">{(hud.setup.spectate && hud.page === 'versus' ? WATCHING : hud.layout !== 'desk' ? FINGERS : CONTROLS).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <button type="button" className="primary" onClick={() => sheet.current!.close()}>{t('關閉')}</button>
      </dialog>
    </div>
  );
}

/** What this is, who made it and where to write to: on the cover only. */
export function About(): ReactElement {
  const sheet = useRef<HTMLDialogElement>(null);
  return (
    <div className="shell-about">
      <button type="button" className="plate small" data-testid="about" onClick={() => { sheet.current!.showModal(); sheet.current!.scrollTop = 0; }}>{t('關於')}</button>
      <dialog ref={sheet} className="sheet keys about" data-testid="about-sheet" aria-labelledby="about-title" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <h2 id="about-title">{t('關於《AQUIFER WARS》')}</h2>
        <p>{t('這是一款免費、免安裝的地下水科普與教學互動模擬（公開測試版）。')}</p>
        <p>{t('雙方共用同一座含水層，抽水會使水位下降，超抽則引發地層下陷；理論解析解派的王牌取材自延遲達西定律（Lagging Darcy\'s Law）。本作品用於呈現地下水物理概念與不同建模方法的取捨；實際工程評估仍應依據現地水文地質調查進行。')}</p>
        <p className="credits">{t('圖示取自 game-icons.net，作者為 Lorc、Delapouite、Skoll、Sbed、Carl Olsen 與 Guard13007，採創用 CC 姓名標示 3.0 授權（CC BY 3.0），已去底改色。字型由源樣明體、思源黑體與 Oxanium 取部分字元製成，採 SIL 開放字型授權 1.1。')}</p>
        <p className="about-links">
          <a href={HOME} target="_blank" rel="noopener noreferrer" data-testid="about-home">{t('作者的學術網頁（新分頁）')}</a>
          <a href={FEEDBACK} target="_blank" rel="noopener noreferrer" data-testid="about-feedback">{t('回報問題與建議（GitHub，新分頁）')}</a>
        </p>
        <button type="button" className="primary" onClick={() => sheet.current!.close()}>{t('關閉')}</button>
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
