import { assign, setup } from 'xstate';
import { job, named, tell } from '../chart';

type Event = { type: 'BELL' | 'MANNED' | 'UNMANNED' | 'DONE' | 'EXPIRE' | 'LEND' | 'LENT' | 'START' | 'LEAVE' | 'DISTURB' | 'CLEAR' | 'LOGGED' | 'SCOUT_DOWN' | 'STRAINED' | 'BRIDGE_LOST' | 'HALL_LOST' | 'END' };
interface Context { tasks: number; done: number; missed: number; compliance: number; logs: number; /** How often the friend at the bridge can still take one over. */ favours: number }

export const TASKS = 4, LOGS = 3, LISTED = 30;
const worth = (by: number) => ({ context }: { context: Context }): number => Math.max(0, Math.min(100, context.compliance + by));

/** Chapter 2: tasks by the bell, a friend at the bridge, and somebody who writes down what really flows. */
export const exemptionChart = setup({
  types: {} as { context: Context; events: Event; input: { favours: number; compliance: number } },
  actions: { ...named, dispatch: job, settle: job, lend: job, logged: job },
  guards: { more: ({ context }) => context.tasks < TASKS, favour: ({ context }) => context.favours > 0, last: ({ context }) => context.logs + 1 >= LOGS, poor: ({ context }) => context.compliance < LISTED },
}).createMachine({
  id: 'exemption', initial: 'running',
  context: ({ input }) => ({ tasks: 0, done: 0, missed: 0, compliance: input.compliance, logs: 0, favours: input.favours }),
  states: {
    running: {
      type: 'parallel',
      on: { HALL_LOST: { target: 'lost', actions: tell('m2_lost_hall') }, BRIDGE_LOST: { target: 'lost', actions: tell('m2_lost_bridge') } },
      states: {
        shift: { initial: 'on', states: { on: { meta: { limit: 'shift', then: 'END' }, on: { END: { target: '#exemption.won', actions: tell('m2_won') } } } } },
        bell: {
          initial: 'quiet',
          states: {
            quiet: { meta: { limit: 'first', then: 'BELL' }, on: { BELL: 'odd' } },
            odd: { meta: { limit: 'every', then: 'BELL' }, on: { BELL: 'even' } },
            even: { meta: { limit: 'every', then: 'BELL' }, on: { BELL: 'odd' } },
          },
        },
        task: {
          initial: 'idle',
          states: {
            idle: { on: { BELL: { guard: 'more', target: 'open', actions: [assign({ tasks: ({ context }) => context.tasks + 1 }), 'dispatch', tell('m2_task')] } } },
            open: {
              meta: { limit: 'task', then: 'EXPIRE' },
              initial: 'slack',
              states: { slack: { on: { MANNED: 'manned' } }, manned: { on: { UNMANNED: 'slack' } } },
              on: {
                DONE: { target: 'idle', actions: [assign({ done: ({ context }) => context.done + 1, compliance: worth(10) }), 'settle', tell('m2_done')] },
                EXPIRE: { target: 'idle', actions: [assign({ missed: ({ context }) => context.missed + 1, compliance: worth(-15) }), 'settle', tell('m2_expired')] },
                LEND: { guard: 'favour', target: 'lent', actions: [assign({ favours: ({ context }) => context.favours - 1 }), 'lend', tell('m2_lend')] },
              },
            },
            lent: { meta: { limit: 'lent', then: 'LENT' }, on: { LENT: { target: 'idle', actions: [assign({ done: ({ context }) => context.done + 1, compliance: worth(10) }), 'settle', tell('m2_lent')] } } },
          },
        },
        standing: { initial: 'fair', states: { fair: { always: { guard: 'poor', target: 'listed', actions: tell('m2_listed') } }, listed: {} } },
        tap: {
          initial: 'idle',
          states: {
            // The recorder may be lost on the way as well. Another one goes on where it stopped.
            idle: { on: { START: 'recording', SCOUT_DOWN: { actions: tell('m2_scout_down') } } },
            recording: {
              on: {
                DISTURB: 'disturbed', LEAVE: 'idle', SCOUT_DOWN: { target: 'idle', actions: tell('m2_scout_down') },
                LOGGED: [
                  { guard: 'last', target: 'complete', actions: [assign({ logs: ({ context }) => context.logs + 1 }), 'logged', tell('m2_log')] },
                  { target: 'idle', actions: [assign({ logs: ({ context }) => context.logs + 1 }), 'logged', tell('m2_log')] },
                ],
              },
            },
            disturbed: { on: { CLEAR: 'recording', LEAVE: 'idle', SCOUT_DOWN: { target: 'idle', actions: tell('m2_scout_down') } } },
            complete: {},
          },
        },
        // Said once: after that the word over the point is enough.
        patrol: { initial: 'unseen', states: { unseen: { on: { DISTURB: { target: 'seen', actions: tell('m2_disturbed') } } }, seen: {} } },
        bridge: { initial: 'steady', states: { steady: { on: { STRAINED: { target: 'strained', actions: tell('m2_strained') } } }, strained: {} } },
      },
    },
    won: { type: 'final' },
    lost: { type: 'final' },
  },
});
