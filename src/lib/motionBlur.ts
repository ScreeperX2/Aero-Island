/**
 * Zero-React-re-render directional SVG motion blur pulse.
 * Directly mutates #island-motion-blur feGaussianBlur stdDeviation via requestAnimationFrame,
 * then snaps to "0 0" and removes filter from target element once settled so idle GPU = ~0%.
 */
let activeRafId = 0;

export function triggerMotionBlurPulse(
  target: HTMLElement | null,
  peakX: number,
  peakY: number,
  durationMs = 155,
): void {
  if (typeof window === 'undefined' || !target) return;

  // Respect prefers-reduced-motion
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const blurNode = document.getElementById('island-motion-blur');
  if (!blurNode) return;

  if (activeRafId) {
    window.cancelAnimationFrame(activeRafId);
    activeRafId = 0;
  }

  const start = performance.now();
  target.style.filter = 'url(#aero-motion-blur)';

  const step = (now: number) => {
    const t = Math.min(1, (now - start) / durationMs);
    // Smooth bell curve: peaks early (~30% in) during fastest spring motion, decays cleanly to 0
    const envelope = Math.sin(t * Math.PI) * (1 - t * 0.35);
    const sx = (peakX * envelope).toFixed(2);
    const sy = (peakY * envelope).toFixed(2);
    blurNode.setAttribute('stdDeviation', `${sx} ${sy}`);

    if (t < 1) {
      activeRafId = window.requestAnimationFrame(step);
    } else {
      blurNode.setAttribute('stdDeviation', '0 0');
      target.style.filter = '';
      activeRafId = 0;
    }
  };

  activeRafId = window.requestAnimationFrame(step);
}
