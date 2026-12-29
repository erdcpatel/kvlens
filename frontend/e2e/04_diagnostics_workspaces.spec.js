import { expect, test } from '@playwright/test';

const API = 'http://127.0.0.1:8001';

async function ensureLocalConnection(request) {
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
  return conn;
}

test.describe('Phase 4: Core Diagnostic Workspaces (Memory, Slowlog, Clients, Topology)', () => {
  test('loads Memory Studio, Slowlog Profiler, Connected Clients ([THIS APP]) & Topology on demand', async ({
    page,
    request,
  }) => {
    const conn = await ensureLocalConnection(request);

    await page.goto('/');
    const connectBtn = page.getByTestId(`connect-btn-${conn.id}`);
    if (await connectBtn.isVisible()) {
      await connectBtn.click();
    } else {
      await page.getByTestId(`connection-card-${conn.id}`).click();
    }
    await expect(page.getByTestId('vitals-capsule')).toBeVisible({ timeout: 10000 });

    // 1. Memory & BigKeys Studio
    await page.getByTestId('nav-tab-memory').click();
    await page.getByTestId('cluster-prompt-card-cta').click();
    await expect(page.getByTestId('memory-workspace')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('run-sample-scan').click();
    await expect(page.getByTestId('memory-workspace')).toContainText(/BigKeys|Type Breakdown/i, {
      timeout: 15000,
    });

    // 2. Slowlog Profiler (primary tab)
    await page.getByTestId('nav-tab-slowlog').click();
    await page.getByTestId('cluster-prompt-card-cta').click();
    await expect(page.getByTestId('slowlog-workspace')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('slowlog-workspace')).toContainText('5m');
    await expect(page.getByTestId('slowlog-workspace')).toContainText('24h');

    // 3. Connected Clients with [THIS APP] badge (Diagnostics dropdown)
    await page.getByTestId('nav-diagnostics-menu').click();
    await page.getByTestId('nav-tab-clients').click();
    await page.getByTestId('cluster-prompt-card-cta').click();
    await expect(page.getByTestId('clients-workspace')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('clients-workspace')).toContainText('THIS APP');

    // 4. Cluster Topology (Diagnostics dropdown)
    await page.getByTestId('nav-diagnostics-menu').click();
    await page.getByTestId('nav-tab-topology').click();
    await page.getByTestId('cluster-prompt-card-cta').click();
    await expect(page.getByTestId('topology-workspace')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('topology-workspace')).toContainText(/127\.0\.0\.1|localhost/);
  });
});
