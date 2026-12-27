<?php

declare(strict_types=1);

/**
 * cd_floorplan.php — Native OCS Inventory Computer Details integration section.
 *
 * Rendered on each computer's Summary tab (`cat=admin`) via the official
 * `cdentry` hook in hook.xml. Uses a borderless architectural gallery band
 * with a vanishing CAD dot-grid aura, floating transparent floorplan PNG,
 * exact `#961B7E` workstation contour, and live hostname health callout pill.
 */

if (AJAX) {
    return;
}

require_once __DIR__ . '/../require/db.php';
require_once __DIR__ . '/../require/MapEngine.php';

use Floorplan\MapEngine;

$fpHardwareId = 0;
if (isset($systemid) && is_numeric($systemid)) {
    $fpHardwareId = (int) $systemid;
} elseif (isset($item) && is_object($item) && isset($item->ID)) {
    $fpHardwareId = (int) $item->ID;
} elseif (isset($_GET['systemid']) && is_numeric($_GET['systemid'])) {
    $fpHardwareId = (int) $_GET['systemid'];
}

if ($fpHardwareId <= 0) {
    return;
}

$fpLocation = null;
try {
    $fpPdo = get_floorplan_pdo();
    $fpEngine = new MapEngine($fpPdo);
    $fpLocation = $fpEngine->getHardwareLocationCard($fpHardwareId);
} catch (Throwable $e) {
    // Gracefully hide the section if floorplan tables are not yet initialized
    return;
}

$fpHostName = (isset($item) && is_object($item) && !empty($item->NAME))
    ? trim((string) $item->NAME)
    : '';
$fpLastCome = (isset($item) && is_object($item) && !empty($item->LASTCOME))
    ? (string) $item->LASTCOME
    : null;

// Match Floorplan's inventory-health.js thresholds: Active <= 48h, Stale <= 14d, Inactive > 14d
$fpHealthColor = '#94a3b8';
if ($fpLastCome !== null) {
    $ts = strtotime($fpLastCome);
    if ($ts !== false) {
        $ageHours = (time() - $ts) / 3600;
        if ($ageHours <= 48) {
            $fpHealthColor = '#10b981';
        } elseif ($ageHours <= 336) {
            $fpHealthColor = '#f59e0b';
        } else {
            $fpHealthColor = '#ef4444';
        }
    }
}

$fpEsc = static fn(string $v): string => htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$fpDeepLink = 'index.php?function=ms_floorplan&hardware_id=' . urlencode((string) $fpHardwareId);
$fpMapRootLink = 'index.php?function=ms_floorplan';
?>
<style>
.fp-cd-section {
  position: relative;
  margin: 28px 0 32px;
  padding: 26px 16px 28px;
  width: 100%;
  text-align: center;
  border-top: 1px solid #eef2f7;
  border-bottom: 1px solid #eef2f7;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  box-sizing: border-box;
}
.fp-cd-eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #94a3b8;
  line-height: 1.2;
}
.fp-cd-breadcrumb {
  margin-top: 5px;
  margin-bottom: 2px;
  font-size: 14px;
  font-weight: 500;
  color: #64748b;
  line-height: 1.4;
}
.fp-cd-breadcrumb-sep {
  color: #cbd5e1;
  margin: 0 7px;
}
.fp-cd-breadcrumb-room {
  color: #1e293b;
  font-weight: 700;
}
.fp-cd-canvas-aura {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 24px;
  margin: 0 auto;
  max-width: 820px;
}
/* Vanishing architectural CAD dot-grid that melts seamlessly into pure white */
.fp-cd-canvas-aura::before {
  content: "";
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgba(148, 163, 184, 0.42) 1px, transparent 1px);
  background-size: 18px 18px;
  background-position: center center;
  -webkit-mask-image: radial-gradient(ellipse 72% 70% at 50% 50%, #000 35%, transparent 82%);
  mask-image: radial-gradient(ellipse 72% 70% at 50% 50%, #000 35%, transparent 82%);
  pointer-events: none;
}
.fp-cd-stage {
  position: relative;
  z-index: 1;
  display: inline-block;
  max-width: 100%;
  text-decoration: none !important;
  cursor: pointer;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.fp-cd-stage:hover {
  transform: translateY(-3px) scale(1.012);
}
.fp-cd-preview-frame {
  position: relative;
  display: inline-block;
  max-width: 100%;
  line-height: 0;
}
.fp-cd-preview-img {
  display: block;
  max-width: 100%;
  max-height: 360px;
  width: auto;
  height: auto;
  margin: 0 auto;
}
/* Exact same workstation selection contour as live Floorplan (#961B7E) */
.fp-cd-marker {
  position: absolute;
  box-sizing: border-box;
  border: 2px solid #961B7E;
  border-radius: 7px;
  background: rgba(150, 27, 126, 0.14);
  box-shadow: 0 0 0 3px rgba(150, 27, 126, 0.14);
  pointer-events: none;
  animation: fpCdMarkerPulse 2.6s ease-in-out infinite;
  transition: background-color 0.18s ease, box-shadow 0.18s ease;
}
.fp-cd-stage:hover .fp-cd-marker {
  background: rgba(150, 27, 126, 0.22);
  box-shadow: 0 0 0 6px rgba(150, 27, 126, 0.20);
}
/* Floating glassmorphic workstation callout pill matching Floorplan's native labels */
.fp-cd-callout {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 7px);
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid rgba(15, 23, 42, 0.14);
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.16), 0 1px 2px rgba(15, 23, 42, 0.08);
  color: #1e293b;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: 0.01em;
  white-space: nowrap;
  pointer-events: none;
}
.fp-cd-callout--below {
  bottom: auto;
  top: calc(100% + 7px);
}
.fp-cd-callout-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
@keyframes fpCdMarkerPulse {
  0%, 100% {
    box-shadow: 0 0 0 2px rgba(150, 27, 126, 0.12);
    background: rgba(150, 27, 126, 0.12);
  }
  50% {
    box-shadow: 0 0 0 5px rgba(150, 27, 126, 0.22);
    background: rgba(150, 27, 126, 0.20);
  }
}
@media (prefers-reduced-motion: reduce) {
  .fp-cd-marker {
    animation: none;
  }
}
.fp-cd-actions {
  margin-top: 4px;
}
.fp-cd-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 8px 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none !important;
  transition: background-color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease, color 0.18s ease;
  white-space: nowrap;
}
.fp-cd-btn--primary {
  background: #961B7E;
  color: #ffffff !important;
  border: 1px solid #961B7E;
  box-shadow: 0 3px 10px rgba(150, 27, 126, 0.24), 0 1px 2px rgba(150, 27, 126, 0.14);
}
.fp-cd-btn--primary:hover {
  background: #751462;
  border-color: #751462;
  color: #ffffff !important;
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(150, 27, 126, 0.32), 0 2px 4px rgba(150, 27, 126, 0.18);
}
.fp-cd-btn-arrow {
  display: inline-block;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}
