import Link from "@/components/Link";
import type { CategoryMeta } from "@/lib/types";

/** Category discovery grid — OpenSea collection category / Steam genre pattern. */
export function LandingCategoryShowcase({
  categories,
  liveByCategory,
}: {
  categories: CategoryMeta[];
  liveByCategory: Record<string, number>;
}) {
  const collectionCategories = categories.filter((c) => c.collection).slice(0, 4);
  if (collectionCategories.length === 0) return null;

  return (
    <div className="mt-10">
      <h3 className="mb-3 text-sm font-medium text-gray-400">Browse by world</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {collectionCategories.map((cat) => {
          const live = liveByCategory[cat.id] ?? 0;
          return (
            <Link
              key={cat.id}
              href={`/?category=${encodeURIComponent(cat.id)}#catalog`}
              className="group rounded-xl border border-edge bg-panel/60 p-4 transition hover:border-neon hover:bg-panel"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-white group-hover:text-neonSoft">{cat.name}</p>
                {live > 0 && (
                  <span className="shrink-0 rounded-full bg-neon/15 px-2 py-0.5 text-[10px] font-medium text-neonSoft">
                    {live} live
                  </span>
                )}
              </div>
              {cat.description && (
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-gray-500">{cat.description}</p>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
