import { useState, type ReactElement } from 'react';
import { t } from '../i18n';
import type { Game, HudState } from './game';
import type { WaterView } from './hydroLog';

const whole = (v: number): string => Math.round(v).toLocaleString('en-US');
export const errorText = (v: number): string => (v < 0.0001 ? '< 0.0001 %' : `${v.toFixed(4)} %`);

/** What the solver measures, for the whole map, and the switch for its picture on the ground. */
export function WaterPanel({ game, water, on }: { game: Game; water: WaterView; on: boolean }): ReactElement {
  const rows: [string, string, string, string][] = [
    ['drawdown', t('最大井內洩降'), water.drawdown.toFixed(2), 'm'],
    ['rate', t('總抽水量'), whole(water.rate), 'm³/d'],
    ['compaction', t('最大累積下陷'), water.compaction.toFixed(1), 'cm'],
    ['error', t('質量平衡誤差'), errorText(water.error), ''],
  ];
  // It can be folded away from the wells behind it; on a phone held sideways it starts like that.
  const [open] = useState(() => innerHeight > 480);
  return (
    <details className="water-panel panel" data-testid="water-panel" open={open}>
      <summary>{t('含水層遙測（全場）')}</summary>
      <dl>{rows.map(([id, name, value, unit]) => <div key={id}><dt>{name}</dt><dd data-testid={`water-${id}`}>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
      {water.lag > 0 && <p>{t('延遲達西：通量鬆弛時間 {0} 小時', Number(water.lag.toFixed(2)))}</p>}
      <button type="button" className="tool" data-testid="head-lines" aria-pressed={on} onClick={() => game.toggleHeadLines()}>{t('等水位線：')}{on ? t('開') : t('關')}<kbd>N</kbd></button>
    </details>
  );
}

/** The figures of the end of a match. */
export function waterRows(water: WaterView): [string, string, string, string][] {
  return [
    [t('最大井內洩降'), 'Maximum Well Drawdown', water.deepest.toFixed(1), 'm'],
    [t('總抽水量（雙方合計）'), 'Total Pumped Volume', whole(water.pumped), 'm³'],
    [t('河川與外圍補注'), 'River and Rim Inflow', whole(water.river + water.rim), 'm³'],
    [t('最大累積下陷'), 'Maximum Subsidence', water.compaction.toFixed(1), 'cm'],
    [t('質量平衡誤差'), 'Mass Balance Error', errorText(water.error), ''],
  ];
}

/** The record of the match to take along. */
export function ExportButtons({ game, hud }: { game: Game; hud: HudState }): ReactElement | null {
  if (!hud.water) return null;
  return (
    <div className="exports" role="group" aria-label={t('匯出物理時間序列')}>
      <b>{t('匯出物理時間序列')}</b>
      <button type="button" className="secondary" data-testid="export-csv" onClick={() => game.exportWater('csv')}>CSV</button>
      <button type="button" className="secondary" data-testid="export-json" onClick={() => game.exportWater('json')}>JSON</button>
    </div>
  );
}
