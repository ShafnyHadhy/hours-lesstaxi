import { test, before, after } from "node:test";
import { strict as assert } from "node:assert";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createServer } from "vite";

let vite;
before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
});
after(async () => {
  await vite?.close();
});

const account = {
  id: "admin",
  fullName: "Asha Test",
  role: "ADMIN",
  email: "admin@example.test",
};

function render(component, props, entry = "/employees", setup = () => {}) {
  const client = new QueryClient();
  client.setQueryData(["session"], account);

  setup(client);
  try {
    return renderToStaticMarkup(
      h(
        QueryClientProvider,
        { client },
        h(MemoryRouter, { initialEntries: [entry] }, h(component, props)),
      ),
    );
  } finally {
    client.clear();
  }
}

test("account starts collapsed with a single explicit all-device action and no logout dialog", async () => {
  const { AccountMenu } = await vite.ssrLoadModule(
    "/src/components/account-menu.tsx",
  );
  const html = render(AccountMenu, { editing: false });
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /account-popover" hidden/);
  assert.match(html, /admin@example.test/);
  assert.equal(html.match(/Sign out on all devices/g)?.length, 1);
  assert.doesNotMatch(html, /<dialog| disabled=/);
  assert.match(render(AccountMenu, { editing: true }), /disabled=""/);
});

test("employee status exposes distinct text and styling hooks", async () => {
  const { EmployeeStatus } = await vite.ssrLoadModule(
    "/src/features/employees/identity.tsx",
  );
  assert.match(
    render(EmployeeStatus, { active: true }),
    /data-active="true">Active</,
  );
  assert.match(
    render(EmployeeStatus, { active: false }),
    /data-active="false">Inactive</,
  );
});

test("empty directory offers creation while a failed name search offers filter recovery", async () => {
  const { EmployeeList } = await vite.ssrLoadModule(
    "/src/features/employees/directory.tsx",
  );
  const { listEmployees } = await vite.ssrLoadModule(
    "/src/features/employees/api.ts",
  );
  function results(search) {
    const entry = {
      pathname: "/employees",
      state: {
        directory: {
          owner: account.id,
          filters: { search, status: "", page: 1 },
        },
      },
    };
    return render(EmployeeList, {}, entry, (client) =>
      client.setQueryData(listEmployees(search, "", 1).queryKey, {
        employees: [],
        pagination: { total: 0, totalPages: 0, page: 1, limit: 10 },
      }),
    );
  }
  assert.match(results(""), /No employees yet.*Add employee/);
  assert.match(results("absent"), /No matching employees.*Clear filters/);
});

test("the initial report picker renders a filled month before returning any employees", async () => {
  const { ReportsPage } = await vite.ssrLoadModule(
    "/src/features/reports/screen.tsx",
  );
  const { currentReportingMonth } = await vite.ssrLoadModule(
    "/src/features/reports/selection.ts",
  );
  const html = render(ReportsPage, {}, "/reports");
  assert.match(html, /Choose an employee/);
  assert.ok(html.includes(`value="${currentReportingMonth()}"`));
  assert.doesNotMatch(html, /report-summary/);
  assert.match(
    render(ReportsPage, {}, "/reports?month=2025-02"),
    /value="2025-02"/,
  );
});
