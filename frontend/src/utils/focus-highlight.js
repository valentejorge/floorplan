import Konva from 'konva';

const BRAND_COLOR = '#961B7E';

/**
 * Safely draws either a Konva.Layer or a Konva.Group's parent layer.
 */
function safeBatchDraw(container) {
  if (!container) return;
  const layer = typeof container.getLayer === 'function' ? container.getLayer() : container;
  if (layer && typeof layer.batchDraw === 'function') {
    layer.batchDraw();
  }
}

/**
 * Computes the uniform outward scale factors for a rounded-rectangle ripple
 * starting at `width x height` and expanding by `expandPx` on every side.
 *
 * @param {number} width
 * @param {number} height
 * @param {number} [expandPx=28]
 * @returns {{ scaleX: number, scaleY: number }}
 */
export function computeRippleScale(width, height, expandPx = 28) {
  const safeW = Math.max(24, Number(width) || 24);
  const safeH = Math.max(24, Number(height) || 24);
  return {
    scaleX: (safeW + expandPx * 2) / safeW,
    scaleY: (safeH + expandPx * 2) / safeH,
  };
}

/**
 * Gently releases any active focus sonar on `targetContainer` with a silky exponential tail.
 *
 * @param {Konva.Container|null} targetContainer
 */
export function fadeOutFocusHighlights(targetContainer) {
  if (!targetContainer || typeof targetContainer.find !== 'function') return;
  targetContainer.find('.fp-focus-reticle').forEach((node) => {
    node.name('fp-focus-reticle-fading');
    if (node.getStage()) {
      new Konva.Tween({
        node,
        duration: 0.24,
        opacity: 0,
        easing: Konva.Easings.StrongEaseOut,
        onFinish: () => {
          node.destroy();
          safeBatchDraw(targetContainer);
        },
      }).play();
    } else {
      node.destroy();
    }
  });
}

/**
 * Displays a crisp, fast-attack / silky-release contour ping around `node` on `targetContainer`.
 * Sound-design pluck envelope:
 * - Instant transient attack (45ms) locks the eye on the target
 * - Two tight, silky contour ripples (0ms & 110ms) with exponential StrongEaseOut decay
 * - Smooth natural release tail (520ms) dissolving effortlessly back to the map
 *
 * Works safely whether `targetContainer` is a Konva.Layer (overlayLayer) or a Konva.Group.
 *
 * @param {Konva.Node} node
 * @param {Konva.Container} targetContainer
 * @returns {Konva.Group|null}
 */
export function highlightFocusNode(node, targetContainer) {
  if (!node || !targetContainer) return null;

  targetContainer.find('.fp-focus-reticle').forEach((existing) => existing.destroy());
  targetContainer.find('.fp-focus-reticle-fading').forEach((existing) => existing.destroy());

  const rect = node.getClientRect({ skipShadow: true, relativeTo: targetContainer });
  const pad = 5;
  const w = Math.max(36, rect.width + pad * 2);
  const h = Math.max(36, rect.height + pad * 2);
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const baseRadius = Math.min(13, Math.min(w, h) * 0.24);

  const container = new Konva.Group({
    x: cx,
    y: cy,
    name: 'fp-focus-reticle',
    listening: false,
  });

  // Crisp transient glow right on the asset contour
  const coreGlow = new Konva.Rect({
    x: -w / 2,
    y: -h / 2,
    width: w,
    height: h,
    cornerRadius: baseRadius,
    fill: 'rgba(150, 27, 126, 0.16)',
    stroke: BRAND_COLOR,
    strokeWidth: 2,
    shadowColor: BRAND_COLOR,
    shadowBlur: 12,
    shadowOpacity: 0.32,
    opacity: 0,
    listening: false,
  });
  container.add(coreGlow);

  targetContainer.add(container);
  safeBatchDraw(targetContainer);

  // Ultra-fast Attack (45ms) -> immediate silky exponential Release (520ms)
  if (container.getStage()) {
    new Konva.Tween({
      node: coreGlow,
      duration: 0.045,
      opacity: 0.92,
      easing: Konva.Easings.StrongEaseOut,
      onFinish: () => {
        setTimeout(() => {
          if (!container.getStage() || container.name() !== 'fp-focus-reticle') return;
          new Konva.Tween({
            node: coreGlow,
            duration: 0.52,
            opacity: 0,
            easing: Konva.Easings.StrongEaseOut,
          }).play();
        }, 130);
      },
    }).play();
  }

  // Tight, snappy dual ripple with clean exponential decay
  const waves = [
    { delay: 0,   expandPx: 30, duration: 0.48, fillOpacity: 0.14, strokeWidth: 2.0 },
    { delay: 110, expandPx: 44, duration: 0.58, fillOpacity: 0.06, strokeWidth: 1.3 },
  ];

  let completed = 0;
  waves.forEach((wave) => {
    setTimeout(() => {
      if (!container.getStage() || container.name() !== 'fp-focus-reticle') return;
      const ripple = new Konva.Rect({
        x: -w / 2,
        y: -h / 2,
        width: w,
        height: h,
        cornerRadius: baseRadius,
        fill: `rgba(150, 27, 126, ${wave.fillOpacity})`,
        stroke: BRAND_COLOR,
        strokeWidth: wave.strokeWidth,
        listening: false,
      });

      const waveGroup = new Konva.Group({
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 0.9,
        listening: false,
      });
      waveGroup.add(ripple);
      container.add(waveGroup);
      safeBatchDraw(targetContainer);

      const target = computeRippleScale(w, h, wave.expandPx);
      new Konva.Tween({
        node: waveGroup,
        duration: wave.duration,
        scaleX: target.scaleX,
        scaleY: target.scaleY,
        opacity: 0,
        easing: Konva.Easings.StrongEaseOut,
        onFinish: () => {
          waveGroup.destroy();
          completed += 1;
          if (completed >= waves.length && container.getStage()) {
            container.destroy();
            safeBatchDraw(targetContainer);
          }
        },
      }).play();
    }, wave.delay);
  });

  return container;
}
