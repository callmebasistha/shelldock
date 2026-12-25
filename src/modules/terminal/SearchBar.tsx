import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { IconButton } from "../../app/ui/IconButton";

export type SearchDirection = "next" | "previous" | "incremental";

type Props = {
  onFind: (query: string, direction: SearchDirection) => void;
  onClose: () => void;
  resultIndex: number;
  resultCount: number;
};

export function SearchBar({ onFind, onClose, resultIndex, resultCount }: Props) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const hasQuery = query.length > 0;
  const resultLabel = !hasQuery
    ? ""
    : resultCount === 0
      ? "No matches"
      : resultIndex >= 0
        ? `${resultIndex + 1} / ${resultCount}`
        : `${resultCount} matches`;

  return (
    <div className="terminal-search" role="search">
      <Search size={13} strokeWidth={1.9} aria-hidden className="terminal-search-icon" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        placeholder="Find in scrollback"
        aria-label="Find in scrollback"
        spellCheck={false}
        onChange={(e) => {
          const value = e.target.value;
          setQuery(value);
          onFind(value, "incremental");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            onFind(query, e.shiftKey ? "previous" : "next");
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
      />
      <span className={`terminal-search-count${hasQuery && resultCount === 0 ? " empty" : ""}`}>
        {resultLabel}
      </span>
      <IconButton
        icon={ChevronUp}
        label="Previous match"
        variant="plain"
        onClick={() => onFind(query, "previous")}
      />
      <IconButton
        icon={ChevronDown}
        label="Next match"
        variant="plain"
        onClick={() => onFind(query, "next")}
      />
      <IconButton icon={X} label="Close search" variant="plain" onClick={onClose} />
    </div>
  );
}
