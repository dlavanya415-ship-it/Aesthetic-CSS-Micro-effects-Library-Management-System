export interface MicroInteractionController {
  destroy: () => void;
  getActivePressCount: () => number;
}

function findPressTarget(target: EventTarget | null): HTMLElement | null {
  if (!target || typeof (target as Element).closest !== 'function') {
    return null;
  }
  const el = (target as Element).closest('[data-micro-press]');
  if (!(el instanceof HTMLElement)) {
    return null;
  }
  const isDisabled =
    (el as HTMLButtonElement).disabled === true ||
    el.getAttribute('aria-disabled') === 'true';
  return isDisabled ? null : el;
}

/**
 * Decoupled DOM micro-interaction controller.
 * Uses event delegation on a root container to manage `data-micro-pressed="true"`
 * across pointer and keyboard interactions without coupling to any UI framework.
 */
export function createMicroInteractionController(
  root: Document | HTMLElement = document
): MicroInteractionController {
  const activeElements = new Set<HTMLElement>();

  const pressElement = (el: HTMLElement | null) => {
    if (!el) return;
    el.setAttribute('data-micro-pressed', 'true');
    activeElements.add(el);
  };

  const releaseElement = (el: HTMLElement | null) => {
    if (!el) return;
    el.removeAttribute('data-micro-pressed');
    activeElements.delete(el);
  };

  const releaseAll = () => {
    for (const el of Array.from(activeElements)) {
      el.removeAttribute('data-micro-pressed');
    }
    activeElements.clear();
  };

  const handlePointerDown = (event: Event) => {
    const pointerEvent = event as PointerEvent;
    if (typeof pointerEvent.button === 'number' && pointerEvent.button !== 0) {
      return;
    }
    const target = findPressTarget(event.target);
    if (target) {
      pressElement(target);
    }
  };

  const handlePointerUp = () => {
    releaseAll();
  };

  const handlePointerCancel = () => {
    releaseAll();
  };

  const handlePointerOut = (event: Event) => {
    const mouseEvent = event as PointerEvent;
    const target = findPressTarget(mouseEvent.target);
    if (!target || !activeElements.has(target)) return;
    const related = mouseEvent.relatedTarget as Node | null;
    if (!related || !target.contains(related)) {
      releaseElement(target);
    }
  };

  const handleKeyDown = (event: Event) => {
    const keyEvent = event as KeyboardEvent;
    if (keyEvent.key !== ' ' && keyEvent.key !== 'Enter') return;
    if (keyEvent.repeat) return;
    const target = findPressTarget(keyEvent.target);
    if (target) {
      pressElement(target);
    }
  };

  const handleKeyUp = (event: Event) => {
    const keyEvent = event as KeyboardEvent;
    if (keyEvent.key !== ' ' && keyEvent.key !== 'Enter') return;
    releaseAll();
  };

  const handleBlur = () => {
    releaseAll();
  };

  root.addEventListener('pointerdown', handlePointerDown);
  root.addEventListener('pointerup', handlePointerUp);
  root.addEventListener('pointercancel', handlePointerCancel);
  root.addEventListener('pointerout', handlePointerOut);
  root.addEventListener('keydown', handleKeyDown);
  root.addEventListener('keyup', handleKeyUp);
  if (typeof window !== 'undefined') {
    window.addEventListener('blur', handleBlur);
  }

  return {
    destroy: () => {
      releaseAll();
      root.removeEventListener('pointerdown', handlePointerDown);
      root.removeEventListener('pointerup', handlePointerUp);
      root.removeEventListener('pointercancel', handlePointerCancel);
      root.removeEventListener('pointerout', handlePointerOut);
      root.removeEventListener('keydown', handleKeyDown);
      root.removeEventListener('keyup', handleKeyUp);
      if (typeof window !== 'undefined') {
        window.removeEventListener('blur', handleBlur);
      }
    },
    getActivePressCount: () => activeElements.size,
  };
}

/**
 * Synchronizes aria-busy and inert/announcement attributes on async catalog regions.
 */
export function applyAriaBusyState(element: HTMLElement | null, isBusy: boolean): void {
  if (!element) return;
  element.setAttribute('aria-busy', isBusy ? 'true' : 'false');
}
