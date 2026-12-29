import { HERO_IDS } from '../sim/roster';
import { Match } from '../match';
import { Sound } from '../sound';

/** First closed loop: straight into a match, `?corridor&picks=eos,zhou,...`. */
export async function openCorridor(root: HTMLElement): Promise<void> {
  const q = new URLSearchParams(location.search), field = document.createElement('div'), canvas = document.createElement('canvas');
  field.style.cssText = 'position:fixed;inset:0;touch-action:none'; canvas.style.cssText = 'width:100%;height:100%;display:block'; field.append(canvas); root.replaceChildren(field);
  const names = (q.get('picks') ?? 'eos,zhou,mesh,null,pinn,mist').split(','), picks = names.map((n) => Math.max(0, HERO_IDS.indexOf(n as never)));
  const m = await Match.open(canvas, field, { picks, me: Number(q.get('me') ?? 0), seed: Number(q.get('seed') ?? 7), wits: [0.8, 0.8] }, new Sound(), () => undefined);
  addEventListener('resize', () => m.fit());
  if (q.has('debug')) Object.assign(window, { __CORRIDOR__: m });
  m.start();
}