.fp-cd-btn:hover .fp-cd-btn-arrow {
  transform: translateX(3px);
}
.fp-cd-btn--outline {
  background: #ffffff;
  color: #475569 !important;
  border: 1px solid #cbd5e1;
}
.fp-cd-btn--outline:hover {
  border-color: #961B7E;
  color: #961B7E !important;
  background: rgba(150, 27, 126, 0.04);
}
.fp-cd-empty-text {
  font-size: 13px;
  color: #64748b;
  margin: 6px 0 12px;
}
</style>

<div class="fp-cd-section" id="floorplan-cd-card">
  <div class="fp-cd-eyebrow">Physical Location</div>

<?php if ($fpLocation !== null): ?>
  <?php
  $fpCrumbs = array_filter([
      $fpLocation['building_name'] ?? null,
      $fpLocation['floor_name'] ?? null,
  ], static fn($v): bool => is_string($v) && trim($v) !== '');
  ?>
  <div class="fp-cd-breadcrumb">
    <?php foreach ($fpCrumbs as $fpPart): ?>
      <span><?php echo $fpEsc($fpPart); ?></span><span class="fp-cd-breadcrumb-sep">&rsaquo;</span>
    <?php endforeach; ?>
    <span class="fp-cd-breadcrumb-room"><?php echo $fpEsc($fpLocation['room_name']); ?></span>
  </div>

  <?php if (!empty($fpLocation['thumbnail'])): ?>
  <div class="fp-cd-canvas-aura">
    <a href="<?php echo $fpEsc($fpDeepLink); ?>" class="fp-cd-stage" title="Open interactive floorplan focused on this host">
      <div class="fp-cd-preview-frame">
        <img
          src="<?php echo $fpEsc($fpLocation['thumbnail']); ?>"
          alt="<?php echo $fpEsc('Floorplan preview of ' . $fpLocation['room_name']); ?>"
          class="fp-cd-preview-img"
        />
        <?php if (is_array($fpLocation['marker'])): ?>
          <?php $fpCalloutBelow = $fpLocation['marker']['top'] < 18; ?>
          <span
            class="fp-cd-marker"
            style="left:<?php echo $fpLocation['marker']['left']; ?>%;top:<?php echo $fpLocation['marker']['top']; ?>%;width:<?php echo $fpLocation['marker']['width']; ?>%;height:<?php echo $fpLocation['marker']['height']; ?>%;"
          >
            <?php if ($fpHostName !== ''): ?>
              <span class="fp-cd-callout<?php echo $fpCalloutBelow ? ' fp-cd-callout--below' : ''; ?>">
                <span class="fp-cd-callout-dot" style="background:<?php echo $fpHealthColor; ?>;"></span>
                <span><?php echo $fpEsc($fpHostName); ?></span>
              </span>
            <?php endif; ?>
          </span>
        <?php endif; ?>
      </div>
    </a>
  </div>
  <?php endif; ?>

  <div class="fp-cd-actions">
    <a href="<?php echo $fpEsc($fpDeepLink); ?>" class="fp-cd-btn fp-cd-btn--primary">
      <span>View on Floorplan</span>
      <span class="fp-cd-btn-arrow" aria-hidden="true">&rarr;</span>
    </a>
  </div>
<?php else: ?>
  <div class="fp-cd-empty-text">Not placed on any floorplan yet.</div>
  <div class="fp-cd-actions">
    <a href="<?php echo $fpEsc($fpMapRootLink); ?>" class="fp-cd-btn fp-cd-btn--outline">
      <span>Open Floorplan</span>
      <span class="fp-cd-btn-arrow" aria-hidden="true">&rarr;</span>
    </a>
  </div>
<?php endif; ?>
</div>
<script>
(function () {
  var section = document.getElementById('floorplan-cd-card');
  if (!section) return;
  var wrapper = section.closest('.plugin-name-cd_floorplan') || section;
  var anchor = document.getElementById('admin_info_computer') || document.getElementById('bandeau');
  if (anchor && anchor.parentNode && anchor.nextSibling !== wrapper) {
    anchor.insertAdjacentElement('afterend', wrapper);
  }
})();
</script>
