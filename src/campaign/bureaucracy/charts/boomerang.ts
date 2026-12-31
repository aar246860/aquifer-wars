import { assign, setup } from 'xstate';
import { job, named, tell } from '../chart';

type Event = { type: 'SWEEP' | 'REST' | 'LOCK' | 'DIRECT' | 'WALLED' | 'BENT' | 'EXPOSE' | 'EXPOSED' | 'ROCK' | 'TOWER_ON' | 'CERTIFIED' | 'REJECTED' | 'HALL_LOST' };
interface Context { /** Sweeps so far: they choose the target and the remark. */ sweeps: number; remarks: number }
const open = '#boomerang.running.audit.sweeping';

/** Chapter 3: a certificate that grows, and a light that walks from one plant to the next until it falls on somebody else. */
export const boomerangChart = setup({ types: {} as { context: Context; events: Event }, actions: { ...named, aim: job, sweep: job, rest: job, halt: job } }).createMachine({
  id: 'boomerang', initial: 'running', context: { sweeps: 0, remarks: 0 },
  states: {
    running: {
      type: 'parallel',
      on: { HALL_LOST: { target: 'lost', actions: tell('m3_lost_hall') }, CERTIFIED: { target: 'won', actions: tell('m3_won') }, REJECTED: { target: 'lost', actions: tell('m3_lost_file') } },
      states: {
        audit: {
          initial: 'locking',
          states: {
            locking: { meta: { limit: 'lock', then: 'SWEEP' }, on: { SWEEP: { target: 'sweeping', actions: 'sweep' } } },
            sweeping: {
              meta: { limit: 'sweep', then: 'REST' },
              initial: 'direct',
              // Where the light ends is found out anew at every tick.
              on: {
                REST: { target: 'resting', actions: [assign({ sweeps: ({ context }) => context.sweeps + 1 }), 'rest'] },
                DIRECT: `${open}.direct`, WALLED: `${open}.walled`, BENT: `${open}.bent`, EXPOSE: `${open}.exposing`,
                EXPOSED: { target: 'halted', actions: ['halt', tell('m3_halted')] },
              },
              states: { direct: {}, walled: {}, bent: {}, exposing: {} },
            },
            resting: { meta: { limit: 'rest', then: 'LOCK' }, on: { LOCK: { target: 'locking', actions: 'aim' } } },
            // Nothing leads out of here: the file is closed.
            halted: {},
          },
        },
        // Each of these is said once.
        file: { initial: 'clean', states: { clean: { on: { DIRECT: { target: 'marked', actions: tell('m3_first_hit') } } }, marked: {} } },
        towers: { initial: 'dark', states: { dark: { on: { TOWER_ON: { target: 'lit', actions: tell('m3_tower') } } }, lit: { on: { BENT: { target: 'turned', actions: tell('m3_bent') }, EXPOSE: { target: 'turned', actions: tell('m3_bent') } } }, turned: {} } },
        wall: { initial: 'unused', states: { unused: { on: { WALLED: { target: 'used', actions: tell('m3_walled') } } }, used: {} } },
        rock: { initial: 'unseen', states: { unseen: { on: { ROCK: { target: 'seen', actions: tell('m3_rock') } } }, seen: {} } },
        leak: { initial: 'hidden', states: { hidden: { on: { EXPOSE: { target: 'seen', actions: tell('m3_exposing') } } }, seen: {} } },
      },
    },
    won: { type: 'final' },
    lost: { type: 'final' },
  },
});
