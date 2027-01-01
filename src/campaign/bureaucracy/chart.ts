import { initialTransition, transition, type AnyStateMachine, type EventFromLogic, type SnapshotFrom } from 'xstate';

/**
 * Drives a statechart with the clock of the simulation. The charts are xstate machines and are only ever used as the pure
 * function (state, event) => state, so the same orders always lead to the same chapter. Nothing here waits for real time:
 * a state that ends by itself says so in its `meta`, and the seconds are counted in ticks.
 */
export interface Limit { /** Which of the times of the chapter counts here. */ limit: string; /** The event when it is over. */ then: string }
export interface Act { type: string; params?: unknown }
export interface Move { at: number; event: string; to: string }

export class Chart<M extends AnyStateMachine> {
  private state: SnapshotFrom<M>;
  private since = new Map<string, number>();
  private readonly waiting: EventFromLogic<M>[] = [];
  private busy = false;
  /** Every step that changed something, for tests and reports. */
  readonly moves: Move[] = [];

  /** `now`: seconds of the battle. `times`: how long each limit lasts. `act` carries out what the chart asks for. */
  constructor(private readonly machine: M, private readonly now: () => number, private readonly times: Readonly<Record<string, number>>, private readonly act: (a: Act) => void, /** What the chapter begins with. */ input?: unknown) {
    this.state = initialTransition(machine, input as never)[0] as SnapshotFrom<M>;
    this.look();
  }

  get value(): string { return JSON.stringify((this.state as { value: unknown }).value); }
  get context(): SnapshotFrom<M> extends { context: infer C } ? C : never { return (this.state as { context: unknown }).context as never; }
  /** `running.audit.halted`: is this one of the states we are in? */
  in(path: string): boolean {
    let v: unknown = (this.state as { value: unknown }).value;
    for (const part of path.split('.')) {
      if (typeof v === 'string') { if (v !== part) return false; v = undefined; continue; }
      if (typeof v !== 'object' || v === null || !(part in v)) return false;
      v = (v as Record<string, unknown>)[part];
    }
    return true;
  }
  get over(): boolean { return (this.state as { status: string }).status === 'done'; }

  /** One event after the other: what an event sets off is dealt with before the next one. */
  send(event: EventFromLogic<M>): void {
    this.waiting.push(event);
    if (this.busy) return;
    this.busy = true;
    try {
      for (let e = this.waiting.shift(); e; e = this.waiting.shift()) {
        const before = this.value, [next, acts] = transition(this.machine, this.state, e) as unknown as [SnapshotFrom<M>, Act[]];
        this.state = next;
        this.look();
        if (this.value !== before) this.moves.push({ at: this.now(), event: (e as { type: string }).type, to: this.value });
        for (const a of acts) if (!a.type.startsWith('xstate.')) this.act(a);
      }
    } finally { this.busy = false; }
  }

  /**
   * After every tick: states whose time is over send their event, the one that has waited longest first. Where the event has
   * no way out yet it is sent again with the next tick, so that nothing can stand still for good.
   */
  tick(): void {
    for (const [node, from] of [...this.since].sort((p, q) => p[1] - q[1])) {
      const m = this.limits()[node];
      if (m && this.since.get(node) === from && this.now() - from >= this.times[m.limit] - 1e-9) this.send({ type: m.then } as EventFromLogic<M>);
    }
  }

  /** Seconds until a limit is over; null while it does not count. */
  left(limit: string): number | null {
    for (const [node, m] of Object.entries(this.limits())) if (m.limit === limit) return Math.max(0, this.times[limit] - (this.now() - (this.since.get(node) ?? this.now())));
    return null;
  }

  private limits(): Record<string, Limit> {
    const meta = (this.state as { getMeta(): Record<string, Partial<Limit> | undefined> }).getMeta();
    return Object.fromEntries(Object.entries(meta).filter((e): e is [string, Limit] => !!e[1]?.limit));
  }
  /** Clocks of the states we have left stop, clocks of the ones we came into start. */
  private look(): void {
    const on = this.limits();
    for (const node of this.since.keys()) if (!(node in on)) this.since.delete(node);
    for (const node of Object.keys(on)) if (!this.since.has(node)) this.since.set(node, this.now());
  }
}
/** An action of a chart by which the script says something. */
export const tell = (knot: string) => ({ type: 'tell' as const, params: { knot } });
/** Charts only name what is to be done; the chapter does it (missions/). */
export const named = { tell: (_: unknown, _params: { knot: string }): void => undefined };
export const job = (): void => undefined;
