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
 * Computes exact world-space bounds for `node` by measuring relative to `stage`
 * (the common ancestor of furnitureLayer and overlayLayer), preventing
 * sibling-layer double-offset bugs at any zoom or pan.
 *
 * @param {Konva.Node} node
 * @returns {{ x: number, y: number, width: number, height: number }}
 */
export function getWorldBounds(node) {
  const stage = typeof node.getStage === 'function' ? node.getStage() : null;
  const relativeTo = stage || (typeof node.getParent === 'function' ? node.getParent() : undefined);
  return node.getClientRect({ skipShadow: true, relativeTo });
}

/**
 * Gently releases any active focus highlight on `targetContainer`.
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
        duration: 0.2,
        opacity: 0,
        easing: Konva.Easings.EaseOut,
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
 * Ultra-lightweight 120fps focus flash: Hard-In (instant opacity 1) -> smooth Ease-Out.
 * Single GPU-friendly rounded rect aligned pixel-perfect to the target workstation/rack
 * with zero shadowBlur and zero scaling repaints.
 *
 * @param {Konva.Node} node
 * @param {Konva.Container} targetContainer
 * @returns {Konva.Rect|null}
 */
export function highlightFocusNode(node, targetContainer) {
  if (!node || !targetContainer) return null;

  targetContainer.find('.fp-focus-reticle').forEach((existing) => existing.destroy());
  targetContainer.find('.fp-focus-reticle-fading').forEach((existing) => existing.destroy());

  const rect = getWorldBounds(node);
  const pad = 6;

  const flash = new Konva.Rect({
    x: rect.x - pad,
    y: rect.y - pad,
    width: Math.max(32, rect.width + pad * 2),
    height: Math.max(32, rect.height + pad * 2),
    cornerRadius: 10,
    fill: 'rgba(150, 27, 126, 0.22)',
    stroke: BRAND_COLOR,
    strokeWidth: 2,
    opacity: 1, // Hard-In: zero lag
    perfectDrawEnabled: false,
    shadowForStrokeEnabled: false,
    listening: false,
    name: 'fp-focus-reticle',
  });

  targetContainer.add(flash);
  safeBatchDraw(targetContainer);

  // Smooth Ease-Out release (opacity-only tween = locked 60/120fps)
  if (flash.getStage()) {
    new Konva.Tween({
      node: flash,
      duration: 0.52,
      opacity: 0,
      easing: Konva.Easings.EaseOut,
      onFinish: () => {
        flash.destroy();
        safeBatchDraw(targetContainer);
      },
    }).play();
  }

  return flash;
}
