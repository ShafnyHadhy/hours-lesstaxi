import { deepStrictEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import {
  directoryFilters,
  directoryLocation,
  emptyDirectoryFilters,
  savedDirectory,
} from "./directory-filters.ts";

test("page two survives history and profile round trips without putting the name in the URL", () => {
  const filters = {
    search: "Fictional Name",
    status: "active",
    page: 2,
  };
  const { to, state } = directoryLocation(filters, "admin-one");
  equal(to, "/employees?status=active&page=2");
  const roundTrip = structuredClone(state);
  deepStrictEqual(savedDirectory(roundTrip, "admin-one"), filters);
  deepStrictEqual(
    directoryFilters(
      new URL(to, "http://localhost").searchParams,
      roundTrip,
      "admin-one",
    ),
    filters,
  );
});

test("another account cannot restore either the name or filters from stale history", () => {
  const { state } = directoryLocation(
    { search: "Fictional Name", status: "inactive", page: 2 },
    "admin-one",
  );
  const params = new URLSearchParams("status=inactive&page=2");
  deepStrictEqual(
    directoryFilters(params, state, "admin-two"),
    emptyDirectoryFilters,
  );
  deepStrictEqual(savedDirectory(state, "admin-two"), emptyDirectoryFilters);
});

test("direct directory visits accept only bounded page and supported status", () => {
  deepStrictEqual(
    directoryFilters(
      new URLSearchParams("page=2&status=active&search=ignored"),
      null,
      "admin-one",
    ),
    { search: "", status: "active", page: 2 },
  );
  for (const page of ["0", "01", "10001", "1e3", "2.5"]) {
    deepStrictEqual(
      directoryFilters(
        new URLSearchParams({ page, status: "invalid" }),
        null,
        "admin-one",
      ),
      emptyDirectoryFilters,
    );
  }
});
