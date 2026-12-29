import { expect, test } from '@playwright/test';

const API = 'http://127.0.0.1:8001';

async function setupInspectorData(request) {
  const listRes = await request.get(`${API}/api/connections`);
  const list = await listRes.json();
  let conn = list.find((c) => (c.host === '127.0.0.1' || c.host === 'localhost') && Number(c.port) === 6379 && !c.read_only);
  if (!conn) {
    const res = await request.post(`${API}/api/connections`, {
      data: {
        name: 'E2E Local Redis',
        host: '127.0.0.1',
        port: 6379,
        db: 0,
        env: 'LOCAL',
        conn_type: 'standalone',
        read_only: false,
      },
    });
    conn = await res.json();
  }
  await request.post(`${API}/api/connections/${conn.id}/connect`);
  const headers = { 'X-Connection-ID': String(conn.id) };

  const hashRes = await request.post(`${API}/api/keys`, {
    headers,
    data: {
      key: 'e2e:inspect:hash',
      type: 'hash',
      overwrite: true,
      fields: [
        { field: 'env', value: 'dev' },
        { field: 'owner', value: 'qa' },
      ],
      ttl: 3600,
    },
  });
  expect(hashRes.ok()).toBeTruthy();

  return conn;
}

test.describe('Phase 3: Key Inspector Slide-Over, Hash HSCAN, Create & Surgical Delete', () => {
  test('creates key, inspects & edits String, inspects Hash HSCAN, and surgically deletes without native dialogs', async ({
    page,
    request,
  }) => {
    const conn = await setupInspectorData(request);

    // Fail test if any native browser dialog ever triggers (Rule 7)
    let nativeDialogFired = false;
    page.on('dialog', async (d) => {
      nativeDialogFired = true;
      await d.dismiss();
    });

    await page.goto('/');
    const connectBtn = page.getByTestId(`connect-btn-${conn.id}`);
    if (await connectBtn.isVisible()) {
      await connectBtn.click();
    } else {
      await page.getByTestId(`connection-card-${conn.id}`).click();
    }
    await expect(page.getByTestId('keys-table-scroll')).toBeVisible({ timeout: 10000 });

    // Create a new string key via CreateKeyDialog
    const createdKey = `e2e:created:${Date.now()}`;
    await page.getByRole('button', { name: /New Key/i }).click();
    await expect(page.getByTestId('create-key-dialog')).toBeVisible();
    await page.getByTestId('create-key-dialog').getByPlaceholder(/e\.g\./i).fill(createdKey);
    await page.getByTestId('create-key-dialog').locator('textarea').fill('hello-kvlens');
    await page
      .getByTestId('create-key-dialog')
      .getByRole('button', { name: /Create Key/i })
      .click();
    await expect(page.getByTestId('create-key-dialog')).not.toBeVisible({ timeout: 5000 });

    // Inspector sheet auto-opens (or click row if not open)
    const sheet = page.getByTestId('key-inspector-sheet');
    if (!(await sheet.isVisible())) {
      await page.getByTestId('keys-search-input').fill(createdKey);
      await page.getByTestId('keys-table-scroll').getByText(createdKey).click();
    }
    await expect(sheet).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('inspector-string-editor')).toHaveValue('hello-kvlens');

    // Edit string value and save
    await page.getByTestId('inspector-string-editor').fill('updated-kvlens');
    await sheet.getByRole('button', { name: /Save Value/i }).click();

    // Surgical delete via inspector AlertDialog (layered above Sheet)
    await page.getByTestId('inspector-delete-btn').click();
    await page.getByRole('button', { name: /^Delete Key$/i }).click();
    await expect(sheet).not.toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('keys-table-scroll')).not.toContainText(createdKey);

    // Inspect Hash key with HSCAN viewer
    await page.getByTestId('keys-search-input').fill('e2e:inspect:hash');
    await page.getByTestId('keys-table-scroll').getByText('e2e:inspect:hash').click();
    await expect(sheet).toBeVisible();
    await expect(page.getByTestId('hash-viewer')).toBeVisible();
    await expect(page.getByTestId('hash-viewer')).toContainText('owner');
    await expect(page.getByTestId('hash-viewer')).toContainText('qa');

    expect(nativeDialogFired).toBe(false);
  });
});
