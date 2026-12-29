// @ts-check
import { test, expect } from '@playwright/test';

const SNAP_DIR = '/Users/dhavalpatel/.gemini/antigravity/brain/7f43d7c0-af33-419e-b2aa-bab690b5834a/snapshots';

test.describe('PM UX Features QA: Create/Duplicate Key, Saved Views, Multi-Select & Env-Aware Delete', () => {
  test.beforeEach(async ({ request }) => {
    const connsRes = await request.get('/api/connections');
    if (connsRes.ok()) {
      const conns = await connsRes.json();
      const standalone = conns.find(
        c => !c.read_only && (c.host === '127.0.0.1' || c.host === 'localhost') && c.port === 6379 && c.conn_type === 'standalone'
      );
      if (standalone) {
        await request.post(`/api/connections/${standalone.id}/activate`);
        await request.post(`/api/connections/${standalone.id}/select`);
      }
    }
  });

  test('Create Key, Format JSON, Duplicate Key, Save Filter View, Multi-Select Batch Actions & DEV 1-Click Delete', async ({ page }) => {
    const stamp = Date.now();
    const keyName = `qa:pm:user:${stamp}`;
    const dupKeyName = `${keyName}:copy`;

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('#topConnContainer')).toBeVisible({ timeout: 10000 });

    // 1. Open + New Key drawer
    const btnNewKey = page.locator('#btnOpenCreateKeyModal');
    await expect(btnNewKey).toBeVisible();
    await btnNewKey.click();
    const createModal = page.locator('#keyCreateModal');
    await expect(createModal).toHaveClass(/active/);

    await page.locator('#kcKeyName').fill(keyName);
    await page.locator('#kcStringValue').fill('{"role":"admin","qa":true}');
    await page.locator('#btnKcFormatJson').click();
    await expect(page.locator('#kcJsonStatus')).toHaveClass(/valid/);
    await page.locator('.kc-ttl-pill[data-ttl="300"]').click();

    await page.screenshot({ path: `${SNAP_DIR}/pm_01_create_key_drawer.png` });

    // Save key
    await page.locator('#btnSubmitCreateKey').click();
    await expect(createModal).not.toHaveClass(/active/, { timeout: 8000 });
    await expect(page.locator('#keyDetailModal')).toHaveClass(/active/, { timeout: 8000 });
    await expect(page.locator('#detailKeyTitle')).toHaveText(keyName);

    // 2. Duplicate key from inspector drawer
    await page.locator('#btnDuplicateKeyFromDetail').click();
    await expect(createModal).toHaveClass(/active/);
    await expect(page.locator('#kcKeyName')).toHaveValue(dupKeyName);
    await page.locator('#btnSubmitCreateKey').click();
    await expect(createModal).not.toHaveClass(/active/, { timeout: 8000 });
    await expect(page.locator('#detailKeyTitle')).toHaveText(dupKeyName);

    // Close inspector drawer
    await page.locator('#btnCloseDetailModal').click();
    await expect(page.locator('#keyDetailModal')).not.toHaveClass(/active/);

    // 3. Test env-aware single-key delete modal in DEV/LOCAL (1-click enabled without typing CONFIRM)
    const rowForOrig = page.locator(`.key-row[data-key="${encodeURIComponent(keyName)}"]`);
    await expect(rowForOrig).toBeVisible();
    await rowForOrig.locator('.btn-delete-key-table').click();
    const delModal = page.locator('#deleteKeyConfirmModal');
    await expect(delModal).toHaveClass(/active/);
    await expect(page.locator('#deleteKeyConfirmTypedWrap')).toBeHidden();
    await expect(page.locator('#btnSubmitDeleteKey')).toBeEnabled();
    await page.screenshot({ path: `${SNAP_DIR}/pm_03_dev_1click_delete.png` });
    await page.locator('#btnCancelDeleteConfirm').click();
    await expect(delModal).not.toHaveClass(/active/);

    // 4. Filter locally to our 2 QA keys and pin a Saved Filter View chip
    await page.locator('#keySearchInput').fill(`qa:pm:user:${stamp}`);
    await page.locator('#btnSaveCurrentFilter').click();
    const dialogInput = page.locator('#dialogPromptInput');
    await expect(dialogInput).toBeVisible({ timeout: 5000 });
    await dialogInput.fill('QA PM Keys');
    await page.locator('#dialogBtnConfirm').click();
    await expect(page.locator('#savedFilterChipsList')).toContainText('QA PM Keys');

    // 5. Multi-select both QA keys and verify floating bottom bar
    const cb1 = rowForOrig.locator('.key-row-checkbox');
    const rowForDup = page.locator(`.key-row[data-key="${encodeURIComponent(dupKeyName)}"]`);
    const cb2 = rowForDup.locator('.key-row-checkbox');
    await cb1.check();
    await cb2.check();

    const bar = page.locator('#multiSelectActionBar');
    await expect(bar).toBeVisible();
    await expect(page.locator('#multiSelectCountText')).toContainText('2 keys selected');
    await page.screenshot({ path: `${SNAP_DIR}/pm_02_saved_views_and_multiselect.png` });

    // Clean up both keys via Unlink Selected
    await page.locator('#btnMultiUnlink').click();
    const confirmUnlinkBtn = page.locator('#dialogBtnConfirm');
    await expect(confirmUnlinkBtn).toBeVisible({ timeout: 5000 });
    await confirmUnlinkBtn.click();

    await expect(bar).toBeHidden({ timeout: 8000 });

    // Remove the temporary saved filter chip so localStorage stays clean
    await page.locator('.saved-filter-chip', { hasText: 'QA PM Keys' }).locator('.saved-filter-remove').click();
  });
});
