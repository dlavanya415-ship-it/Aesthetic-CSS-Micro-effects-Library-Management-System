export function prefersReducedMotion() {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  } catch {
    // Fallback when matchMedia is unavailable
  }
  return false;
}

function resolvePressTarget(target) {
  if (!target || typeof target.closest !== 'function') return null;
  const el = target.closest('[data-micro-press]');
  if (!el || typeof el.setAttribute !== 'function') return null;
  if (el.disabled === true || el.getAttribute('aria-disabled') === 'true') {
    return null;
  }
  return el;
}

/**
 * Decoupled controller for [data-micro-press] pointer & keyboard press feedback.
 */
export function createMicroInteractionController(root = document) {
  const active = new Set();

  function press(el) {
    if (!el) return;
    el.setAttribute('data-micro-pressed', 'true');
    active.add(el);
  }

  function release(el) {
    if (!el) return;
    el.removeAttribute('data-micro-pressed');
    active.delete(el);
  }

  function releaseAll() {
    for (const el of Array.from(active)) {
      el.removeAttribute('data-micro-pressed');
    }
    active.clear();
  }

  function onPointerDown(event) {
    if (typeof event.button === 'number' && event.button !== 0) return;
    const target = resolvePressTarget(event.target);
    if (target) press(target);
  }

  function onPointerUp() {
    releaseAll();
  }

  function onPointerOut(event) {
    const target = resolvePressTarget(event.target);
    if (!target || !active.has(target)) return;
    const related = event.relatedTarget;
    if (!related || !target.contains(related)) {
      release(target);
    }
  }

  function onKeyDown(event) {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    if (event.repeat) return;
    const target = resolvePressTarget(event.target);
    if (target) press(target);
  }

  function onKeyUp(event) {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    releaseAll();
  }

  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('pointerup', onPointerUp);
  root.addEventListener('pointercancel', onPointerUp);
  root.addEventListener('pointerout', onPointerOut);
  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('keyup', onKeyUp);
  if (typeof window !== 'undefined') {
    window.addEventListener('blur', releaseAll);
  }

  return {
    getActivePressCount() {
      return active.size;
    },
    destroy() {
      releaseAll();
      root.removeEventListener('pointerdown', onPointerDown);
      root.removeEventListener('pointerup', onPointerUp);
      root.removeEventListener('pointercancel', onPointerUp);
      root.removeEventListener('pointerout', onPointerOut);
      root.removeEventListener('keydown', onKeyDown);
      root.removeEventListener('keyup', onKeyUp);
      if (typeof window !== 'undefined') {
        window.removeEventListener('blur', releaseAll);
      }
    },
  };
}

/**
 * Synchronizes aria-busy state on async catalog regions.
 */
export function setCatalogBusyState(element, isBusy) {
  if (!element || typeof element.setAttribute !== 'function') return;
  element.setAttribute('aria-busy', isBusy ? 'true' : 'false');
}

const TOAST_VARIANT_LABELS = {
  info: 'Info',
  success: 'Success',
  error: 'Error',
};

/**
 * Animated toast notification controller supporting info, success, and error
 * variants, dismiss controls, hover pause, and prefers-reduced-motion.
 */
