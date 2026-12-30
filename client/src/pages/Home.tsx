import {
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FolderPlus,
  Globe,
  Heart,
  Loader2,
  PenLine,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";
import type {
  InternetRecipeCandidate,
  RecipeSourceType,
} from "../../../shared/recipeTypes";
import { RecipeCard } from "../components/RecipeCard";
import { ShellHeader } from "../components/ShellHeader";
import { trpc } from "../lib/trpc";

const QUICK_WEB_PROMPTS = [
  "Spicy Vodka Rigatoni",
  "Crispy Tofu Rice Bowl",
  "Shakshuka",
  "Miso Butter Salmon",
  "Cacio e Pepe",
];

const SHELF_SWATCHES = ["#FF3B1F", "#0D0D0D", "#C85A17", "#2F6B3C", "#1D4ED8"];

export default function Home() {
  const utils = trpc.useUtils();

  // Omnibar & filter state
  const [query, setQuery] = useState("");
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | undefined>(
    undefined
  );
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<RecipeSourceType | "all">("all");

  // New shelf creator state
  const [showNewShelf, setShowNewShelf] = useState(false);
  const [newShelfName, setNewShelfName] = useState("");
  const [newShelfDesc, setNewShelfDesc] = useState("");
  const [newShelfColor, setNewShelfColor] = useState(SHELF_SWATCHES[0]);

  // Internet search & download tray state
  const [webTrayOpen, setWebTrayOpen] = useState(false);
  const [webResults, setWebResults] = useState<InternetRecipeCandidate[]>([]);
  const [lastWebQuery, setLastWebQuery] = useState("");
  const [expandedWebId, setExpandedWebId] = useState<string | null>(null);
  const [targetShelfByCandidate, setTargetShelfByCandidate] = useState<
    Record<string, number | "">
  >({});
  const [savedWebIds, setSavedWebIds] = useState<Record<string, number>>({});

  // Queries
  const collectionsQuery = trpc.collections.list.useQuery();
  const recipesQuery = trpc.recipes.list.useQuery({
    search: query.trim() && !/^https?:\/\//i.test(query.trim()) ? query.trim() : undefined,
    collectionId: selectedCollectionId,
    favoritesOnly: favoritesOnly || undefined,
    sourceType: sourceFilter === "all" ? undefined : sourceFilter,
  });

  // Mutations
  const toggleFavMutation = trpc.recipes.toggleFavorite.useMutation({
    onSuccess: () => {
      utils.recipes.list.invalidate();
    },
  });

  const createShelfMutation = trpc.collections.create.useMutation({
    onSuccess: (created) => {
      utils.collections.list.invalidate();
      setNewShelfName("");
      setNewShelfDesc("");
      setShowNewShelf(false);
      setSelectedCollectionId(created.id);
      setFavoritesOnly(false);
      toast.success(`Shelf "${created.name}" created.`);
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteShelfMutation = trpc.collections.delete.useMutation({
    onSuccess: (_, vars) => {
      utils.collections.list.invalidate();
      utils.recipes.list.invalidate();
      if (selectedCollectionId === vars.id) {
        setSelectedCollectionId(undefined);
      }
      toast.success("Shelf removed (recipes kept in All Shelves).");
    },
    onError: (err) => toast.error(err.message),
  });

  const webSearchMutation = trpc.internet.search.useMutation({
    onSuccess: (data, vars) => {
      setWebResults(data.results);
      setLastWebQuery(vars.query);
      setWebTrayOpen(true);
      if (data.results.length === 0) {
        toast.info("No recipes found for that query—try another dish or paste a direct URL.");
      } else {
        toast.success(
          data.mode === "url"
            ? `Extracted "${data.results[0].title}" from URL.`
            : `Found ${data.results.length} downloadable recipes from the web.`
        );
      }
    },
    onError: (err) => {
      toast.error(err.message || "Could not fetch recipes from the internet.");
    },
  });

  const saveRecipeMutation = trpc.recipes.create.useMutation({
    onSuccess: () => {
      utils.recipes.list.invalidate();
      utils.collections.list.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const collections = collectionsQuery.data ?? [];
  const recipes = recipesQuery.data ?? [];

  const collectionMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of collections) map.set(c.id, c.name);
    return map;
  }, [collections]);

  const isUrlInput = /^https?:\/\//i.test(query.trim());

  const handleTriggerWebDownload = (explicitQuery?: string) => {
    const q = (explicitQuery ?? query).trim();
    if (q.length < 2) {
      toast.info("Type a dish, ingredient, or paste a recipe URL first.");
      return;
    }
    if (explicitQuery) setQuery(explicitQuery);
    setWebTrayOpen(true);
    webSearchMutation.mutate({ query: q });
  };

  const handleSaveWebCandidate = async (candidate: InternetRecipeCandidate) => {
    const chosenShelf = targetShelfByCandidate[candidate.id];
    const collectionIds =
      typeof chosenShelf === "number"
        ? [chosenShelf]
        : selectedCollectionId
          ? [selectedCollectionId]
          : [];

    const created = await saveRecipeMutation.mutateAsync({
      title: candidate.title,
      subtitle: candidate.subtitle,
      description: candidate.description,
      imageUrl: candidate.imageUrl,
      sourceType: isUrlInput ? "url_import" : "web_search",
      sourceUrl: candidate.sourceUrl,
      sourceName: candidate.sourceName,
      prepMinutes: candidate.prepMinutes,
      cookMinutes: candidate.cookMinutes,
      servings: candidate.servings,
      difficulty: candidate.difficulty,
      cuisine: candidate.cuisine,
      tags: candidate.tags,
      ingredients: candidate.ingredients,
      steps: candidate.steps,
      notes: candidate.notes || null,
      collectionIds,
    });

    setSavedWebIds((prev) => ({ ...prev, [candidate.id]: created.id }));
    toast.success(`Saved "${created.title}" to your shelf.`);
  };

  const activeShelf = collections.find((c) => c.id === selectedCollectionId);

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#0D0D0D]">
      <ShellHeader />

      {/* GRAPHIC TYPOGRAPHIC HERO & INSTANT OMNIBAR */}
      <section className="border-b-[1.5px] border-[#0D0D0D] bg-[#F6F4EE]">
        <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 sm:py-11 lg:px-8">
          <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
            {/* Play-on-words Graphic Headline */}
            <div className="lg:col-span-7">
              <div className="mb-3 flex items-center gap-3 font-mono-tech text-[11px] font-semibold uppercase tracking-[0.2em] text-[#666157]">
                <span className="inline-block h-2 w-2 bg-[#FF3B1F]" />
                <span>ISSUE 01 — PANTRY ARCHIVE &amp; VISION</span>
              </div>

              <h1 className="leading-[0.9] tracking-[-0.04em]">
                <span className="font-display text-5xl font-bold uppercase sm:text-7xl lg:text-[84px]">
                  STOCK
                </span>{" "}
                <span className="font-display text-4xl font-bold text-[#FF3B1F] sm:text-6xl lg:text-7xl">
                  →
                </span>{" "}
                <span className="font-editorial italic text-6xl font-normal sm:text-8xl lg:text-[96px]">
                  stove.
                </span>
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#4E4940] sm:text-lg">
                Keep your recipe shelves sharp. Search the bar to filter your archive,{" "}
                <strong className="font-semibold text-[#0D0D0D]">
                  download any recipe off the internet
                </strong>{" "}
                instantly, or{" "}
                <Link
                  href="/scan"
                  className="font-semibold text-[#0D0D0D] underline decoration-[#FF3B1F] decoration-2 underline-offset-4 hover:text-[#FF3B1F]"
                >
                  point your camera at the cabinet
                </Link>{" "}
                to cook what is already on your shelf.
              </p>
            </div>

            {/* Quick Mode Callout Tiles */}
            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              <Link
                href="/scan"
                className="editorial-card group flex flex-col justify-between border-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] p-4 text-[#FAF8F3]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#D9F94E]">
                    CAMERA MODE
                  </span>
                  <Camera className="h-4 w-4 text-[#D9F94E]" />
                </div>
                <div className="mt-5">
                  <div className="font-display text-lg font-bold uppercase leading-tight">
                    Scan Your Cabinet
                  </div>
                  <div className="mt-1 font-editorial italic text-base text-[#EAE6DC]/80">
                    Snap a shelf, get matched recipes
                  </div>
                </div>
              </Link>

              <Link
                href="/new"
                className="editorial-card group flex flex-col justify-between border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-4 text-[#0D0D0D]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#FF3B1F]">
                    AUTHOR
                  </span>
                  <PenLine className="h-4 w-4 text-[#0D0D0D]" />
                </div>
                <div className="mt-5">
                  <div className="font-display text-lg font-bold uppercase leading-tight">
                    Enter Own Recipe
                  </div>
                  <div className="mt-1 font-editorial italic text-base text-[#544F46]">
                    Log house favorites &amp; notes
                  </div>
                </div>
              </Link>
            </div>
          </div>

          {/* INSTANT DUAL-MODE SEARCH & INTERNET DOWNLOAD BAR */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleTriggerWebDownload();
            }}
            className="mt-8"
          >
            <div className="flex flex-col border-[2px] border-[#0D0D0D] bg-[#FAF8F3] shadow-[5px_5px_0px_#0D0D0D] sm:flex-row">
              <div className="relative flex flex-1 items-center">
                <Search className="pointer-events-none ml-4 h-5 w-5 shrink-0 text-[#0D0D0D]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search your shelves, type any dish to download from the web, or paste a recipe URL..."
                  className="w-full bg-transparent px-3.5 py-4 text-sm font-medium text-[#0D0D0D] placeholder:text-[#787266] focus:outline-none sm:text-base"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="mr-2 p-1.5 text-[#666157] hover:text-[#0D0D0D]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={webSearchMutation.isPending}
                className="inline-flex items-center justify-center gap-2 border-t-[2px] border-[#0D0D0D] bg-[#FF3B1F] px-6 py-4 font-mono-tech text-xs font-bold uppercase tracking-widest text-[#FAF8F3] transition-colors hover:bg-[#0D0D0D] disabled:opacity-60 sm:border-l-[2px] sm:border-t-0"
              >
                {webSearchMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>PULLING FROM WEB...</span>
                  </>
                ) : isUrlInput ? (
                  <>
                    <Download className="h-4 w-4" />
                    <span>IMPORT URL</span>
                  </>
                ) : (
                  <>
                    <Globe className="h-4 w-4" />
                    <span>DOWNLOAD FROM WEB</span>
                  </>
                )}
              </button>
            </div>

            {/* Instant Craving Chips */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-widest text-[#666157]">
                INSTANT WEB PULL:
              </span>
              {QUICK_WEB_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleTriggerWebDownload(prompt)}
                  className="border border-[#0D0D0D]/30 bg-[#EAE6DC]/80 px-2.5 py-1 font-mono-tech text-[11px] text-[#0D0D0D] transition-colors hover:border-[#0D0D0D] hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                >
                  {prompt} ↗
                </button>
              ))}
            </div>
          </form>

          {/* INTERNET RECIPE DOWNLOAD TRAY */}
          {webTrayOpen && (
            <div className="mt-6 border-[2px] border-[#0D0D0D] bg-[#FAF8F3]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] px-4 py-3 text-[#FAF8F3]">
                <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold uppercase tracking-widest">
                  <Sparkles className="h-3.5 w-3.5 text-[#D9F94E]" />
                  <span>
                    INTERNET RESULTS{" "}
                    {lastWebQuery ? `FOR “${lastWebQuery}”` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setWebTrayOpen(false)}
                  className="inline-flex items-center gap-1 font-mono-tech text-[11px] uppercase tracking-wider text-[#EAE6DC] hover:text-[#FF3B1F]"
                >
                  CLOSE <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {webSearchMutation.isPending ? (
                <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                  <Loader2 className="h-7 w-7 animate-spin text-[#FF3B1F]" />
                  <p className="font-display text-lg font-bold uppercase">
                    Searching &amp; structuring recipes from the web...
                  </p>
                  <p className="font-mono-tech text-xs text-[#666157]">
                    Extracting ingredients, measurements, cook times &amp; steps
                  </p>
                </div>
              ) : webResults.length === 0 ? (
                <div className="px-6 py-10 text-center font-mono-tech text-xs uppercase text-[#666157]">
                  No matches returned. Try a different dish name or paste a direct recipe URL.
                </div>
              ) : (
                <div className="grid grid-cols-1 divide-y-[1.5px] divide-[#0D0D0D] md:grid-cols-2 md:divide-x-[1.5px] md:divide-y-0 lg:grid-cols-3">
                  {webResults.map((item) => {
                    const savedRecipeId = savedWebIds[item.id];
                    const isExpanded = expandedWebId === item.id;
                    const totalMin = item.prepMinutes + item.cookMinutes;

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between border-b-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-5 last:border-b-0 md:border-b-0"
                      >
                        <div>
                          <div className="mb-3 flex items-center justify-between gap-2 font-mono-tech text-[10px] uppercase tracking-widest text-[#666157]">
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#0D0D0D] hover:text-[#FF3B1F]"
                            >
                              {item.sourceName}
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                            <span>
                              {totalMin}M · {item.servings} SERV
                            </span>
                          </div>

                          {item.imageUrl && (
                            <div className="mb-3 aspect-[16/9] overflow-hidden border border-[#0D0D0D] bg-[#EAE6DC]">
                              <img
                                src={item.imageUrl}
                                alt={item.title}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          )}

                          <h3 className="font-display text-xl font-bold leading-tight text-[#0D0D0D]">
                            {item.title}
                          </h3>
                          {item.subtitle && (
                            <p className="mt-0.5 font-editorial italic text-base text-[#544F46]">
                              {item.subtitle}
                            </p>
                          )}
                          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#4E4940]">
                            {item.description}
                          </p>

                          <div className="mt-3 flex items-center justify-between border-y border-[#0D0D0D]/15 py-2 font-mono-tech text-[10px] uppercase tracking-wider text-[#666157]">
                            <span>{item.ingredients.length} INGREDIENTS</span>
                            <span>{item.steps.length} STEPS</span>
                            <span>{item.difficulty}</span>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedWebId(isExpanded ? null : item.id)
                            }
                            className="mt-2 inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#0D0D0D] hover:text-[#FF3B1F]"
                          >
                            {isExpanded ? (
                              <>
                                HIDE PREVIEW <ChevronUp className="h-3 w-3" />
                              </>
                            ) : (
                              <>
                                PREVIEW INGREDIENTS &amp; STEPS{" "}
                                <ChevronDown className="h-3 w-3" />
                              </>
                            )}
                          </button>

                          {isExpanded && (
                            <div className="mt-3 space-y-3 border border-[#0D0D0D]/20 bg-[#F6F4EE] p-3 text-xs">
                              <div>
                                <div className="mb-1 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                                  INGREDIENTS
                                </div>
                                <ul className="space-y-1 text-[#2A2824]">
                                  {item.ingredients.slice(0, 10).map((ing) => (
                                    <li key={ing.id}>
                                      <span className="font-mono-tech font-semibold">
                                        {[ing.amount, ing.unit].filter(Boolean).join(" ")}
                                      </span>{" "}
                                      {ing.item}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <div>
                                <div className="mb-1 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                                  METHOD
                                </div>
                                <ol className="space-y-1.5 text-[#2A2824]">
                                  {item.steps.slice(0, 5).map((st) => (
                                    <li key={st.id}>
                                      <span className="font-mono-tech font-bold">
                                        {String(st.stepNumber).padStart(2, "0")}.
                                      </span>{" "}
                                      {st.instruction}
                                    </li>
                                  ))}
                                </ol>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Shelf Picker + One-Click Save */}
                        <div className="mt-4 space-y-2 pt-2">
                          {savedRecipeId ? (
                            <Link
                              href={`/recipe/${savedRecipeId}`}
                              className="flex w-full items-center justify-center gap-2 border-[1.5px] border-[#0D0D0D] bg-[#D9F94E] px-3 py-2.5 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0D0D0D] hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                            >
                              <Check className="h-3.5 w-3.5" />
                              SAVED — OPEN RECIPE →
                            </Link>
                          ) : (
                            <div className="flex gap-2">
                              <select
                                aria-label="Choose shelf"
                                value={targetShelfByCandidate[item.id] ?? selectedCollectionId ?? ""}
                                onChange={(e) =>
                                  setTargetShelfByCandidate((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value ? Number(e.target.value) : "",
                                  }))
                                }
                                className="w-1/2 border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2 py-2 font-mono-tech text-[11px] text-[#0D0D0D] focus:outline-none"
                              >
                                <option value="">All Shelves</option>
                                {collections.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                disabled={saveRecipeMutation.isPending}
                                onClick={() => handleSaveWebCandidate(item)}
                                className="flex flex-1 items-center justify-center gap-1.5 border-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] px-3 py-2 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#FAF8F3] transition-colors hover:bg-[#FF3B1F]"
                              >
                                <Download className="h-3.5 w-3.5" />
                                SAVE TO SHELF
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* HORIZONTAL COLLECTION SHELF RAIL */}
      <section className="border-b-[1.5px] border-[#0D0D0D] bg-[#EAE6DC]/60">
        <div className="mx-auto max-w-[1400px] px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedCollectionId(undefined);
                  setFavoritesOnly(false);
                }}
                className={`shrink-0 border-[1.5px] border-[#0D0D0D] px-3.5 py-2 font-mono-tech text-xs font-semibold uppercase tracking-wider transition-all ${
                  !selectedCollectionId && !favoritesOnly
                    ? "bg-[#0D0D0D] text-[#FAF8F3] shadow-[3px_3px_0px_#FF3B1F]"
                    : "bg-[#FAF8F3] text-[#0D0D0D] hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                }`}
              >
                ALL SHELVES
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCollectionId(undefined);
                  setFavoritesOnly((f) => !f);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 border-[1.5px] border-[#0D0D0D] px-3.5 py-2 font-mono-tech text-xs font-semibold uppercase tracking-wider transition-all ${
                  favoritesOnly
                    ? "bg-[#FF3B1F] text-[#FAF8F3] shadow-[3px_3px_0px_#0D0D0D]"
                    : "bg-[#FAF8F3] text-[#0D0D0D] hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${favoritesOnly ? "fill-current" : ""}`} />
                FAVORITES
              </button>

              {collections.map((shelf) => {
                const isActive = selectedCollectionId === shelf.id;
                return (
                  <div key={shelf.id} className="group relative flex shrink-0 items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCollectionId(isActive ? undefined : shelf.id);
                        setFavoritesOnly(false);
                      }}
                      className={`inline-flex items-center gap-2 border-[1.5px] border-[#0D0D0D] px-3.5 py-2 font-mono-tech text-xs font-semibold uppercase tracking-wider transition-all ${
                        isActive
                          ? "bg-[#0D0D0D] text-[#FAF8F3] shadow-[3px_3px_0px_#FF3B1F]"
                          : "bg-[#FAF8F3] text-[#0D0D0D] hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                      }`}
                    >
                      <span
                        className="inline-block h-2 w-2 shrink-0"
                        style={{ backgroundColor: shelf.accentColor }}
                      />
                      <span>{shelf.name}</span>
                      <span className="opacity-60">[{shelf.recipeCount}]</span>
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowNewShelf((s) => !s)}
              className="inline-flex shrink-0 items-center gap-1.5 border-[1.5px] border-dashed border-[#0D0D0D] bg-transparent px-3 py-2 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#0D0D0D] hover:border-solid hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              NEW SHELF
            </button>
          </div>

          {/* Inline New Shelf Creator */}
          {showNewShelf && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newShelfName.trim()) return;
                createShelfMutation.mutate({
                  name: newShelfName.trim(),
                  description: newShelfDesc.trim() || undefined,
                  accentColor: newShelfColor,
                });
              }}
              className="mt-4 grid grid-cols-1 gap-3 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-4 sm:grid-cols-12"
            >
              <div className="sm:col-span-4">
                <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#666157]">
                  SHELF NAME
                </label>
                <input
                  type="text"
                  required
                  value={newShelfName}
                  onChange={(e) => setNewShelfName(e.target.value)}
                  placeholder="e.g. Late Night Pasta"
                  className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-3 py-2 text-sm focus:outline-none"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#666157]">
                  SHORT DESCRIPTION
                </label>
                <input
                  type="text"
                  value={newShelfDesc}
                  onChange={(e) => setNewShelfDesc(e.target.value)}
                  placeholder="Optional shelf note..."
                  className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-3 py-2 text-sm focus:outline-none"
                />
              </div>
              <div className="flex items-end justify-between gap-2 sm:col-span-3">
                <div className="flex items-center gap-1.5 pb-2">
                  {SHELF_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewShelfColor(hex)}
                      aria-label={`Accent ${hex}`}
                      className={`h-5 w-5 border border-[#0D0D0D] ${
                        newShelfColor === hex ? "ring-2 ring-[#0D0D0D] ring-offset-1" : ""
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={createShelfMutation.isPending}
                  className="border-[1.5px] border-[#0D0D0D] bg-[#FF3B1F] px-4 py-2 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#FAF8F3] hover:bg-[#0D0D0D]"
                >
                  {createShelfMutation.isPending ? "ADDING..." : "ADD"}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* MAIN ARCHIVE GALLERY */}
      <main className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        {/* Active Shelf Header + Source Filter Bar */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#0D0D0D]/20 pb-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="font-display text-2xl font-bold uppercase sm:text-3xl">
                {activeShelf
                  ? activeShelf.name
                  : favoritesOnly
                    ? "Favorite Plates"
                    : "All Saved Recipes"}
              </h2>
              <span className="border border-[#0D0D0D] bg-[#EAE6DC] px-2 py-0.5 font-mono-tech text-xs font-bold">
                {recipes.length}
              </span>
              {activeShelf && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete shelf "${activeShelf.name}"? Recipes inside will remain in All Shelves.`
                      )
                    ) {
                      deleteShelfMutation.mutate({ id: activeShelf.id });
                    }
                  }}
                  title="Delete this shelf"
                  className="p-1 text-[#666157] hover:text-[#CC1F0F]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            {activeShelf?.description && (
              <p className="mt-1 font-editorial italic text-lg text-[#544F46]">
                {activeShelf.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: "all", label: "ALL SOURCES" },
                { value: "manual", label: "OWN RECIPES" },
                { value: "web_search", label: "WEB DOWNLOADS" },
                { value: "url_import", label: "URL IMPORTS" },
                { value: "cabinet_scan", label: "CABINET SCANS" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setSourceFilter(opt.value)}
                className={`border px-2.5 py-1 font-mono-tech text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                  sourceFilter === opt.value
                    ? "border-[#0D0D0D] bg-[#0D0D0D] text-[#FAF8F3]"
                    : "border-[#0D0D0D]/30 bg-transparent text-[#544F46] hover:border-[#0D0D0D] hover:text-[#0D0D0D]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Recipe Grid */}
        {recipesQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-[420px] animate-pulse border-[1.5px] border-[#0D0D0D]/20 bg-[#EAE6DC]"
              />
            ))}
          </div>
        ) : recipes.length === 0 ? (
          <div className="bg-blueprint-grid flex flex-col items-center justify-center border-[1.5px] border-[#0D0D0D] px-6 py-16 text-center">
            <p className="font-display text-2xl font-bold uppercase">
              Nothing on this shelf yet.
            </p>
            <p className="mt-2 max-w-md font-editorial italic text-xl text-[#544F46]">
              {query.trim()
                ? `No saved recipes matched "${query.trim()}". Want to pull it straight off the internet?`
                : "Scan your cabinet, download a recipe from the web, or author your own."}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {query.trim() && (
                <button
                  type="button"
                  onClick={() => handleTriggerWebDownload()}
                  className="inline-flex items-center gap-2 border-[1.5px] border-[#0D0D0D] bg-[#FF3B1F] px-5 py-2.5 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#FAF8F3] hover:bg-[#0D0D0D]"
                >
                  <Globe className="h-4 w-4" />
                  DOWNLOAD “{query.trim()}” FROM WEB
                </button>
              )}
              <Link
                href="/scan"
                className="inline-flex items-center gap-2 border-[1.5px] border-[#0D0D0D] bg-[#D9F94E] px-5 py-2.5 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0D0D0D]"
              >
                <Camera className="h-4 w-4" />
                SCAN CABINET
              </Link>
              <Link
                href="/new"
                className="inline-flex items-center gap-2 border-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] px-5 py-2.5 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#FAF8F3]"
              >
                <Plus className="h-4 w-4" />
                ENTER OWN RECIPE
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {recipes.map((recipe, idx) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                index={idx}
                featured={idx === 0 && recipes.length >= 3 && !query.trim()}
                collectionNames={recipe.collectionIds
                  .map((cid) => collectionMap.get(cid))
                  .filter((n): n is string => Boolean(n))}
                onToggleFavorite={(id) => toggleFavMutation.mutate({ id })}
              />
            ))}
          </div>
        )}
      </main>

      {/* Editorial Footer Strip */}
      <footer className="mt-12 border-t-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] text-[#FAF8F3]">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-4 py-6 font-mono-tech text-[11px] uppercase tracking-widest sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-6 bg-[#FF3B1F]" />
            <span>SHELF LIFE — DON&apos;T LET GOOD STOCK DIE ON THE SHELF.</span>
          </div>
          <div className="flex items-center gap-4 text-[#EAE6DC]/70">
            <Link href="/scan" className="hover:text-[#D9F94E]">
              CABINET VISION
            </Link>
            <Link href="/new" className="hover:text-[#FF3B1F]">
              AUTHOR RECIPE
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
