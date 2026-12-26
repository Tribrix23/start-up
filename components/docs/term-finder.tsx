"use client";
import { useId, useState } from "react";
import { MagnifyingGlass, X, ArrowDown } from "@phosphor-icons/react";
import s from "./resource-guide.module.css";

export function TermFinder({ terms }: { terms: { id: string; name: string }[] }) {
  const [query, setQuery] = useState("");
  const id = useId();
  const search = query.trim().toLowerCase();
  const found = search ? terms.filter((t) => t.name.toLowerCase().includes(search)) : [];
  return (
    <div className={s.finder} role="search" aria-label="Glossary">
      <div className={s.input}>
        <MagnifyingGlass size={18} aria-hidden />
        <input
          id={id}
          type="search"
          aria-label="Find a term"
          value={query}
          placeholder="Find a term, like shard or cursor"
          autoComplete="off"
          onChange={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQuery("");
            if (e.key === "Enter" && found.length === 1) document.getElementById(id + "-match")?.click();
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              document.getElementById(id)?.focus();
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div role="status" className={s.resultCount}>
        {search
          ? found.length
            ? found.length + (found.length === 1 ? " match" : " matches")
            : "No matches. Try a shorter term or browse below."
          : ""}
      </div>
      {!!found.length && (
        <div className={s.matches}>
          {found.map((t) => (
            <a key={t.id} id={found.length === 1 ? id + "-match" : undefined} href={"#" + t.id}>
              {t.name}
              <ArrowDown size={13} aria-hidden />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
