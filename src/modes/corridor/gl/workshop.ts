import { glyphSheet } from './glyphs';
import { Stage } from './stage';
import { corridorLand } from './terrain';

let made: Promise<Stage> | null = null;

/**
 * The one stage of this mode. It is built while the player still chooses, because painting the ground and translating the
 * programs takes the graphics card seconds the first time; every match after that takes over the same stage.
 */
export function stageOf(tell: (share: number) => void = () => undefined): Promise<Stage> {
  made ??= (async () => {
    const stage = new Stage(document.createElement('canvas'), corridorLand(), await glyphSheet());
    stage.canvas.dataset.testid = 'corridor-canvas';
    stage.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); made = null; });
    await stage.ground(tell); return stage;
  })();
  made.catch(() => { made = null; });
  return made;
}
