import { test, expect } from '@playwright/test';

const OCS_USER = process.env.FLOORPLAN_OCS_USER || 'admin';
const OCS_PASS = process.env.FLOORPLAN_OCS_PASS || 'admin';

async function loginToOcs(page) {
  await page.goto('index.php');

  const loginInput = page.locator('input[name="LOGIN"]');
  if (await loginInput.isVisible({ timeout: 3000 }).catch(() => false)) {
    await loginInput.fill(OCS_USER);
    await page.locator('input[name="PASSWD"]').fill(OCS_PASS);
    await page.locator('input[name="Valid_CNX"], button[name="Valid_CNX"], input[type="submit"]').first().click();
    await page.waitForLoadState('networkidle');
  }
}

async function openFloorplanPage(page) {
  // Navigate directly to the Floorplan extension route registered in OCS urls.xml
  await page.goto('index.php?function=ms_floorplan');
  await page.waitForSelector('#floorplan-root .fp-topbar');
  await page.waitForSelector('#floorplan-container canvas');
}

test.describe('Floorplan OCS Inventory E2E', () => {
  test('rejects unauthenticated AJAX access with HTTP 401', async ({ request }) => {
    const res = await request.get('extensions/floorplan/ms_floorplan/ajax/get_map_tree.php');
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.status).toBe('error');
  });

  test('loads Floorplan inside authenticated OCS session with zero runtime errors', async ({ page }) => {
    await loginToOcs(page);

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await openFloorplanPage(page);

    // Wait for initial map tree and room to load into breadcrumb
    await expect(page.locator('#breadcrumb')).toContainText('›');

    // Konva canvas must have real dimensions
    const box = await page.locator('#floorplan-container canvas').first().boundingBox();
    expect(box).not.toBeNull();
    expect(box.width).toBeGreaterThan(200);
    expect(box.height).toBeGreaterThan(200);

    // Topbar 3-column alignment: brand left, search mathematically centered, actions right
    const topbarBox = await page.locator('.fp-topbar').boundingBox();
    const brandBox = await page.locator('.fp-topbar__brand').boundingBox();
    const searchBox = await page.locator('.fp-search-wrapper').boundingBox();
    const actionsBox = await page.locator('.fp-topbar__right').boundingBox();
    const topbarCenter = topbarBox.x + topbarBox.width / 2;
    const searchCenter = searchBox.x + searchBox.width / 2;
    expect(brandBox.x + brandBox.width).toBeLessThan(searchBox.x);
    expect(Math.abs(searchCenter - topbarCenter)).toBeLessThan(12);
    expect(actionsBox.x).toBeGreaterThan(searchBox.x + searchBox.width);

    // View filters dropdown works
    await page.locator('#btn-view-filters').click();
    await expect(page.locator('#view-filters-dropdown')).toBeVisible();
    await page.locator('#filter-hostname').check();
    await expect(page.locator('#filter-hostname')).toBeChecked();
    await page.locator('#btn-clear-filters').click();
    await expect(page.locator('#filter-hostname')).not.toBeChecked();

    // Export PNG popover opens, lets user toggle options, and closes on Escape
    await page.locator('#btn-export-png').click();
    await expect(page.locator('#export-dropdown')).toBeVisible();
    await page.locator('#export-scale-group [data-value="3"]').click();
    await expect(page.locator('#export-scale-group [data-value="3"]')).toHaveClass(/is-active/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#export-dropdown')).toBeHidden();

    expect(pageErrors).toEqual([]);
  });

  test('global search finds rooms and hosts and switches maps cleanly', async ({ page }) => {
    await loginToOcs(page);

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await openFloorplanPage(page);
    await expect(page.locator('#breadcrumb')).toContainText('›');

    await page.locator('#search-input').fill('Lobby');
    await page.locator('#search-btn').click();
    await expect(page.locator('#search-results')).toHaveClass(/visible/);
    await expect(page.locator('.fp-search-results__item').first()).toBeVisible();

    await page.locator('.fp-search-results__item').first().click();
    await expect(page.locator('#search-results')).not.toHaveClass(/visible/);
    expect(pageErrors).toEqual([]);
  });

  test('full CAD Edit -> Draw Floor -> Unsaved Badge -> Save -> Reload persistence + revision audit', async ({
    page,
  }) => {
    await loginToOcs(page);

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await openFloorplanPage(page);
    await expect(page.locator('#breadcrumb')).toContainText('›');

    // Create a temporary test room via authenticated API inside browser context
    const roomName = `E2E Smoke Room ${Date.now()}`;
    const created = await page.evaluate(async (name) => {
      const treeRes = await fetch('extensions/floorplan/ms_floorplan/ajax/get_map_tree.php');
      const tree = await treeRes.json();
      const building = tree.locations.find((l) => l.type === 'building');
      const floor = building.children.find((l) => l.type === 'floor');

      const res = await fetch('extensions/floorplan/ms_floorplan/ajax/create_map.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          building_id: building.id,
          floor_id: floor.id,
          room_name: name,
          width: 1200,
          height: 800,
        }),
      });
      return { status: res.status, body: await res.json(), floorName: floor.name, buildingName: building.name };
    }, roomName);

    expect(created.status).toBe(201);
    const roomId = created.body.room_id;
    expect(roomId).toBeGreaterThan(0);

    try {
      // Open Map Navigator, select the floor and open our newly created E2E room
      await page.locator('#breadcrumb a[data-nav="root"]').click();
      await expect(page.locator('#map-navigator-modal')).toHaveClass(/visible/);

      // Reload navigator tree if cached by searching for our E2E room via topbar search
      await page.locator('#map-navigator-modal .fp-navigator__close').click();
      await page.locator('#search-input').fill(roomName);
      await page.locator('#search-btn').click();
      await page.locator('.fp-search-results__item', { hasText: roomName }).first().click();
      await expect(page.locator('#breadcrumb')).toContainText(roomName);

      // Enter Edit Mode -> Canva-style 4-tab dock opens on Build tab
      await page.locator('#btn-edit-mode').click();
      await expect(page.locator('#main-layout')).toHaveClass(/is-editing/);
      await expect(page.locator('#edit-dock-tabs')).toBeVisible();
      await expect(page.locator('#build-tab-panel')).toBeVisible();
      await expect(page.locator('#unsaved-indicator')).toBeHidden();
      await expect(page.locator('#btn-undo')).toBeDisabled();

      // Figma single-key shortcuts switch cursor & snap cleanly (H = Pan, G = Snap toggle, F = Floor)
      await page.keyboard.press('h');
      await expect(page.locator('.fp-tool-btn[data-tool="hand"]')).toHaveClass(/active/);
      await page.keyboard.press('g');
      await expect(page.locator('#btn-toggle-snap')).not.toHaveClass(/active/);
      await page.keyboard.press('g');
      await expect(page.locator('#btn-toggle-snap')).toHaveClass(/active/);

      // Assets tab fetches unmapped assets cleanly (never stuck on "Loading...")
      await page.locator('#edit-dock-tabs .fp-edit-tab[data-tab="assets"]').click();
      await expect(page.locator('#assets-catalog-panel')).toBeVisible();
      await expect(page.locator('#assets-catalog-body')).not.toContainText('Loading...');
      await expect(page.locator('#assets-catalog-body')).not.toContainText('Fetching assets...');
      await page.locator('#edit-dock-tabs .fp-edit-tab[data-tab="build"]').click();

      // Draw a Floor Zone on the canvas using Floor style in Build tab
      await page.locator('#floor-color-picker .fp-floor-option').first().click();
      await expect(page.locator('#build-active-hint')).toBeVisible();
      const canvasBox = await page.locator('#floorplan-container canvas').first().boundingBox();
      const startX = canvasBox.x + canvasBox.width * 0.35;
      const startY = canvasBox.y + canvasBox.height * 0.35;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX + 160, startY + 120, { steps: 6 });
      await page.mouse.up();

      // Unsaved indicator & Undo button must become active immediately after mutation
      await expect(page.locator('#unsaved-indicator')).toBeVisible();
      await expect(page.locator('#btn-undo')).toBeEnabled();

      // Switch to Select (V), click the drawn zone, and verify Floating Contextual Action Bar + Lock toggle
      await page.keyboard.press('v');
      await page.mouse.click(startX + 80, startY + 60);
      await expect(page.locator('#selection-action-bar')).toBeVisible();
      const lockBtn = page.locator('#selection-action-bar [data-action="toggle-lock"]');
      await lockBtn.click();
      await expect(page.locator('#selection-action-bar [data-action="toggle-lock"]')).toHaveClass(/is-locked/);
      await page.locator('#selection-action-bar [data-action="toggle-lock"]').click();
      await expect(page.locator('#selection-action-bar [data-action="toggle-lock"]')).not.toHaveClass(/is-locked/);

      // Verify Ctrl+Z / Redo stays on the current room (never jumps back to a previous map!)
      await page.keyboard.press('Control+z');
      await expect(page.locator('#breadcrumb')).toContainText(roomName);
      await page.keyboard.press('Control+Shift+z');
      await expect(page.locator('#breadcrumb')).toContainText(roomName);

      // Draw a multi-vertex Wall using Exterior Wall in Build tab and finish with Enter
      await page.locator('#wall-type-picker .fp-wall-option[data-type="exterior"]').click();
      await page.mouse.click(startX, startY);
      await page.mouse.move(startX + 160, startY, { steps: 4 });
      await page.mouse.click(startX + 160, startY);
      await page.mouse.move(startX + 160, startY + 120, { steps: 4 });
      await page.mouse.click(startX + 160, startY + 120);
      await page.keyboard.press('Enter');

      // Save via Ctrl+S and wait for save_room.php response
      const savePromise = page.waitForResponse(
        (res) => res.url().includes('save_room.php') && res.request().method() === 'POST'
      );
      await page.keyboard.press('Control+s');
      const saveResp = await savePromise;
      expect(saveResp.status()).toBe(200);
      const saveJson = await saveResp.json();
      expect(saveJson.status).toBe('success');
      expect(saveJson.revision_id).toBeGreaterThan(0);

      // Verify persistence across Ctrl+R reload: page reloads directly onto the SAME room!
      await page.reload();
      await page.waitForSelector('#floorplan-container canvas');
      await expect(page.locator('#breadcrumb')).toContainText(roomName);

      const persisted = await page.evaluate(async (id) => {
        const [roomRes, revRes] = await Promise.all([
          fetch(`extensions/floorplan/ms_floorplan/ajax/get_room.php?id=${id}`),
          fetch(`extensions/floorplan/ms_floorplan/ajax/get_revisions.php?room_id=${id}`),
        ]);
        return {
          room: await roomRes.json(),
          revisions: await revRes.json(),
        };
      }, roomId);

      expect(persisted.room.architecture.floor_zones.length).toBeGreaterThanOrEqual(1);
      expect(persisted.room.architecture.walls.length).toBeGreaterThanOrEqual(1);
      expect(persisted.revisions.status).toBe('success');
      expect(persisted.revisions.data.length).toBeGreaterThanOrEqual(1);
      expect(persisted.revisions.data[0].user_id).toBe(OCS_USER);

      // Test the Time Travel Visual Diff panel + Restore flow right on the reloaded room!

      await page.locator('#btn-history').click();
      await expect(page.locator('#main-layout')).toHaveClass(/is-history/);
      await expect(page.locator('#history-panel')).toBeVisible();
      await expect(page.locator('#history-banner')).toBeVisible();
      await expect(page.locator('#history-timeline-list .fp-timeline-item').first()).toBeVisible();
      await expect(page.locator('#history-changelog-list .fp-change-item').first()).toBeVisible();

      // Switch to Clean Preview and back to Diff Overlay cleanly
      await page.locator('#history-mode-group [data-mode="preview"]').click();
      await expect(page.locator('#history-mode-group [data-mode="preview"]')).toHaveClass(/is-active/);
      await page.locator('#history-mode-group [data-mode="overlay"]').click();

      const restorePromise = page.waitForResponse(
        (res) => res.url().includes('restore_revision.php') && res.request().method() === 'POST'
      );
      await page.locator('#btn-history-restore').click();
      await expect(page.locator('#btn-history-confirm-restore')).toBeVisible();
      await page.locator('#btn-history-confirm-restore').click();
      const restoreResp = await restorePromise;
      expect(restoreResp.status()).toBe(200);
      await expect(page.locator('#main-layout')).not.toHaveClass(/is-history/);
      await expect(page.locator('#history-panel')).toBeHidden();

      expect(pageErrors).toEqual([]);
    } finally {
      // Clean up temporary E2E room so live dev DB stays spotless
      await page.evaluate(async (id) => {
        await fetch('extensions/floorplan/ms_floorplan/ajax/manage_tree.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete', type: 'room', id }),
        });
      }, roomId);
    }
  });
});
