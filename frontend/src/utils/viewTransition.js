import { flushSync } from 'react-dom';

/**
 * Ejecuta una transición de vista segura (crossfade o shared element)
 * respetando reducedMotion de AccessibilityContext y prefers-reduced-motion.
 */
export function runViewTransition(
  updateFn,
  { reducedMotion = false, mode = 'crossfade', beforeCapture, onFinish } = {}
) {
  if (typeof updateFn !== 'function') return;

  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (
    reducedMotion ||
    prefersReduced ||
    typeof document === 'undefined' ||
    typeof document.startViewTransition !== 'function'
  ) {
    updateFn();
    if (typeof onFinish === 'function') onFinish();
    return;
  }

  if (typeof beforeCapture === 'function') {
    flushSync(beforeCapture);
  }

  const root = document.documentElement;
  const modeClass = mode === 'shared' ? 'nexo-vt-shared' : 'nexo-vt-crossfade';
  root.classList.add(modeClass);

  const cleanup = () => {
    root.classList.remove(modeClass);
    if (typeof onFinish === 'function') onFinish();
  };

  try {
    const transition = document.startViewTransition(() => {
      flushSync(updateFn);
    });
    if (transition?.finished && typeof transition.finished.finally === 'function') {
      transition.finished.finally(cleanup);
    } else {
      cleanup();
    }
  } catch {
    updateFn();
    cleanup();
  }
}
