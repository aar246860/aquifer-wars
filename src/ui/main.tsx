import { createRoot } from 'react-dom/client';
import { App } from './App';
import { shelf } from '../comms/bust/shelf';
import { fixMetal } from '../render/quality';
import { Game } from './game';
import { SCENARIOS, type ScenarioId } from './scenarios';
import { parseSetup } from './setup';
import { introPlays, introSeen } from './shell/film';
import { still } from './shell/parts';
import { CHAPTER_COUNT } from './tutorial';
import './fonts.css';
import './styles.css';
import './cursors.css';

const params = new URLSearchParams(location.search);
const { setup, seed, direct, notes } = parseSetup(location.search);
const root = document.getElementById('root')!;
fixMetal(params.get('metal'));
/** Preview of the sculpted portraits; with `battle=<scenario>` they stand on top of that battle. Not in the beta. */
const preview = import.meta.env.MODE !== 'beta' && params.has('debug') && params.get('scenario') === 'portraits-preview', battle = params.get('battle');
if (preview) void import('./PortraitPreview').then((m) => m.showPreview(battle ? document.body.appendChild(document.createElement('div')) : root, !!battle));

/** The match in the corridor is a mode of its own: it brings its own engine, and nothing of the big game is made for it. Not in the beta. */
const corridor = import.meta.env.MODE !== 'beta' && params.has('corridor');
if (corridor) void import('../modes/corridor/ui/open').then((m) => m.openCorridor(root));

// Terrain takes about half a second; let the loading line paint first.
if (!corridor && (!preview || battle)) requestAnimationFrame(() => setTimeout(() => {
  const game = new Game(seed, setup);
  const scenario = (preview ? battle : params.get('scenario')) ?? '', chapter = params.get('tutorial'), stage = params.get('stage2');
  if (params.get('portraits') === 'drawn') shelf.off = true;
  if (stage === 'off' || stage === 'force') game.stageMode = stage;
  if (chapter !== null) game.startLesson(/^[1-9]$/.test(chapter) && Number(chapter) <= CHAPTER_COUNT ? Number(chapter) - 1 : 0);
  else if (params.has('campaign')) { const id = params.get('campaign'); if (id) game.openMission(id); else game.openCampaign(); }
  else if (params.has('arc')) void game.openArc(params.get('arc') || undefined);
  else if (Object.hasOwn(SCENARIOS, scenario)) game.loadScenario(scenario as ScenarioId, setup.faction);
  else if (direct) game.startDirect(notes);
  else game.noteInMenu(notes);
  // Read access and fast-forward for the browser tests.
  if (params.has('debug')) Object.assign(window, { __AW__: game, __SHELF__: shelf });
  createRoot(root).render(<App game={game} film={introPlays(location.search, introSeen(), still())} />);
}, 0));
