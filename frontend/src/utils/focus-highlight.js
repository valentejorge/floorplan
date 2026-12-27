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
 * Displays a modern Dual-Ripple contour ping around `node` on `layer`.
 * Two staggered rounded-rectangle waves radiate smoothly outward from the
 * exact footprint of the workstation/rack with StrongEaseOut, paired with a
 * subtle settling glow on the asset itself.
 *
 * @param {Konva.Node} node
 * @param {Konva.Layer} layer
 * @returns {Konva.Group|null}
 */
export function highlightFocusNode(node, layer) {
  if (!node || !layer) return null;

  // Clear any prior ping so rapid clicks stay clean
  layer.find('.fp-focus-reticle').forEach((existing) => existing.destroy());

  const rect = node.getClientRect({ skipShadow: true, relativeTo: layer });
  const pad = 6;
  const w = Math.max(36, rect.width + pad * 2);
  const h = Math.max(36, rect.height + pad * 2);
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const baseRadius = Math.min(14, Math.min(w, h) * 0.22);

  const container = new Konva.Group({
    x: cx,
    y: cy,
    name: 'fp-focus-reticle',
    listening: false,
  });

  // Soft target glow that holds briefly right on the asset contour
  const coreGlow = new Konva.Rect({
    x: -w / 2,
    y: -h / 2,
    width: w,
    height: h,
    cornerRadius: baseRadius,
    fill: 'rgba(150, 27, 126, 0.16)',
    stroke: BRAND_COLOR,
    strokeWidth: 2,
    opacity: 0.95,
    listening: false,
  });
  container.add(coreGlow);

  layer.add(container);
  layer.batchDraw();

  // Gently fade out core glow after the ripples land
  setTimeout(() => {
    if (!container.getStage()) return;
    new Konva.Tween({
      node: coreGlow,
      duration: 0.55,
      opacity: 0,
      easing: Konva.Easings.EaseInOut,
    }).play();
  }, 550);

  const waves = [
    { delay: 0, expandPx: 26, duration: 0.85, fillOpacity: 0.15, strokeWidth: 2.2 },
    { delay: 190, expandPx: 34, duration: 0.95, fillOpacity: 0.08, strokeWidth: 1.6 },
  ];

  let completed = 0;
  waves.forEach((wave) => {
    setTimeout(() => {
      if (!container.getStage()) return;
      const ripple = new Konva.Rect({
        x: -w / 2,
        y: -h / 2,
        width: w,
        height: h,
        offsetX: 0,
        offsetY: 0,
        cornerRadius: baseRadius,
        fill: `rgba(150, 27, 126, ${wave.fillOpacity})`,
        stroke: BRAND_COLOR,
        strokeWidth: wave.strokeWidth,
        opacity: 0.9,
        listening: false,
      });

      // Center-origin group so scaleX/scaleY expands evenly in all 4 directions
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
