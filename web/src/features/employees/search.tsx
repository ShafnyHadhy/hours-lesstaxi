import { useEffect, useRef, useState, type Ref } from "react";
import { Search } from "lucide-react";
import { useLocation } from "react-router";

// Keep the draft out of the URL and the query cache until it settles.
export function useNameSearch(
  submitted: string,
  submit: (name: string) => void,
) {
  const { key } = useLocation();
  const [draft, setDraft] = useState(submitted);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    setDraft(submitted);
    return () => window.clearTimeout(timer.current);
  }, [submitted, key]);
  function commit(value: string) {
    window.clearTimeout(timer.current);
    setDraft(value.trim());
    if (value.trim() !== submitted) submit(value.trim());
  }
  function change(value: string) {
    window.clearTimeout(timer.current);
    setDraft(value);
    if (!value) commit("");
    else if (value.trim() !== submitted)
      timer.current = window.setTimeout(() => commit(value), 300);
  }
  return {
    draft,
    change,
    pending: draft.trim() !== submitted,
    commit: () => commit(draft),
  };
}

export function NameSearch({
  search,
  inputRef,
  label,
}: {
  search: ReturnType<typeof useNameSearch>;
  inputRef?: Ref<HTMLInputElement>;
  label?: string;
}) {
  return (
    <label className="name-search">
      <span className={label ? undefined : "sr-only"}>
        {label ?? "Search by name"}
      </span>
      <span className="search-box">
        <Search aria-hidden="true" />
        <input
          type="search"
          spellCheck={false}
          ref={inputRef}
          placeholder="Search by name…"
          maxLength={120}
          value={search.draft}
          onChange={(event) => search.change(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              search.commit();
            }
          }}
        />
      </span>
    </label>
  );
}
