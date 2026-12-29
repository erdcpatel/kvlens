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

test.describe('Phase 5: Benchmark Studio & Live Pub/Sub Studio', () => {
  test('runs Latency Probe in Benchmark Studio and streams live JSON messages in Pub/Sub Studio', async ({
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

    // 1. Benchmark Studio (Diagnostics dropdown) -> Latency Probe
    await page.getByTestId('nav-diagnostics-menu').click();
    await page.getByTestId('nav-tab-benchmark').click();
    await page.getByTestId('cluster-prompt-card-cta').click();
    await expect(page.getByTestId('benchmark-workspace')).toBeVisible();
    await page.getByRole('button', { name: /Run Latency Probe/i }).click();
    await expect(page.getByTestId('benchmark-workspace')).toContainText('P95', { timeout: 15000 });
    await expect(page.getByTestId('benchmark-workspace')).toContainText('P99');

    // 2. Live Pub/Sub Studio -> WebSocket connect, PSUBSCRIBE, publish JSON & receive live
    await page.getByTestId('nav-tab-pubsub').click();
    await page.getByTestId('cluster-prompt-card-cta').click();
    await expect(page.getByTestId('pubsub-workspace')).toBeVisible();
    await expect(page.getByTestId('pubsub-workspace')).toContainText(/connected/i, {
      timeout: 10000,
    });

    const patternInput = page.getByPlaceholder(/events:\*/i);
    await patternInput.fill('e2e:events:*');
    await page.getByRole('button', { name: /^Subscribe$/i }).click();
    await expect(page.getByTestId('pubsub-workspace')).toContainText('e2e:events:*');

    // Publish a JSON message via Publisher panel
    await page.getByPlaceholder(/events:orders/i).fill('e2e:events:order1');
    await page.getByPlaceholder(/"event":/i).fill('{"orderId":42,"ok":true}');
    await page.getByRole('button', { name: /Publish Message/i }).click();

    // Verify live message arrives in stream with JSON formatting
    await expect(page.getByTestId('pubsub-workspace')).toContainText('e2e:events:order1', {
      timeout: 10000,
    });
    await expect(page.getByTestId('pubsub-workspace')).toContainText('"orderId": 42');
  });
});
