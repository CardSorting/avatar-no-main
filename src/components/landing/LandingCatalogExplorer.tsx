"use client";

import { useMemo, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { CharacterCard } from "@/components/CharacterCard";
import type { BannerCharacter, CategoryMeta } from "@/lib/types";

type FilterMode = "all" | "live";
type SortKey = "stock_desc" | "stock_asc" | "name_asc";

/** OpenSea-style browse: search + category chips + sort + deep-linked filters. */
export function LandingCatalogExplorer({
  characters,
  categories,
}: {
  characters: BannerCharacter[];
  categories: CategoryMeta[];
}) {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [mode, setMode] = useState<FilterMode>("live");
  const [sort, setSort] = useState<SortKey>("stock_desc");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const fromUrl = searchParams.get("category");
    if (fromUrl) setCategory(fromUrl);
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = characters.filter((c) => {
      if (mode === "live" && c.exhausted) return false;
      if (category && c.category !== category) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.categoryLabel ?? c.category).toLowerCase().includes(q)
      );
    });

    list = [...list].sort((a, b) => {
      if (sort === "name_asc") return a.name.localeCompare(b.name);
      if (sort === "stock_asc") return a.remaining - b.remaining;
      return b.remaining - a.remaining;
    });

    return list;
  }, [characters, query, category, mode, sort]);

  const visible = expanded ? filtered : filtered.slice(0, 12);
  const collectionCategories = useMemo(() => {
    const all = categories.filter((c) => c.collection);
    const limit = 6;
    const top = all.slice(0, limit);
    if (category && !top.some((cat) => cat.id === category)) {
      const activeCat = all.find((cat) => cat.id === category);
      if (activeCat) {
        top.push(activeCat);
      }
    }
    return top;
  }, [categories, category]);

  const activeCategoryName = category
    ? categories.find((c) => c.id === category)?.name
    : null;

  return (
    <section id="catalog" className="scroll-mt-28 mt-14">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-neonSoft">Catalog</p>
          <h2 className="mt-2 text-xl font-semibold text-white">Browse sealed collections</h2>
          <p className="mt-2 text-sm text-gray-500">
            Filter by category or search by name. Each character ships a sealed booster case with limited print runs.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:max-w-md sm:flex-row">
          <label className="sr-only" htmlFor="catalog-search">
            Search collections
          </label>
          <input
            id="catalog-search"
            type="search"
            placeholder="Search characters…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full flex-1 rounded-xl border border-edge bg-ink/60 px-4 py-2.5 text-sm text-white placeholder:text-gray-600 focus:border-neon focus:outline-none"
          />
          <label className="sr-only" htmlFor="catalog-sort">
            Sort collections
          </label>
          <select
            id="catalog-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="rounded-xl border border-edge bg-ink/60 px-3 py-2.5 text-sm text-gray-200 focus:border-neon focus:outline-none"
          >
            <option value="stock_desc">Most stock</option>
            <option value="stock_asc">Low stock</option>
            <option value="name_asc">Name A–Z</option>
          </select>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterChip active={mode === "live"} onClick={() => setMode("live")}>
          In stock
        </FilterChip>
        <FilterChip active={mode === "all"} onClick={() => setMode("all")}>
          All collections
        </FilterChip>
        <span className="mx-1 hidden h-4 w-px bg-edge sm:inline" aria-hidden />
        <FilterChip active={category === null} onClick={() => setCategory(null)}>
          All categories
        </FilterChip>
      </div>

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {collectionCategories.map((cat) => (
          <FilterChip key={cat.id} active={category === cat.id} onClick={() => setCategory(cat.id)}>
            {cat.name}
          </FilterChip>
        ))}
      </div>

      {(query || category || mode !== "live") && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <p className="text-xs text-gray-600">
            {filtered.length.toLocaleString()} result{filtered.length === 1 ? "" : "s"}
            {activeCategoryName ? ` in ${activeCategoryName}` : ""}
            {query ? ` for “${query.trim()}”` : ""}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory(null);
              setMode("live");
            }}
            className="rounded-full border border-edge px-2.5 py-0.5 text-[11px] text-gray-400 transition hover:border-neon hover:text-white"
          >
            Clear all
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-edge bg-panel/40 px-6 py-12 text-center">
          <p className="text-sm text-gray-400">No collections match your filters.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory(null);
              setMode("all");
            }}
            className="mt-3 text-sm text-neonSoft hover:text-white"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {visible.map((c) => (
              <CharacterCard key={c.id} character={c} href={`/marketplace/characters/${c.id}`} />
            ))}
          </div>
          {filtered.length > 12 && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="rounded-xl border border-edge px-5 py-2.5 text-sm font-medium text-gray-300 transition hover:border-neon hover:text-white"
              >
                {expanded ? "Show fewer" : `Show all ${filtered.length.toLocaleString()} collections`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
        active
          ? "border-neon/50 bg-neon/15 text-white"
          : "border-edge bg-panel/50 text-gray-400 hover:border-edge hover:text-gray-200"
      }`}
    >
      {children}
    </button>
  );
}
