<?php

declare(strict_types=1);

/**
 * cd_floorplan.php — Native OCS Inventory Computer Details integration section.
 *
 * Rendered on each computer's Summary tab (`cat=admin`) via the official
 * `cdentry` hook in hook.xml. Uses an OCS-native centered section heading
 * above a symmetric surgical CAD viewport (`1px` frame, centered location
 * breadcrumb, contained `#f8fafc` dot-grid canvas, bottom-right interactive
 * map control button, exact `#961B7E` workstation contour, and live hostname
 * health callout pill).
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
  margin: 26px auto 34px;
  padding: 0 16px;
  width: 100%;
  box-sizing: border-box;
}
.fp-cd-title {
  text-align: center;
  font-size: 18px;
  font-weight: 400;
  color: #333333;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  margin: 0 0 12px;
  line-height: 1.25;
}
.fp-cd-viewport {
  max-width: 680px;
  margin: 0 auto;
  border: 1px solid #dfe5ec;
  border-radius: 6px;
  background: #ffffff;
  overflow: hidden;
  transition: border-color 0.2s ease;
}
.fp-cd-viewport:hover {
  border-color: #cbd5e1;
}
/* 100% centered symmetric header matching OCS's centered vertical axis */
.fp-cd-header {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px 16px;
  background: #ffffff;
  border-bottom: 1px solid #edf1f5;
}
.fp-cd-breadcrumb {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  color: #666666;
  line-height: 1.35;
}
.fp-cd-pin {
  color: #961B7E;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}
.fp-cd-breadcrumb-sep {
  color: #bbbbbb;
}
.fp-cd-breadcrumb-room {
  color: #222222;
  font-weight: 600;
}
/* Contained CAD dot-grid stage matching the live Floorplan canvas */
.fp-cd-canvas {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px 20px 14px;
  background-color: #f8fafc;
  background-image: radial-gradient(rgba(148, 163, 184, 0.36) 1px, transparent 1px);
  background-size: 18px 18px;
  background-position: center center;
  text-decoration: none !important;
  cursor: pointer;
}
.fp-cd-preview-frame {
  position: relative;
  display: inline-block;
  max-width: 100%;
  line-height: 0;
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.fp-cd-canvas:hover .fp-cd-preview-frame {
  transform: translateY(-2px);
}
.fp-cd-preview-img {
  display: block;
  max-height: 255px;
  max-width: 100%;
  width: auto;
  height: auto;
  margin: 0 auto;
}
/* Interactive map control button (elevated surface -> solid OCS #961B7E on hover) */
.fp-cd-mapctl {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid #cbd5e1;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08), 0 1px 1px rgba(15, 23, 42, 0.04);
  color: #1e293b !important;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.35;
  text-decoration: none !important;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}
.fp-cd-mapctl--corner {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 5;
}
.fp-cd-mapctl-arrow {
  display: inline-flex;
  align-items: center;
  color: #961B7E;
  transition: transform 0.16s ease, color 0.16s ease;
}
.fp-cd-canvas:hover .fp-cd-mapctl,
.fp-cd-mapctl:hover {
  background: #961B7E;
  border-color: #961B7E;
  color: #ffffff !important;
  box-shadow: 0 2px 6px rgba(150, 27, 126, 0.24);
  text-decoration: none !important;
}
.fp-cd-canvas:hover .fp-cd-mapctl-arrow,
.fp-cd-mapctl:hover .fp-cd-mapctl-arrow {
  color: #ffffff;
  transform: translate(1.5px, -1.5px);
}
/* Exact same workstation selection contour as live Floorplan (#961B7E) */
.fp-cd-marker {
  position: absolute;
  box-sizing: border-box;
  border: 2px solid #961B7E;
  border-radius: 6px;
  background: rgba(150, 27, 126, 0.14);
  box-shadow: 0 0 0 3px rgba(150, 27, 126, 0.14);
  pointer-events: none;
  animation: fpCdMarkerPulse 2.6s ease-in-out infinite;
  transition: background-color 0.18s ease, box-shadow 0.18s ease;
}
.fp-cd-canvas:hover .fp-cd-marker {
  background: rgba(150, 27, 126, 0.22);
  box-shadow: 0 0 0 5px rgba(150, 27, 126, 0.20);
}
/* Floating workstation callout pill matching Floorplan's native labels */
.fp-cd-callout {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 6px);
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid rgba(15, 23, 42, 0.14);
  box-shadow: 0 3px 10px rgba(15, 23, 42, 0.16), 0 1px 2px rgba(15, 23, 42, 0.08);
  color: #1e293b;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: 0.01em;
  white-space: nowrap;
  pointer-events: none;
}
.fp-cd-callout--below {
  bottom: auto;
  top: calc(100% + 6px);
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
.fp-cd-empty-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 16px;
  background: #f8fafc;
}
.fp-cd-empty-text {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #666666;
}
@media (max-width: 560px) {
  .fp-cd-empty-bar {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
}
</style>

<div class="fp-cd-section" id="floorplan-cd-card">
  <h4 class="fp-cd-title">Physical Location</h4>

<?php if ($fpLocation !== null): ?>
  <?php
  $fpCrumbs = array_filter([
      $fpLocation['building_name'] ?? null,
      $fpLocation['floor_name'] ?? null,
  ], static fn($v): bool => is_string($v) && trim($v) !== '');
  ?>
  <div class="fp-cd-viewport">
    <div class="fp-cd-header">
      <div class="fp-cd-breadcrumb">
        <span class="fp-cd-pin" aria-hidden="true">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
            <circle cx="12" cy="10" r="3"></circle>
          </svg>
        </span>
        <?php foreach ($fpCrumbs as $fpPart): ?>
          <span><?php echo $fpEsc($fpPart); ?></span><span class="fp-cd-breadcrumb-sep">&rsaquo;</span>
        <?php endforeach; ?>
        <span class="fp-cd-breadcrumb-room"><?php echo $fpEsc($fpLocation['room_name']); ?></span>
      </div>
    </div>

    <?php if (!empty($fpLocation['thumbnail'])): ?>
    <a href="<?php echo $fpEsc($fpDeepLink); ?>" class="fp-cd-canvas" title="Open interactive floorplan focused on this host">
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
      <span class="fp-cd-mapctl fp-cd-mapctl--corner">
        <span>Open Floorplan</span>
        <span class="fp-cd-mapctl-arrow" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
            <line x1="7" y1="17" x2="17" y2="7"></line>
            <polyline points="7 7 17 7 17 17"></polyline>
          </svg>
        </span>
      </span>
    </a>
    <?php else: ?>
    <div class="fp-cd-empty-bar" style="justify-content:center;">
      <a href="<?php echo $fpEsc($fpDeepLink); ?>" class="fp-cd-mapctl">
        <span>Open Floorplan</span>
        <span class="fp-cd-mapctl-arrow" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
            <line x1="7" y1="17" x2="17" y2="7"></line>
            <polyline points="7 7 17 7 17 17"></polyline>
          </svg>
        </span>
      </a>
    </div>
    <?php endif; ?>
  </div>
<?php else: ?>
  <div class="fp-cd-viewport">
    <div class="fp-cd-empty-bar">
      <div class="fp-cd-empty-text">
        <span class="fp-cd-pin" aria-hidden="true" style="color:#94a3b8;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
            <circle cx="12" cy="10" r="3"></circle>
          </svg>
        </span>
        <span>Not placed on any floorplan yet.</span>
      </div>
      <a href="<?php echo $fpEsc($fpMapRootLink); ?>" class="fp-cd-mapctl">
        <span>Open Floorplan</span>
        <span class="fp-cd-mapctl-arrow" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
            <line x1="7" y1="17" x2="17" y2="7"></line>
            <polyline points="7 7 17 7 17 17"></polyline>
          </svg>
        </span>
      </a>
    </div>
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
