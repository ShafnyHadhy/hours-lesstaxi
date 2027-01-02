export type DirectoryFilters = {
  search: string;
  status: "" | "active" | "inactive";
  page: number;
};

export const emptyDirectoryFilters: DirectoryFilters = {
  search: "",
  status: "",
  page: 1,
};

function statusFilter(value: unknown): DirectoryFilters["status"] {
  return value === "active" || value === "inactive" ? value : "";
}

function pageFilter(value: unknown) {
  const page =
    typeof value === "string" && /^[1-9][0-9]{0,4}$/.test(value)
      ? Number(value)
      : value;
  return typeof page === "number" &&
    Number.isInteger(page) &&
    page >= 1 &&
    page <= 10_000
    ? page
    : 1;
}

export function savedDirectory(
  state: unknown,
  owner: string,
): DirectoryFilters {
  if (!state || typeof state !== "object" || !("directory" in state))
    return emptyDirectoryFilters;
  const entry = state.directory;
  if (
    !entry ||
    typeof entry !== "object" ||
    !("owner" in entry) ||
    entry.owner !== owner ||
    !("filters" in entry) ||
    !entry.filters ||
    typeof entry.filters !== "object"
  )
    return emptyDirectoryFilters;
  const { search, status, page } = entry.filters as Partial<DirectoryFilters>;
  return {
    search: typeof search === "string" ? search.trim().slice(0, 120) : "",
    status: statusFilter(status),
    page: pageFilter(page),
  };
}

export function directoryFilters(
  params: URLSearchParams,
  state: unknown,
  owner: string,
): DirectoryFilters {
  if (state && typeof state === "object" && "directory" in state)
    return savedDirectory(state, owner);
  return {
    search: "",
    status: statusFilter(params.get("status")),
    page: pageFilter(params.get("page")),
  };
}

export function directoryLocation(filters: DirectoryFilters, owner: string) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.page > 1) params.set("page", String(filters.page));
  const query = params.toString();
  return {
    to: query ? `/employees?${query}` : "/employees",
    state: { directory: { owner, filters } },
  };
}
