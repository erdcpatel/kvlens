import { expect, test } from '@playwright/test';

const API = 'http://127.0.0.1:8001';

async function setupSeededConnection(request) {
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
  for (const [key, val] of [
    ['e2e:users:alice', '{"name":"Alice","role":"admin"}'],
    ['e2e:users:bob', '{"name":"Bob","role":"viewer"}'],
    ['e2e:orders:1001', 'pending'],
    ['e2e:orders:1002', 'shipped'],
  ]) {
    await request.post(`${API}/api/keys`, {
      headers,
      data: { key, type: 'string', value: val, ttl: 3600 },
    });
  }
  return conn;
}

test.describe('Phase 2: Keys Browser (Virtual Table, Zero-Network Local Search, Tree & Hygiene)', () => {
  test('renders keys, filters locally with zero network calls, toggles Tree & Namespace Studio', async ({
    page,
    request,
  }) => {
    const conn = await setupSeededConnection(request);

    await page.goto('/');
    const connectBtn = page.getByTestId(`connect-btn-${conn.id}`);
    if (await connectBtn.isVisible()) {
      await connectBtn.click();
    } else {
      await page.getByTestId(`connection-card-${conn.id}`).click();
    }

    await expect(page.getByTestId('keys-table-scroll')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('keys-table-scroll')).toContainText('e2e:users:alice', {
      timeout: 10000,
    });

    // Rule 10: Local search fires ZERO /api/keys network requests
    const keyScanRequests = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/keys?') || req.url().endsWith('/api/keys')) {
        keyScanRequests.push(req.url());
      }
    });

    const searchInput = page.getByTestId('keys-search-input');
    await searchInput.fill('e2e:users:*');
    await expect(page.getByTestId('search-match-badge')).toBeVisible();
    await expect(page.getByTestId('keys-table-scroll')).toContainText('e2e:users:alice');
    await expect(page.getByTestId('keys-table-scroll')).not.toContainText('e2e:orders:1001');
    expect(keyScanRequests).toEqual([]);

    // Clear search
    await page.getByTestId('clear-search-btn').click();
    await expect(searchInput).toHaveValue('');

    // Switch to Multi-Delimiter Tree View and expand e2e folder
    await page.getByTestId('view-mode-tree').click();
    await expect(page.getByTestId('keys-tree-scroll')).toBeVisible();
    const e2eFolder = page.getByTestId('keys-tree-scroll').getByText(/^e2e:?$/).first();
    await expect(e2eFolder).toBeVisible();
    await e2eFolder.click();
    await expect(page.getByTestId('keys-tree-scroll')).toContainText('users');

    // Switch back to Table view
    await page.getByTestId('view-mode-table').click();
    await expect(page.getByTestId('keys-table-scroll')).toBeVisible();

    // Open Namespace & Hygiene Studio (Web Worker) via More menu
    await page.getByTestId('keys-more-menu').click();
    await page.getByTestId('open-namespaces-btn').click();
    await expect(page.getByTestId('namespace-hygiene-dialog')).toBeVisible();
    await expect(page.getByTestId('namespace-hygiene-dialog')).toContainText('e2e');
    await page.keyboard.press('Escape');
  });
});
