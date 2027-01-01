import { and, assign, not, setup, stateIn } from 'xstate';
import { job, named, tell } from '../chart';

type Event = { type: 'FAREWELL' | 'COURTESY' | 'REDLINE' | 'HOLD_OUT' | 'TRIPPED' | 'DIP' | 'RECOVER' | 'FAIL' | 'PUBLISH' | 'CAR_AWAY' | 'CAR_BACK' | 'THIRD' | 'TWO_THIRDS' | 'PUBLIC' | 'GIVE_UP' | 'RELAYS_DOWN' | 'HUB_DOWN' | 'RECONNECT' | 'EMPTY' | 'HALL_LOST' };
interface Context { /** The chain is good enough to be shown. */ holds: boolean; trips: number; /** The chain is on its way: the clock waits for it. */ sending: boolean }

/** Regions that change together ask each other first: the alarm follows the smile, and only what has been sent can be public. */
const smiling = stateIn({ running: { story: 'courtesy' } }), sending = stateIn({ running: { chain: 'sending' } }), alarmed = stateIn({ running: { story: 'redline' } }), shared = stateIn({ running: { story: 'recast' } }), under = stateIn({ running: { bearing: 'under' } });

/** Chapter 4: the friend leaves, the council smiles for ten seconds, and then everything lands on one station. Two ways out, and an all-clear only for a network that stands above the red line. */
export const backboneChart = setup({
  types: {} as { context: Context; events: Event; input: { holds: boolean } },
  actions: { ...named, leave: job, smile: job, load: job, publish: job, recast: job },
  guards: { holds: ({ context }) => context.holds, silent: ({ context }) => !context.sending },
}).createMachine({
  id: 'backbone', initial: 'running', context: ({ input }) => ({ holds: input.holds, trips: 0, sending: false }),
  states: {
    running: {
      type: 'parallel',
      on: { HALL_LOST: { target: 'lost', actions: tell('m4_lost_hall') }, EMPTY: { guard: alarmed, target: 'lost', actions: tell('m4_lost_zero') } },
      states: {
        story: {
          initial: 'together',
          states: {
            together: { meta: { limit: 'together', then: 'FAREWELL' }, on: { FAREWELL: { target: 'farewell', actions: 'leave' } } },
            farewell: { meta: { limit: 'farewell', then: 'COURTESY' }, on: { COURTESY: { target: 'courtesy', actions: ['smile', tell('m4_courtesy')] } } },
            courtesy: { meta: { limit: 'courtesy', then: 'REDLINE' }, on: { REDLINE: { target: 'redline', actions: ['load', tell('m4_redline')] } } },
            redline: { meta: { limit: 'redline', then: 'HOLD_OUT' }, on: { HOLD_OUT: { guard: and(['silent', not(under)]), target: '#backbone.won_a', actions: tell('m4_won_a') }, PUBLIC: { guard: sending, target: 'recast' } } },
            recast: { meta: { limit: 'recast', then: 'RECONNECT' }, on: { RECONNECT: { target: '#backbone.lost', actions: tell('m4_lost_hub') }, HUB_DOWN: { target: '#backbone.won_b', actions: tell('m4_won_b') } } },
          },
        },
        bearing: {
          initial: 'calm',
          states: {
            calm: { on: { REDLINE: { guard: smiling, target: 'sound' } } },
            sound: { on: { DIP: { target: 'under', actions: tell('m4_under') }, PUBLIC: { guard: sending, target: 'shared' }, TRIPPED: { actions: [assign({ trips: ({ context }) => context.trips + 1 }), tell('m4_tripped')] } } },
            under: { meta: { limit: 'grace', then: 'FAIL' }, on: { RECOVER: 'sound', PUBLIC: { guard: sending, target: 'shared' }, FAIL: { target: '#backbone.lost', actions: tell('m4_lost_line') }, TRIPPED: { actions: [assign({ trips: ({ context }) => context.trips + 1 }), tell('m4_tripped')] } } },
            // Everybody carries a share now: there is no line left that one station could fail at.
            shared: {},
          },
        },
        // What feeds the hub. As long as that stands nobody can touch it.
        power: { initial: 'fed', states: { fed: { on: { RELAYS_DOWN: { guard: shared, target: 'cut', actions: tell('m4_unplugged') } } }, cut: {} } },
        chain: {
          initial: 'sealed',
          states: {
            sealed: { on: { REDLINE: { guard: and(['holds', smiling]), target: 'ready' } } },
            ready: { on: { PUBLISH: { target: 'sending', actions: [assign({ sending: true }), 'publish', tell('m4_publish')] } } },
            sending: { on: { CAR_AWAY: { target: 'broken', actions: tell('m4_broken') }, THIRD: { actions: tell('m4_plea') }, TWO_THIRDS: { actions: tell('m4_plea') }, PUBLIC: { guard: alarmed, target: 'public', actions: ['recast', tell('m4_public')] } } },
            broken: { meta: { limit: 'broken', then: 'GIVE_UP' }, on: { CAR_BACK: 'sending', GIVE_UP: { target: 'ready', actions: assign({ sending: false }) } } },
            public: {},
          },
        },
      },
    },
    won_a: { type: 'final' },
    won_b: { type: 'final' },
    lost: { type: 'final' },
  },
});
