import Konva from 'konva';

const BRAND_COLOR = '#961B7E';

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
 * Gently releases any active focus sonar on `layer` (smooth ADSR release).
 *
 * @param {Konva.Layer|null} layer
 */
export function fadeOutFocusHighlights(layer) {
  if (!layer) return;
  layer.find('.fp-focus-reticle').forEach((node) => {
    node.name('fp-focus-reticle-fading');
    if (node.getStage()) {
      new Konva.Tween({
        node,
        duration: 0.3,
        opacity: 0,
        easing: Konva.Easings.EaseOut,
        onFinish: () => {
          node.destroy();
          layer.batchDraw();
        },
      }).play();
    } else {
      node.destroy();
    }
  });
}

/**
 * Displays a refined multi-wave contour sonar ping around `node` on `layer`.
 * Shaped with a sound-design ADSR envelope:
 * - Fast Attack (~85ms StrongEaseOut) locks attention onto the exact desk/rack
 * - Calm Sustain while 3 staggered contour ripples radiate smoothly outward
 * - Musical Release (~800ms EaseOut) dissolves cleanly back to the floorplan
 *
 * @param {Konva.Node} node
 * @param {Konva.Layer} layer
 * @returns {Konva.Group|null}
 */
export function highlightFocusNode(node, layer) {
  if (!node || !layer) return null;

  // Clear any prior ping so rapid clicks stay clean
  layer.find('.fp-focus-reticle').forEach((existing) => existing.destroy());
  layer.find('.fp-focus-reticle-fading').forEach((existing) => existing.destroy());

  const rect = node.getClientRect({ skipShadow: true, relativeTo: layer });
  const pad = 6;
  const w = Math.max(36, rect.width + pad * 2);
  const h = Math.max(36, rect.height + pad * 2);
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const baseRadius = Math.min(14, Math.min(w, h) * 0.24);

  const container = new Konva.Group({
    x: cx,
    y: cy,
    name: 'fp-focus-reticle',
    listening: false,
  });

  // Soft target glow with fast Attack (85ms) and long smooth Release (800ms)
  const coreGlow = new Konva.Rect({
    x: -w / 2,
    y: -h / 2,
    width: w,
    height: h,
    cornerRadius: baseRadius,
    fill: 'rgba(150, 27, 126, 0.18)',
    stroke: BRAND_COLOR,
    strokeWidth: 2.2,
    shadowColor: BRAND_COLOR,
    shadowBlur: 14,
    shadowOpacity: 0.35,
    opacity: 0,
    listening: false,
  });
  container.add(coreGlow);

  layer.add(container);
  layer.batchDraw();

  // Attack phase (fast 85ms)
  new Konva.Tween({
    node: coreGlow,
    duration: 0.085,
    opacity: 0.95,
    easing: Konva.Easings.StrongEaseOut,
  }).play();

  // Release phase (slow smooth 800ms tail after waves pass)
  setTimeout(() => {
    if (!container.getStage() || container.name() !== 'fp-focus-reticle') return;
    new Konva.Tween({
      node: coreGlow,
      duration: 0.8,
      opacity: 0,
      easing: Konva.Easings.EaseOut,
    }).play();
  }, 950);

  // Three staggered contour sonar waves readable at full-room Fit view
  const waves = [
    { delay: 0,   expandPx: 34, duration: 0.95, fillOpacity: 0.16, strokeWidth: 2.4 },
    { delay: 250, expandPx: 44, duration: 1.05, fillOpacity: 0.10, strokeWidth: 2.0 },
    { delay: 500, expandPx: 54, duration: 1.15, fillOpacity: 0.05, strokeWidth: 1.5 },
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
        opacity: 0.92,
        listening: false,
      });
      waveGroup.add(ripple);
      container.add(waveGroup);
      layer.batchDraw();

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
            layer.batchDraw();
          }
        },
      }).play();
    }, wave.delay);
  });

  return container;
}