export function createToastController(container) {
  let sequence = 0;
  const timers = new Map();
  const activeToasts = new Map();

  function clearTimer(id) {
    const timer = timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timers.delete(id);
    }
  }

  function removeNode(id) {
    clearTimer(id);
    const node = activeToasts.get(id);
    if (node && node.parentNode) {
      node.parentNode.removeChild(node);
    }
    activeToasts.delete(id);
  }

  function dismiss(id) {
    clearTimer(id);
    const node = activeToasts.get(id);
    if (!node) return;
    if (prefersReducedMotion()) {
      removeNode(id);
      return;
    }
    node.setAttribute('data-toast-state', 'exiting');
    setTimeout(() => removeNode(id), 200);
  }

  function scheduleDismiss(id, durationMs) {
    clearTimer(id);
    if (durationMs > 0) {
      const timer = setTimeout(() => dismiss(id), durationMs);
      timers.set(id, timer);
    }
  }

  function show({ variant = 'info', title = 'Notice', message = '', code = '', durationMs = 4200 } = {}) {
    if (!container) return null;
    sequence += 1;
    const id = `toast-${sequence}`;
    const safeVariant =
      variant === 'success' || variant === 'error' || variant === 'info' ? variant : 'info';
    const reduced = prefersReducedMotion();

    // Limit stack to 4 visible toasts
    if (activeToasts.size >= 4) {
      const oldestId = activeToasts.keys().next().value;
      if (oldestId) removeNode(oldestId);
    }

    const panel = document.createElement('div');
    panel.className = `toast-panel toast-panel--${safeVariant}`;
    panel.setAttribute('role', safeVariant === 'error' ? 'alert' : 'status');
    panel.setAttribute('data-toast-id', id);
    panel.setAttribute('data-toast-state', reduced ? 'visible' : 'entering');
    panel.style.setProperty('--toast-duration', `${durationMs}ms`);

    const body = document.createElement('div');
    body.className = 'toast-body';

    const meta = document.createElement('div');
    meta.className = 'toast-meta';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'toast-variant-label';
    labelSpan.textContent = TOAST_VARIANT_LABELS[safeVariant];
    meta.appendChild(labelSpan);

    if (typeof code === 'string' && code.trim()) {
      const sep = document.createElement('span');
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '·';
      meta.appendChild(sep);

      const codeSpan = document.createElement('span');
      codeSpan.className = 'toast-code';
      codeSpan.textContent = code.trim();
      meta.appendChild(codeSpan);
    }

    const titleEl = document.createElement('p');
    titleEl.className = 'toast-title';
    titleEl.textContent = typeof title === 'string' && title.trim() ? title.trim() : 'Notice';

    body.appendChild(meta);
    body.appendChild(titleEl);

    if (typeof message === 'string' && message.trim()) {
      const msgEl = document.createElement('p');
      msgEl.className = 'toast-message';
      msgEl.textContent = message.trim();
      body.appendChild(msgEl);
    }

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'toast-dismiss';
    dismissBtn.setAttribute('data-micro-press', '');
    dismissBtn.setAttribute('aria-label', `Dismiss ${TOAST_VARIANT_LABELS[safeVariant]} notification`);
    dismissBtn.textContent = '×';
    dismissBtn.addEventListener('click', () => dismiss(id));

    const headerRow = document.createElement('div');
    headerRow.className = 'toast-content-row';
    headerRow.appendChild(body);
    headerRow.appendChild(dismissBtn);
    panel.appendChild(headerRow);

    if (durationMs > 0) {
      const progressTrack = document.createElement('div');
      progressTrack.className = 'toast-progress-track';
      progressTrack.setAttribute('aria-hidden', 'true');
      const progressBar = document.createElement('div');
      progressBar.className = 'toast-progress-bar';
      progressTrack.appendChild(progressBar);
      panel.appendChild(progressTrack);
    }

    panel.addEventListener('mouseenter', () => clearTimer(id));
    panel.addEventListener('mouseleave', () => scheduleDismiss(id, Math.min(durationMs, 2400)));

    activeToasts.set(id, panel);
    container.prepend(panel);

    if (!reduced) {
      requestAnimationFrame(() => {
        if (activeToasts.has(id)) {
          panel.setAttribute('data-toast-state', 'visible');
        }
      });
    }

    scheduleDismiss(id, durationMs);
    return id;
  }

  return {
    show,
    dismiss,
    clearAll() {
      for (const id of Array.from(activeToasts.keys())) {
        removeNode(id);
      }
    },
    getCount() {
      return activeToasts.size;
    },
  };
}
