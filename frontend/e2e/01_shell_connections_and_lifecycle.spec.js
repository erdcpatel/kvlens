import { expect, test } from '@playwright/test';

const API = 'http://127.0.0.1:8001';

async function ensureLocalConnection(request) {
  const listRes = await request.get(`${API}/api/connections`);
  const list = await listRes.json();
  const existing = list.find(
    (c) => (c.host === '127.0.0.1' || c.host === 'localhost') && Number(c.port) === 6379 && !c.read_only,
  );
  if (existing) return existing;

  const createRes = await request.post(`${API}/api/connections`, {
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
  expect(createRes.ok()).toBeTruthy();
  return createRes.json();
}

test.describe('Phase 1 & Rule 6: AppShell, Connections, Vitals & Zero Auto-Diagnostics', () => {
  test('boots cleanly, connects to local Redis, shows vitals & enforces Rule 6 prompt cards', async ({
    page,
    request,
  }) => {
    const conn = await ensureLocalConnection(request);
    const consoleErrors = [];
    const pageErrors = [];
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
    );
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('top-navbar')).toBeVisible();
    await expect(page.getByTestId('sidebar')).toBeVisible();

    const card = page.getByTestId(`connection-card-${conn.id}`);
    await expect(card).toBeVisible();
    const connectBtn = page.getByTestId(`connect-btn-${conn.id}`);
    if (await connectBtn.isVisible()) {
      await connectBtn.click();
    } else {
      await card.click();
    }

    await expect(page.getByTestId('vitals-capsule')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('vitals-dbsize')).toBeVisible();
    await expect(page.getByTestId('vitals-memory')).toBeVisible();
    await expect(page.getByTestId('vitals-latency')).toBeVisible();

    // Track diagnostic API calls — Rule 6 requires ZERO automatic calls on tab switch
    const autoDiagCalls = [];
    page.on('request', (req) => {
      const url = req.url();
      if (
        url.includes('/api/memory/') ||
        url.includes('/api/slowlog') ||
        url.includes('/api/clients') ||
        url.includes('/api/benchmark/') ||
        (url.includes('/api/connections/') && url.includes('/topology'))
      ) {
        autoDiagCalls.push(url);
      }
    });

    // Primary diagnostic tabs: Pub/Sub, Slowlog, Memory
    await page.getByTestId('nav-tab-memory').click();
    await expect(page.getByTestId('cluster-prompt-card-cta')).toBeVisible();

    await page.getByTestId('nav-tab-slowlog').click();
    await expect(page.getByTestId('cluster-prompt-card-cta')).toBeVisible();

    await page.getByTestId('nav-tab-pubsub').click();
    await expect(page.getByTestId('cluster-prompt-card-cta')).toBeVisible();

    // Secondary diagnostic tabs via Diagnostics dropdown: Benchmark, Clients, Topology
    await page.getByTestId('nav-diagnostics-menu').click();
    await page.getByTestId('nav-tab-benchmark').click();
    await expect(page.getByTestId('cluster-prompt-card-cta')).toBeVisible();

    await page.getByTestId('nav-diagnostics-menu').click();
    await page.getByTestId('nav-tab-clients').click();
    await expect(page.getByTestId('cluster-prompt-card-cta')).toBeVisible();

    await page.getByTestId('nav-diagnostics-menu').click();
    await page.getByTestId('nav-tab-topology').click();
    await expect(page.getByTestId('cluster-prompt-card-cta')).toBeVisible();

    expect(autoDiagCalls).toEqual([]);

    // Command Palette opens via trigger button
    await page.getByTestId('command-palette-trigger').click();
    await expect(page.getByPlaceholder(/Jump to workspace/i)).toBeVisible();
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
