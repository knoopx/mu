export type Listener = () => void;

export class Listeners {
  private set = new Set<Listener>();

  subscribe = (listener: Listener): (() => void) => {
    this.set.add(listener);
    return () => {
      this.set.delete(listener);
    };
  };

  notify = (): void => {
    for (const listener of [...this.set]) listener();
  };

  get size(): number {
    return this.set.size;
  }
}

export abstract class Observable<S> {
  private listeners = new Listeners();

  private state: S;

  protected constructor(initial: S) {
    this.state = initial;
  }

  getSnapshot = (): S => this.state;

  subscribe = this.listeners.subscribe;

  protected get value(): S {
    return this.state;
  }

  protected same(a: S, b: S): boolean {
    return a === b;
  }

  protected set(next: S): boolean {
    const current = this.state;
    if (this.same(current, next)) return false;
    this.state = next;
    this.listeners.notify();
    return true;
  }

  protected patch(next: Partial<S>): boolean {
    return this.set({ ...this.state, ...next });
  }

  protected notify(): void {
    this.listeners.notify();
  }
}
