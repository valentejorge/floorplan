/**
 * utils/positioning.js — Pure viewport tooltip positioning, zoom-compensated
 *                        map label scaling, and OCS asset label line builders.
 */

/**
 * Computes fixed viewport `{ left, top }` coordinates for a cursor-anchored
 * tooltip, flipping cleanly at viewport edges so it never clips off-screen.
 */
export function computeTooltipPosition(
  cursorX,
  cursorY,
  tooltipWidth,
  tooltipHeight,
  viewportWidth,
  viewportHeight,
  offset = 14
) {
  const margin = 8;

  let left = cursorX + offset;
  if (left + tooltipWidth > viewportWidth - margin) {
    left = cursorX - offset - tooltipWidth;
  }

  let top = cursorY + offset;
  if (top + tooltipHeight > viewportHeight - margin) {
    top = cursorY - offset - tooltipHeight;
  }

  left = Math.max(margin, Math.min(left, Math.max(margin, viewportWidth - tooltipWidth - margin)));
  top = Math.max(margin, Math.min(top, Math.max(margin, viewportHeight - tooltipHeight - margin)));

  return { left: Math.round(left), top: Math.round(top) };
}

/**
 * Computes an inverse scale factor for canvas labels so text remains readable
 * across zoom levels without overflowing when zoomed in or shrinking to blur
 * when zoomed out.
 */
export function computeAdaptiveLabelScale(stageScale, minScale = 0.7, maxScale = 2.2) {
  if (!stageScale || stageScale <= 0) return 1;
  const inv = 1 / stageScale;
  return Math.max(minScale, Math.min(inv, maxScale));
}

/**
 * Builds the visible label lines for an asset's assigned hardware based on
 * active View filters, reading OCS `username` / `user` / `assignee` cleanly.
 *
 * @param {Array<Record<string, any>>} hardwareList
 * @param {Record<string, boolean>} filters
 * @returns {string[]}
 */
export function buildAssetLabelLines(hardwareList, filters) {
  if (!Array.isArray(hardwareList) || hardwareList.length === 0 || !filters) {
    return [];
  }

  const firstHw = hardwareList[0];
  const lines = [];

  if (filters['filter-hostname']) {
    lines.push(firstHw.hardware_name || firstHw.name || 'Unknown');
  }
  if (filters['filter-ip']) {
    lines.push(firstHw.ip || 'No IP');
  }
  if (filters['filter-mac']) {
    lines.push(firstHw.mac || 'No MAC');
  }
  if (filters['filter-user']) {
    lines.push(firstHw.username || firstHw.user || firstHw.assignee || 'No User');
  }

  if (lines.length > 0 && hardwareList.length > 1) {
    lines.push(`+${hardwareList.length - 1} more`);
  }

  return lines;
}
