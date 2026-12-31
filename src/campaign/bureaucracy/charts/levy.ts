import { setup } from 'xstate';
import { job, named, tell } from '../chart';

type Event = { type: 'VACATE' | 'ARRIVE' | 'CLOSE' | 'COVER' | 'UNCOVER' | 'TAXED' | 'FREE' | 'DIP' | 'RECOVER' | 'FAIL' | 'HALL_LOST' };

/** Chapter 1: the exchange runs by the clock, the post is manned or not, the rating holds or does not. */
export const levyChart = setup({ types: {} as { events: Event }, actions: { ...named, vacate: job, arrive: job } }).createMachine({
  id: 'levy', initial: 'running',
  states: {
    running: {
      type: 'parallel',
      on: { HALL_LOST: { target: 'lost', actions: tell('m1_lost_hall') } },
      states: {
        exchange: {
          initial: 'staffed',
          states: {
            staffed: { meta: { limit: 'staffed', then: 'VACATE' }, on: { VACATE: { target: 'vacant', actions: ['vacate', tell('m1_vacant')] } } },
            vacant: { meta: { limit: 'vacant', then: 'ARRIVE' }, on: { ARRIVE: { target: 'visiting', actions: ['arrive', tell('m1_visit')] } } },
            visiting: { meta: { limit: 'visiting', then: 'CLOSE' }, on: { CLOSE: { target: '#levy.won', actions: tell('m1_won') } } },
          },
        },
        post: {
          initial: 'theirs',
          states: {
            theirs: { on: { VACATE: 'empty' } },
            empty: { on: { COVER: { target: 'manned', actions: tell('m1_covered') } } },
            manned: { on: { UNCOVER: 'left' } },
            // Taken over once before: nobody says it again.
            left: { on: { COVER: 'manned' } },
          },
        },
        rating: {
          initial: 'sound',
          states: {
            sound: { on: { DIP: { target: 'under', actions: tell('m1_slipping') } } },
            under: { meta: { limit: 'grace', then: 'FAIL' }, on: { RECOVER: 'sound', FAIL: { target: '#levy.lost', actions: tell('m1_lost_rating') } } },
          },
        },
        levy: { initial: 'new', states: { new: { on: { TAXED: { target: 'known', actions: tell('m1_taxed') } } }, known: {} } },
        loophole: { initial: 'unseen', states: { unseen: { on: { FREE: { target: 'seen', actions: tell('m1_free') } } }, seen: {} } },
      },
    },
    won: { type: 'final' },
    lost: { type: 'final' },
  },
});
