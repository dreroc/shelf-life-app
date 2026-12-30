import { Clock, Globe, Heart, ScanEye, PenLine, Users } from "lucide-react";
import { Link } from "wouter";
import type { RecipeDTO } from "../../../shared/recipeTypes";

interface RecipeCardProps {
  recipe: RecipeDTO;
  index: number;
  featured?: boolean;
  collectionNames?: string[];
  onToggleFavorite?: (id: number) => void;
}

const SOURCE_META = {
  manual: { label: "OWN RECIPE", icon: PenLine, tone: "bg-[#FAF8F3] text-[#0D0D0D]" },
  web_search: { label: "WEB DOWNLOAD", icon: Globe, tone: "bg-[#0D0D0D] text-[#FAF8F3]" },
  url_import: { label: "URL IMPORT", icon: Globe, tone: "bg-[#0D0D0D] text-[#FAF8F3]" },
  cabinet_scan: { label: "CABINET SCAN", icon: ScanEye, tone: "bg-[#D9F94E] text-[#0D0D0D]" },
} as const;

export function RecipeCard({
  recipe,
  index,
  featured = false,
  collectionNames = [],
  onToggleFavorite,
}: RecipeCardProps) {
  const totalMin = recipe.prepMinutes + recipe.cookMinutes;
  const source = SOURCE_META[recipe.sourceType] ?? SOURCE_META.manual;
  const SourceIcon = source.icon;
  const catalogNum = String(index + 1).padStart(3, "0");

  return (
    <article
      className={`editorial-card group relative flex flex-col border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] ${
        featured ? "lg:col-span-2 lg:flex-row" : ""
      }`}
    >
      {/* Visual Plate */}
      <Link
        href={`/recipe/${recipe.id}`}
        className={`relative block overflow-hidden border-b-[1.5px] border-[#0D0D0D] bg-[#EAE6DC] ${
          featured
            ? "aspect-[4/3] lg:aspect-auto lg:w-[52%] lg:border-b-0 lg:border-r-[1.5px]"
            : "aspect-[4/4.3]"
        }`}
      >
        {recipe.imageUrl ? (
          <img
            src={recipe.imageUrl}
            alt={recipe.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          /* High-fashion typographic poster fallback when a recipe has no photo */
          <div className="relative flex h-full w-full flex-col justify-between bg-[#0D0D0D] p-6 text-[#F6F4EE]">
            <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#EAE6DC]/70">
              <span>PLATE {catalogNum}</span>
              <span>{recipe.cuisine || "ARCHIVE"}</span>
            </div>
            <div className="my-auto py-4">
              <div className="mb-3 h-[3px] w-14 bg-[#FF3B1F]" />
              <p className="font-editorial italic text-4xl leading-[1.02] text-[#FAF8F3] line-clamp-3">
                {recipe.title}
              </p>
            </div>
            <div className="flex items-center justify-between border-t border-[#FAF8F3]/20 pt-3 font-mono-tech text-[10px] uppercase tracking-widest text-[#D9F94E]">
              <span>{recipe.ingredients.length} INGREDIENTS</span>
              <span>{totalMin} MIN</span>
            </div>
          </div>
        )}

        {/* Top-left catalog + source strip */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
          <span className="border border-[#0D0D0D] bg-[#FAF8F3] px-2 py-0.5 font-mono-tech text-[10px] font-bold tracking-widest text-[#0D0D0D]">
            NO.{catalogNum}
          </span>
          <span
            className={`inline-flex items-center gap-1 border border-[#0D0D0D] px-2 py-0.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider ${source.tone}`}
          >
            <SourceIcon className="h-2.5 w-2.5" />
            {source.label}
          </span>
        </div>
      </Link>

      {/* Favorite button */}
      {onToggleFavorite && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleFavorite(recipe.id);
          }}
          aria-label={recipe.isFavorite ? "Remove from favorites" : "Add to favorites"}
          className={`absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center border-[1.5px] border-[#0D0D0D] transition-colors ${
            recipe.isFavorite
              ? "bg-[#FF3B1F] text-[#FAF8F3]"
              : "bg-[#FAF8F3]/95 text-[#0D0D0D] hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${recipe.isFavorite ? "fill-current" : ""}`} />
        </button>
      )}

      {/* Editorial Metadata Body */}
      <div
        className={`flex flex-1 flex-col justify-between p-5 ${
          featured ? "lg:p-7" : ""
        }`}
      >
        <div>
          {collectionNames.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {collectionNames.slice(0, 2).map((name) => (
                <span
                  key={name}
                  className="font-mono-tech text-[10px] font-semibold uppercase tracking-widest text-[#FF3B1F]"
                >
                  / {name}
                </span>
              ))}
            </div>
          )}

          <Link href={`/recipe/${recipe.id}`} className="block group/title">
            <h3
              className={`font-display font-bold leading-[1.08] text-[#0D0D0D] transition-colors group-hover/title:text-[#FF3B1F] ${
                featured ? "text-2xl sm:text-3xl" : "text-xl"
              }`}
            >
              {recipe.title}
            </h3>
            {recipe.subtitle && (
              <p className="mt-1 font-editorial italic text-lg leading-snug text-[#544F46]">
                {recipe.subtitle}
              </p>
            )}
          </Link>

          {recipe.description && (
            <p
              className={`mt-3 text-sm leading-relaxed text-[#4E4940] ${
                featured ? "line-clamp-3" : "line-clamp-2"
              }`}
            >
              {recipe.description}
            </p>
          )}
        </div>

        {/* Bottom Hairline Spec Bar */}
        <div className="mt-5 border-t border-[#0D0D0D]/20 pt-3">
          {recipe.tags.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {recipe.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="border border-[#0D0D0D]/25 bg-[#EAE6DC]/70 px-1.5 py-0.5 font-mono-tech text-[10px] uppercase tracking-wider text-[#0D0D0D]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between font-mono-tech text-[11px] font-medium uppercase tracking-wider text-[#0D0D0D]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-[#FF3B1F]" />
                {totalMin}M
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3 w-3 text-[#666157]" />
                {recipe.servings}
              </span>
              <span className="text-[#666157]">{recipe.difficulty}</span>
            </div>
            <Link
              href={`/recipe/${recipe.id}`}
              className="font-semibold text-[#0D0D0D] underline decoration-[#FF3B1F] decoration-2 underline-offset-4 hover:text-[#FF3B1F]"
            >
              OPEN →
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
