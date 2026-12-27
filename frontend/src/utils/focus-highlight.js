import Konva from 'konva';

const BRAND_COLOR = '#961B7E';

/**
 * Computes tight architectural corner bracket segments around a centered
 * rectangle of dimensions `width x height` with corner offset `inset`.
 *
 * @param {number} width
 * @param {number} height
 * @param {number} [offset=4]
 * @returns {number[][]} Array of 4 point-arrays (TL, TR, BR, BL)
 */
export function computeCornerBrackets(width, height, offset = 4) {
  const halfW = width / 2 + offset;
  const halfH = height / 2 + offset;
  const arm = Math.max(8, Math.min(18, Math.min(width, height) * 0.26));

  return [
    // Top-left
    [-halfW, -halfH + arm, -halfW, -halfH, -halfW + arm, -halfH],
    // Top-right
    [halfW - arm, -halfH, halfW, -halfH, halfW, -halfH + arm],
    // Bottom-right
    [halfW, halfH - arm, halfW, halfH, halfW - arm, halfH],
    // Bottom-left
    [-halfW + arm, halfH, -halfW, halfH, -halfW, halfH - arm],
  ];
}

/**
 * Displays a refined architectural focus reticle around `node` on `layer`.
 * Replaces the old expanding radar circle with a tight bounding halo and
 * four corner brackets that snap inward smoothly and dissolve cleanly.
 *
 * @param {Konva.Node} node
 * @param {Konva.Layer} layer
 * @returns {Konva.Group|null}
 */
export function highlightFocusNode(node, layer) {
  if (!node || !layer) return null;

  // Clear any prior focus reticle so rapid clicks never stack
  layer.find('.fp-focus-reticle').forEach((existing) => existing.destroy());

  const rect = node.getClientRect({ skipShadow: true, relativeTo: layer });
  const pad = 8;
  const w = Math.max(36, rect.width + pad * 2);
  const h = Math.max(36, rect.height + pad * 2);
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;

  const reticle = new Konva.Group({
    x: cx,
    y: cy,
    scaleX: 1.14,
    scaleY: 1.14,
    opacity: 0,
    name: 'fp-focus-reticle',
    listening: false,
  });

  // Soft tinted bounding halo tight to the asset footprint
  reticle.add(
    new Konva.Rect({
      x: -w / 2,
      y: -h / 2,
      width: w,
      height: h,
      cornerRadius: 9,
      fill: 'rgba(150, 27, 126, 0.11)',
      stroke: BRAND_COLOR,
      strokeWidth: 1.5,
      shadowColor: BRAND_COLOR,
      shadowBlur: 14,
      shadowOpacity: 0.28,
      listening: false,
    })
  );

  // Four crisp architectural corner brackets
  for (const points of computeCornerBrackets(w, h, 4)) {
    reticle.add(
      new Konva.Line({
        points,
        stroke: BRAND_COLOR,
        strokeWidth: 2.5,
        lineCap: 'round',
        lineJoin: 'round',
        listening: false,
      })
    );
  }

  layer.add(reticle);
  layer.batchDraw();

  // Phase 1: crisp snap-in from 1.14 -> 1.0
  const enterTween = new Konva.Tween({
    node: reticle,
    duration: 0.26,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    easing: Konva.Easings.StrongEaseOut,
    onFinish: () => {
      // Phase 2: brief calm hold, then gentle dissolve
      setTimeout(() => {
        if (!reticle.getStage()) return;
        new Konva.Tween({
          node: reticle,
          duration: 0.45,
          opacity: 0,
          easing: Konva.Easings.EaseInOut,
          onFinish: () => {
            reticle.destroy();
            layer.batchDraw();
          },
        }).play();
      }, 850);
    },
  });
  enterTween.play();

  return reticle;
}
