export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export type ToastLifecycleState = 'entering' | 'visible' | 'exiting';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  message: string;
  code?: string;
  durationMs: number;
  state: ToastLifecycleState;
  createdAt: number;
}

export interface CreateToastInput {
  variant?: ToastVariant;
  title: string;
  message: string;
  code?: string;
  durationMs?: number;
}

export type ToastListener = (toasts: readonly ToastItem[]) => void;

const DEFAULT_DURATION_MS = 4500;
const MAX_ACTIVE_TOASTS = 5;

export function prefersReducedMotion(): boolean {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  } catch {
    // Fallback if matchMedia is unavailable
  }
  return false;
}

export class ToastManager {
  private toasts: ToastItem[] = [];
  private listeners = new Set<ToastListener>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private sequence = 0;

  public push(input: CreateToastInput): ToastItem | null {
    try {
      this.sequence += 1;
      const id = `toast-${this.sequence}-${Date.now().toString(36)}`;
      const variant: ToastVariant =
        input.variant === 'info' ||
        input.variant === 'success' ||
        input.variant === 'warning' ||
        input.variant === 'error'
          ? input.variant
          : 'info';

      const durationMs =
        typeof input.durationMs === 'number' &&
        Number.isFinite(input.durationMs) &&
        input.durationMs >= 0
          ? input.durationMs
          : DEFAULT_DURATION_MS;

      const reduced = prefersReducedMotion();
      const item: ToastItem = {
        id,
        variant,
        title: typeof input.title === 'string' && input.title.trim() ? input.title.trim() : 'Notice',
        message: typeof input.message === 'string' ? input.message.trim() : '',
        code: typeof input.code === 'string' && input.code.trim() ? input.code.trim() : undefined,
        durationMs,
        state: reduced ? 'visible' : 'entering',
        createdAt: Date.now(),
      };

      // Trim oldest if exceeding cap
      if (this.toasts.length >= MAX_ACTIVE_TOASTS) {
        const oldest = this.toasts[this.toasts.length - 1];
        if (oldest) {
          this.removeImmediately(oldest.id);
        }
      }

      this.toasts = [item, ...this.toasts];
      this.notify();

      if (!reduced) {
        setTimeout(() => {
          this.markVisible(id);
        }, 20);
      }

      if (durationMs > 0) {
        this.scheduleAutoDismiss(id, durationMs);
      }

      return item;
    } catch {
      return null;
    }
  }

  public dismiss(id: string): void {
    try {
      this.clearTimer(id);
      const target = this.toasts.find((t) => t.id === id);
      if (!target || target.state === 'exiting') return;

      if (prefersReducedMotion()) {
        this.removeImmediately(id);
        return;
      }

      this.toasts = this.toasts.map((t) =>
        t.id === id ? { ...t, state: 'exiting' } : t
      );
      this.notify();

      setTimeout(() => {
        this.removeImmediately(id);
      }, 210);
    } catch {
      this.removeImmediately(id);
    }
  }

  public pauseTimer(id: string): void {
    this.clearTimer(id);
  }

  public resumeTimer(id: string): void {
    const target = this.toasts.find((t) => t.id === id);
    if (target && target.durationMs > 0 && target.state !== 'exiting') {
      this.scheduleAutoDismiss(id, Math.min(target.durationMs, 2600));
    }
  }

  public clearAll(): void {
    for (const id of this.timers.keys()) {
      this.clearTimer(id);
    }
    this.toasts = [];
    this.notify();
  }

  public getToasts(): readonly ToastItem[] {
    return this.toasts;
  }

  public subscribe(listener: ToastListener): () => void {
    if (typeof listener !== 'function') return () => undefined;
    this.listeners.add(listener);
    try {
      listener(this.toasts);
    } catch {
      // Ignore subscriber fault
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  private markVisible(id: string): void {
    const target = this.toasts.find((t) => t.id === id);
    if (!target || target.state !== 'entering') return;
    this.toasts = this.toasts.map((t) =>
      t.id === id ? { ...t, state: 'visible' } : t
    );
    this.notify();
  }

  private removeImmediately(id: string): void {
    this.clearTimer(id);
    const next = this.toasts.filter((t) => t.id !== id);
    if (next.length !== this.toasts.length) {
      this.toasts = next;
      this.notify();
    }
  }

  private scheduleAutoDismiss(id: string, ms: number): void {
    this.clearTimer(id);
    const timer = setTimeout(() => {
      this.dismiss(id);
    }, ms);
    this.timers.set(id, timer);
  }

  private clearTimer(id: string): void {
    const existing = this.timers.get(id);
    if (existing !== undefined) {
      clearTimeout(existing);
      this.timers.delete(id);
    }
  }

  private notify(): void {
    const snapshot = this.toasts;
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Isolate subscriber exceptions
      }
    }
  }
}

export function createToastManager(): ToastManager {
  return new ToastManager();
}

export const toastManager = createToastManager();
