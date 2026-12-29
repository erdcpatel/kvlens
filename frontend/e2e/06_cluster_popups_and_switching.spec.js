import net from 'node:net';
import { expect, test } from '@playwright/test';

const API = 'http://127.0.0.1:8001';

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host, timeout: 600 });
    let buf = '';
    socket.on('connect', () => {
      // Send a RESP PING so non-Redis listeners (e.g. macOS AirPlay on :7000) skip cleanly.
      socket.write('*1\r\n$4\r\nPING\r\n');
    });
    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      if (buf.includes('+PONG')) {
        socket.destroy();
        resolve(true);
      } else {
        socket.destroy();
        resolve(false);
      }
    });
    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function ensureStandaloneConnection(request) {
  const listRes = await request.get(`${API}/api/connections`);
  const list = await listRes.json();
  const existing = list.find(
    (c) =>
      (c.host === '127.0.0.1' || c.host === 'localhost') &&
      Number(c.port) === 6379 &&
      c.conn_type === 'standalone' &&
      !c.read_only,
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

test.describe('Phase QA-2: Live 6-Node Redis Cluster, Cluster Popups, Switching & Theme Toggle', () => {
  test('tests Cluster Connection Discovery popup, Slot/Node Inspector badges, Bulk Delete per-node popup, Topology, Cluster Matrix, and Cluster <-> Standalone switching', async ({
    page,
    request,
  }) => {
    const clusterUp = await isPortOpen(7000);
    test.skip(!clusterUp, 'Live 6-node Redis Cluster on port 7000 is not running');

    const standalone = await ensureStandaloneConnection(request);
    const runId = Date.now();
    const clusterConnName = `E2E 6-Node Cluster ${runId}`;
    const invoiceKey = `{billing}:invoice:e2e-${runId}`;
    const bulkPrefix = `bulkqa-${runId}`;

    const consoleErrors = [];
    const pageErrors = [];
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
    );
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    let clusterConn = null;
    try {
      await page.goto('/');
      await expect(page.getByTestId('sidebar')).toBeVisible();

      // 1. Add Connection Popup — Cluster Topology, Live Auto-Discovery & Test Connection
      await page.getByTestId('add-connection-btn').click();
      await expect(page.getByTestId('connection-dialog')).toBeVisible();

      await page.locator('#conn-name').fill(clusterConnName);
    await page.locator('#conn-host').fill('127.0.0.1');
    await page.locator('#conn-port').fill('7000');
    await page.locator('#conn-type').selectOption('cluster');

    // DB field must be disabled for Redis Cluster
    await expect(page.locator('#conn-db')).toBeDisabled();
    await expect(page.locator('#conn-cluster-nodes')).toBeVisible();

    // Live Auto-Discover Nodes
    await page.getByRole('button', { name: /Discover Cluster Nodes/i }).click();
    await expect(page.getByText(/Cluster State: ok \(3 masters, 3 replicas\)/i)).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText(/16384 slots/i)).toBeVisible();

    // Cluster-aware Test Connection
    await page.getByRole('button', { name: /Test Connection/i }).click();
    await expect(page.getByTestId('connection-test-result')).toContainText(/Connected!/i, {
      timeout: 10000,
    });
    await expect(page.getByTestId('connection-test-result')).toContainText(/Cluster \(6 nodes\)/i);

    // Save & Connect
    await page.getByRole('button', { name: /Save & Connect/i }).click();
    await expect(page.getByTestId('connection-dialog')).toBeHidden({ timeout: 10000 });

    // Find newly created cluster connection and ensure connected
    const updatedList = await (await request.get(`${API}/api/connections`)).json();
    clusterConn = updatedList.find((c) => c.name === clusterConnName);
    expect(clusterConn).toBeTruthy();

    const clusterConnectBtn = page.getByTestId(`connect-btn-${clusterConn.id}`);
    if (await clusterConnectBtn.isVisible()) {
      await clusterConnectBtn.click();
    }
    await expect(page.getByTestId('vitals-nodes-btn')).toHaveText(/6 Nodes/i, { timeout: 10000 });

    // Seed unique cluster keys across different hash slots for Inspector & Bulk Delete per-node popup
    const headers = { 'X-Connection-ID': clusterConn.id };
    await request.post(`${API}/api/keys`, {
      headers,
      data: {
        key: invoiceKey,
        type: 'string',
        value: JSON.stringify({ invoice: 42, status: 'paid' }),
        ttl: 3600,
      },
    });
    await request.post(`${API}/api/keys`, {
      headers,
      data: { key: `${bulkPrefix}:alpha`, type: 'string', value: 'a', ttl: 300 },
    });
    await request.post(`${API}/api/keys`, {
      headers,
      data: { key: `${bulkPrefix}:beta`, type: 'string', value: 'b', ttl: 300 },
    });

    // 2. Cluster Key Inspector Split-Pane — Verify CRC16 Slot & Owning Primary Node badges + JsonViewer
    await page.getByTestId('refresh-keys-btn').click();
    await expect(page.getByText(invoiceKey)).toBeVisible({ timeout: 10000 });
    await page.getByText(invoiceKey).first().click();

    await expect(page.getByTestId('key-inspector-sheet')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('key-inspector-sheet')).toContainText(/#\d+/);
    await expect(page.getByTestId('key-inspector-sheet')).toContainText(/127\.0\.0\.1:700\d/);

    // 3. Bulk Delete Popup — Verify Cluster Per-Node Breakdown & Cross-Slot-Safe UNLINK
    await page.getByTestId('keys-more-menu').click();
    await page.getByTestId('open-bulk-delete-btn').click();
    await expect(page.getByTestId('bulk-delete-dialog')).toBeVisible();

    await page.locator('#bulk-pattern').fill(`${bulkPrefix}:*`);
    await page.getByTestId('bulk-dry-run-btn').click();
    await expect(page.getByTestId('bulk-per-node-counts')).toBeVisible({ timeout: 10000 });

    await page.locator('#bulk-confirm-count').fill('2');
    await page.getByTestId('bulk-execute-btn').click();
    await expect(page.getByTestId('bulk-delete-dialog')).toBeHidden({ timeout: 10000 });

    // 4. Cluster Topology Workspace (Rule 6 Prompt Card -> Live 6-Node Table)
    await page.getByTestId('nav-diagnostics-menu').click();
    await page.getByTestId('nav-tab-topology').click();
    await expect(page.getByTestId('cluster-prompt-card')).toBeVisible();
    await page.getByRole('button', { name: /Load Cluster Topology/i }).click();
    await expect(page.getByText(/state: ok/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/16,384 \/ 16,384/)).toBeVisible();

    // 5. Benchmark Studio -> Cluster Matrix Tab (after dismissing Rule 6 Prompt Card)
    await page.getByTestId('nav-diagnostics-menu').click();
    await page.getByTestId('nav-tab-benchmark').click();
    await expect(page.getByTestId('cluster-prompt-card')).toBeVisible();
    await page.getByRole('button', { name: /Open Benchmark Studio/i }).click();
    await page.getByRole('button', { name: /Cluster Matrix/i }).click();
    await page.getByRole('button', { name: /Run Cluster Matrix/i }).click();
    await expect(page.getByText(/Cluster Avg:/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Fastest:/i)).toBeVisible();

    // 6. Live Cluster <-> Standalone Switching + Rule 6 Reset + Dark/Light Theme Toggle
    const standaloneConnect = page.getByTestId(`connect-btn-${standalone.id}`);
    if (await standaloneConnect.isVisible()) {
      await standaloneConnect.click();
    } else {
      await page.getByTestId(`connection-card-${standalone.id}`).click();
    }
    await expect(page.getByTestId('vitals-nodes-btn')).toHaveText(/1 Node/i, { timeout: 10000 });

    // Diagnostic workspace (Topology) must reset to Rule 6 Prompt Card after cluster switch
    await page.getByTestId('nav-diagnostics-menu').click();
    await page.getByTestId('nav-tab-topology').click();
    await expect(page.getByTestId('cluster-prompt-card')).toBeVisible();

    // Toggle Daylight Paper (light) -> Obsidian Craft (dark) theme
    const themeBtn = page.getByRole('button', { name: /theme/i });
    await themeBtn.click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await themeBtn.click();
    await expect(page.locator('html')).toHaveClass(/dark/);

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    } finally {
      if (clusterConn) {
        const headers = { 'X-Connection-ID': clusterConn.id };
        await request
          .delete(`${API}/api/keys/${encodeURIComponent(invoiceKey)}`, { headers })
          .catch(() => {});
        await request
          .delete(`${API}/api/connections/${clusterConn.id}`)
          .catch(() => {});
      }
    }
  });
});
