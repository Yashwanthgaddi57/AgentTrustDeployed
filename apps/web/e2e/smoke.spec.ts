import { test, expect } from "@playwright/test";

const user = {
  id: "user-1",
  email: "demo@agenttrust.dev",
  full_name: "Demo User",
  email_verified: true,
  is_super_admin: false,
  mfa_enabled: false,
  created_at: "2026-01-01T00:00:00Z",
  last_login_at: null,
};

const org = {
  id: "org-1",
  name: "AgentTrust Demo",
  slug: "agenttrust-demo",
  status: "ACTIVE",
  is_demo: true,
  created_at: "2026-01-01T00:00:00Z",
};

async function stubApi(page: import("@playwright/test").Page) {
  await page.route("**/api/v1/**", async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes("/auth/") && url.includes("/login") && method === "POST") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          access_token: "test-access-token",
          refresh_token: "test-refresh-token",
        }),
      });
      return;
    }

    if (url.includes("/auth/me")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ user, memberships: [{ org_id: org.id, role: "OWNER" }] }),
      });
      return;
    }

    if (url.includes("/organizations") && !url.includes("/organizations/")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ organizations: [org] }),
      });
      return;
    }

    if (url.includes("/analytics/overview")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          window_days: 30,
          registered_agents: 0,
          active_agents: 0,
          protected_tools: 0,
          total_authorization_requests: 0,
          allowed_actions: 0,
          denied_actions: 0,
          approval_required_actions: 0,
          pending_approvals: 0,
          policy_violations: 0,
          open_security_incidents: 0,
          executions: 0,
          execution_failures: 0,
          gateway_error_rate: 0,
          authorization_latency_ms: { p50: 0, p95: 0, p99: 0, count: 0 },
          execution_latency_ms: { p50: 0, p95: 0, p99: 0, count: 0 },
          usage_estimated_cents: 0,
          note: "test",
        }),
      });
      return;
    }

    if (url.includes("/analytics/timeseries")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ series: [] }),
      });
      return;
    }

    if (url.includes("/analytics/recent-events")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: [] }),
      });
      return;
    }

    if (url.includes("/approvals")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ approvals: [] }),
      });
      return;
    }

    if (url.includes("/gateway/status")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          kill_switch: false,
          active_agents: 0,
          protected_tools: 0,
          decisions_recorded: 0,
          enforcement: "ENFORCING",
        }),
      });
      return;
    }

    if (url.includes("/agents")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ agents: [] }),
      });
      return;
    }

    if (url.includes("/notifications")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ notifications: [], unread: 0 }),
      });
      return;
    }

    if (url.includes("/organizations/current")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ organization: org }),
      });
      return;
    }

    const emptyShapes: Array<[string, Record<string, unknown>]> = [
      ["/playground/scenario", { agents: [], tools: [], note: "test" }],
      ["/members", { members: [] }],
      ["/projects", { projects: [] }],
      ["/policies", { policies: [] }],
      ["/tools", { tools: [] }],
      ["/budgets", { budgets: [] }],
      ["/mcp-servers", { servers: [] }],
      ["/incidents", { incidents: [] }],
      ["/test-suites", { test_suites: [] }],
      ["/test-runs", { test_runs: [] }],
      ["/usage", { total_cents: 0, by_kind: [] }],
      ["/audit?", { events: [], total: 0, page: 1, page_size: 50 }],
    ];

    for (const [path, body] of emptyShapes) {
      if (!url.includes(path)) continue;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
    });
  });
}

test("homepage renders the headline and marketing navigation", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your agents act.");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("You decide what may run.");

  await expect(page.locator("#security")).toBeVisible();

  await expect(page.getByRole("banner").getByRole("link", { name: /Sign in/i })).toBeVisible();
});

test("demo login reaches the authenticated dashboard", async ({ page }) => {
  await stubApi(page);
  await page.goto("/login");

  await page.locator("#email").fill("demo@agenttrust.dev");
  await page.locator("#password").fill("test-password");
  await page.getByRole("button", { name: /Sign in/i }).click();

  await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /welcome back/i })).toContainText("Welcome back, Demo");
});

async function signIn(page: import("@playwright/test").Page) {
  await stubApi(page);
  await page.goto("/login");
  await page.locator("#email").fill("demo@agenttrust.dev");
  await page.locator("#password").fill("test-password");
  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
}

const dashboardPages: Array<[string, RegExp]> = [
  ["/dashboard/agents", /^Agents$/],
  ["/dashboard/tools", /Protected tools/],
  ["/dashboard/integrations", /MCP integrations/],
  ["/dashboard/policies", /^Policies$/],
  ["/dashboard/approvals", /^Approvals$/],
  ["/dashboard/budgets", /^Budgets$/],
  ["/dashboard/audit", /Audit log/],
  ["/dashboard/testing", /Agent testing/],
  ["/dashboard/incidents", /Security incidents/],
  ["/dashboard/security", /Security posture/],
  ["/dashboard/playground", /^Playground$/],
  ["/dashboard/settings", /^Settings$/],
];

for (const [path, heading] of dashboardPages) {
  test(`${path} renders for a signed-in user`, async ({ page }) => {
    await signIn(page);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  });
}
