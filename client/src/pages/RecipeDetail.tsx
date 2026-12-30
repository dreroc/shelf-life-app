import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChefHat,
  Clock,
  FolderOpen,
  Heart,
  Minus,
  Pause,
  PenLine,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Link, useLocation, useParams } from "wouter";
import { scaleIngredientAmount } from "../../../shared/recipeTypes";
import { ShellHeader } from "../components/ShellHeader";
import { trpc } from "../lib/trpc";
import NotFound from "./NotFound";

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function RecipeDetail() {
  const params = useParams<{ id: string }>();
  const recipeId = Number(params.id);
  const validId = Number.isInteger(recipeId) && recipeId > 0;
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  const recipeQuery = trpc.recipes.getById.useQuery(
    { id: recipeId },
    { enabled: validId, retry: false }
  );
  const collectionsQuery = trpc.collections.list.useQuery();

  const [targetServings, setTargetServings] = useState<number | null>(null);
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [shelfMenuOpen, setShelfMenuOpen] = useState(false);

  // Cook mode state
  const [cookMode, setCookMode] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [showCookIngredients, setShowCookIngredients] = useState(false);

  // Active countdown timer state (stepId -> remaining seconds)
  const [timerStepId, setTimerStepId] = useState<string | null>(null);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning || timerSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          toast.success("Kitchen timer finished!");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerSecondsLeft]);

  const toggleFavMutation = trpc.recipes.toggleFavorite.useMutation({
    onSuccess: () => {
      utils.recipes.getById.invalidate({ id: recipeId });
      utils.recipes.list.invalidate();
    },
  });

  const setCollectionsMutation = trpc.recipes.setCollections.useMutation({
    onSuccess: () => {
      utils.recipes.getById.invalidate({ id: recipeId });
      utils.recipes.list.invalidate();
      utils.collections.list.invalidate();
      toast.success("Updated recipe shelves.");
    },
  });

  const deleteMutation = trpc.recipes.delete.useMutation({
    onSuccess: () => {
      utils.recipes.list.invalidate();
      utils.collections.list.invalidate();
      toast.success("Recipe deleted.");
      navigate("/");
    },
    onError: (err) => toast.error(err.message),
  });

  const recipe = recipeQuery.data;
  const collections = collectionsQuery.data ?? [];

  const effectiveServings = targetServings ?? recipe?.servings ?? 2;
  const multiplier = useMemo(() => {
    if (!recipe || recipe.servings <= 0) return 1;
    return effectiveServings / recipe.servings;
  }, [recipe, effectiveServings]);

  // Keyboard shortcuts inside Cook Mode
  useEffect(() => {
    if (!cookMode || !recipe) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCookMode(false);
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        setActiveStepIdx((i) => Math.min(recipe.steps.length - 1, i + 1));
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cookMode, recipe]);

  if (!validId) return <NotFound />;

  if (recipeQuery.isLoading) {
    return (
      <div className="min-h-screen bg-[#F6F4EE]">
        <ShellHeader />
        <div className="mx-auto max-w-[1200px] px-4 py-16">
          <div className="h-96 animate-pulse border-[1.5px] border-[#0D0D0D]/20 bg-[#EAE6DC]" />
        </div>
      </div>
    );
  }

  if (recipeQuery.isError && recipeQuery.error.data?.code === "NOT_FOUND") {
    return <NotFound />;
  }

  if (!recipe) {
    return (
      <div className="min-h-screen bg-[#F6F4EE]">
        <ShellHeader />
        <div className="mx-auto max-w-[1200px] px-4 py-16 text-center">
          <p className="font-display text-xl font-bold uppercase">
            Could not load this recipe.
          </p>
          <button
            type="button"
            onClick={() => recipeQuery.refetch()}
            className="mt-4 border-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] px-5 py-2 font-mono-tech text-xs font-bold uppercase text-[#FAF8F3]"
          >
            RETRY
          </button>
        </div>
      </div>
    );
  }

  const totalMin = recipe.prepMinutes + recipe.cookMinutes;
  const checkedCount = recipe.ingredients.filter((i) => checkedIds[i.id]).length;

  const startStepTimer = (stepId: string, minutes: number) => {
    setTimerStepId(stepId);
    setTimerSecondsLeft(minutes * 60);
    setTimerRunning(true);
  };

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#0D0D0D]">
      <ShellHeader />

      {/* FULL-SCREEN DISTRACTION-FREE COOK MODE OVERLAY */}
      {cookMode && recipe.steps[activeStepIdx] && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#0D0D0D] text-[#FAF8F3]">
          <div className="flex items-center justify-between border-b border-[#FAF8F3]/15 px-5 py-4">
            <div>
              <div className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.2em] text-[#D9F94E]">
                COOK MODE — STEP {String(activeStepIdx + 1).padStart(2, "0")} /{" "}
                {String(recipe.steps.length).padStart(2, "0")}
              </div>
              <div className="font-display text-lg font-bold uppercase">
                {recipe.title}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCookIngredients((v) => !v)}
                className="border border-[#FAF8F3]/30 px-3 py-2 font-mono-tech text-[11px] font-bold uppercase tracking-wider hover:border-[#D9F94E] hover:text-[#D9F94E]"
              >
                {showCookIngredients ? "HIDE INGREDIENTS" : "INGREDIENTS"}
              </button>
              <button
                type="button"
                onClick={() => setCookMode(false)}
                className="inline-flex items-center gap-1 border border-[#FF3B1F] bg-[#FF3B1F] px-3 py-2 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#FAF8F3]"
              >
                EXIT <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-1 overflow-hidden">
            {/* Active Step Canvas */}
            <div className="flex flex-1 flex-col justify-center overflow-y-auto px-6 py-10 sm:px-14 lg:px-24">
              <div className="font-mono-tech text-7xl font-bold leading-none text-[#FF3B1F] sm:text-8xl">
                {String(activeStepIdx + 1).padStart(2, "0")}
              </div>
              {recipe.steps[activeStepIdx].title && (
                <h2 className="mt-4 font-display text-2xl font-bold uppercase tracking-tight text-[#D9F94E] sm:text-4xl">
                  {recipe.steps[activeStepIdx].title}
                </h2>
              )}
              <p className="mt-5 max-w-3xl font-editorial text-3xl leading-snug text-[#FAF8F3] sm:text-5xl">
                {recipe.steps[activeStepIdx].instruction}
              </p>

              {/* Built-in Step Timer inside Cook Mode */}
              {recipe.steps[activeStepIdx].timerMinutes && (
                <div className="mt-8 flex items-center gap-3">
                  {timerStepId === recipe.steps[activeStepIdx].id ? (
                    <>
                      <span className="border border-[#D9F94E] bg-[#D9F94E]/15 px-4 py-2 font-mono-tech text-2xl font-bold text-[#D9F94E]">
                        {formatSeconds(timerSecondsLeft)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTimerRunning((r) => !r)}
                        className="border border-[#FAF8F3]/40 p-3 hover:border-[#FAF8F3]"
                      >
                        {timerRunning ? (
                          <Pause className="h-4 w-4" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          startStepTimer(
                            recipe.steps[activeStepIdx].id,
                            recipe.steps[activeStepIdx].timerMinutes!
                          )
                        }
                        className="border border-[#FAF8F3]/40 p-3 hover:border-[#FAF8F3]"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        startStepTimer(
                          recipe.steps[activeStepIdx].id,
                          recipe.steps[activeStepIdx].timerMinutes!
                        )
                      }
                      className="inline-flex items-center gap-2 border border-[#D9F94E] px-4 py-2.5 font-mono-tech text-xs font-bold uppercase tracking-widest text-[#D9F94E] hover:bg-[#D9F94E] hover:text-[#0D0D0D]"
                    >
                      <Timer className="h-4 w-4" />
                      START {recipe.steps[activeStepIdx].timerMinutes} MIN TIMER
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Optional Side Ingredient Drawer */}
            {showCookIngredients && (
              <aside className="w-80 shrink-0 overflow-y-auto border-l border-[#FAF8F3]/15 bg-[#161513] p-6">
                <div className="mb-3 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#D9F94E]">
                  SCALED FOR {effectiveServings} SERVINGS
                </div>
                <ul className="space-y-2.5 text-sm">
                  {recipe.ingredients.map((ing) => (
                    <li
                      key={ing.id}
                      onClick={() =>
                        setCheckedIds((prev) => ({ ...prev, [ing.id]: !prev[ing.id] }))
                      }
                      className={`cursor-pointer leading-snug ${
                        checkedIds[ing.id]
                          ? "line-through opacity-40"
                          : "text-[#FAF8F3]"
                      }`}
                    >
                      <span className="font-mono-tech text-xs font-bold text-[#D9F94E]">
                        {[
                          scaleIngredientAmount(ing.amount, multiplier),
                          ing.unit,
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      </span>{" "}
                      {ing.item}
                    </li>
                  ))}
                </ul>
              </aside>
            )}
          </div>

          {/* Bottom Step Navigation */}
          <div className="grid grid-cols-2 border-t border-[#FAF8F3]/15">
            <button
              type="button"
              disabled={activeStepIdx === 0}
              onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
              className="border-r border-[#FAF8F3]/15 py-5 font-mono-tech text-sm font-bold uppercase tracking-widest hover:bg-[#FAF8F3]/10 disabled:opacity-25"
            >
              ← PREVIOUS STEP
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeStepIdx < recipe.steps.length - 1) {
                  setActiveStepIdx((i) => i + 1);
                } else {
                  setCookMode(false);
                  toast.success("Dish complete! Enjoy.");
                }
              }}
              className="bg-[#FF3B1F] py-5 font-mono-tech text-sm font-bold uppercase tracking-widest text-[#FAF8F3] hover:bg-[#D9F94E] hover:text-[#0D0D0D]"
            >
              {activeStepIdx < recipe.steps.length - 1
                ? "NEXT STEP →"
                : "FINISH COOKING ✓"}
            </button>
          </div>
        </div>
      )}

      {/* MAIN EDITORIAL RECIPE SHEET */}
      <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
        {/* Top Breadcrumb & Action Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#666157] hover:text-[#FF3B1F]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            ALL SHELVES
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveStepIdx(0);
                setCookMode(true);
              }}
              className="inline-flex items-center gap-2 border-[1.5px] border-[#0D0D0D] bg-[#FF3B1F] px-4 py-2 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#FAF8F3] shadow-[3px_3px_0px_#0D0D0D] hover:bg-[#0D0D0D]"
            >
              <ChefHat className="h-4 w-4" />
              COOK MODE
            </button>

            <button
              type="button"
              onClick={() => toggleFavMutation.mutate({ id: recipe.id })}
              className={`inline-flex items-center gap-1.5 border-[1.5px] border-[#0D0D0D] px-3 py-2 font-mono-tech text-xs font-bold uppercase ${
                recipe.isFavorite
                  ? "bg-[#0D0D0D] text-[#FF3B1F]"
                  : "bg-[#FAF8F3] text-[#0D0D0D] hover:bg-[#EAE6DC]"
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${recipe.isFavorite ? "fill-current" : ""}`} />
            </button>

            {/* Shelf Assignment Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShelfMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] px-3 py-2 font-mono-tech text-xs font-bold uppercase hover:bg-[#EAE6DC]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                SHELVES ({recipe.collectionIds.length})
              </button>
              {shelfMenuOpen && (
                <div className="absolute right-0 z-30 mt-1.5 w-56 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-2 shadow-[4px_4px_0px_#0D0D0D]">
                  <div className="mb-1.5 px-2 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#666157]">
                    ASSIGN TO SHELVES
                  </div>
                  {collections.map((c) => {
                    const active = recipe.collectionIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? recipe.collectionIds.filter((id) => id !== c.id)
                            : [...recipe.collectionIds, c.id];
                          setCollectionsMutation.mutate({
                            recipeId: recipe.id,
                            collectionIds: next,
                          });
                        }}
                        className="flex w-full items-center justify-between px-2 py-1.5 text-left font-mono-tech text-xs hover:bg-[#EAE6DC]"
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="h-2 w-2"
                            style={{ backgroundColor: c.accentColor }}
                          />
                          {c.name}
                        </span>
                        {active && <Check className="h-3.5 w-3.5 text-[#FF3B1F]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <Link
              href={`/recipe/${recipe.id}/edit`}
              className="inline-flex items-center gap-1.5 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] px-3 py-2 font-mono-tech text-xs font-bold uppercase hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
            >
              <PenLine className="h-3.5 w-3.5" />
              EDIT
            </Link>

            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Delete "${recipe.title}" permanently?`)) {
                  deleteMutation.mutate({ id: recipe.id });
                }
              }}
              aria-label="Delete recipe"
              className="inline-flex items-center border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] px-3 py-2 text-[#666157] hover:border-[#CC1F0F] hover:bg-[#CC1F0F] hover:text-[#FAF8F3]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Broadsheet Hero Plate */}
        <section className="grid grid-cols-1 border-[2px] border-[#0D0D0D] bg-[#FAF8F3] lg:grid-cols-12">
          <div className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-7">
            <div>
              <div className="mb-4 flex flex-wrap items-center gap-2 font-mono-tech text-[11px] font-semibold uppercase tracking-widest">
                <span className="border border-[#0D0D0D] bg-[#D9F94E] px-2 py-0.5 text-[#0D0D0D]">
                  PLATE #{String(recipe.id).padStart(3, "0")}
                </span>
                {recipe.cuisine && (
                  <span className="text-[#666157]">/ {recipe.cuisine}</span>
                )}
                {recipe.sourceUrl ? (
                  <a
                    href={recipe.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#FF3B1F] hover:underline"
                  >
                    SOURCE: {recipe.sourceName || "WEB"}
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                ) : (
                  recipe.sourceName && (
                    <span className="text-[#666157]">· {recipe.sourceName}</span>
                  )
                )}
              </div>

              <h1 className="font-display text-4xl font-bold leading-[1.02] text-[#0D0D0D] sm:text-6xl">
                {recipe.title}
              </h1>

              {recipe.subtitle && (
                <p className="mt-3 font-editorial italic text-2xl text-[#544F46] sm:text-3xl">
                  {recipe.subtitle}
                </p>
              )}

              {recipe.description && (
                <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#3A362E]">
                  {recipe.description}
                </p>
              )}

              {recipe.tags.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {recipe.tags.map((tag) => (
                    <span
                      key={tag}
                      className="border border-[#0D0D0D]/30 bg-[#EAE6DC] px-2.5 py-0.5 font-mono-tech text-[11px] uppercase tracking-wider"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Specs Grid */}
            <div className="mt-8 grid grid-cols-4 border-t-[1.5px] border-[#0D0D0D] pt-5 font-mono-tech">
              <div>
                <div className="text-[10px] uppercase tracking-widest text-[#666157]">
                  PREP
                </div>
                <div className="mt-1 text-lg font-bold">{recipe.prepMinutes}M</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-widest text-[#666157]">
                  COOK
                </div>
                <div className="mt-1 text-lg font-bold">{recipe.cookMinutes}M</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-widest text-[#666157]">
                  TOTAL
                </div>
                <div className="mt-1 text-lg font-bold text-[#FF3B1F]">
                  {totalMin}M
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-widest text-[#666157]">
                  LEVEL
                </div>
                <div className="mt-1 text-lg font-bold uppercase">
                  {recipe.difficulty}
                </div>
              </div>
            </div>
          </div>

          <div className="relative min-h-[280px] border-t-[2px] border-[#0D0D0D] bg-[#0D0D0D] lg:col-span-5 lg:border-l-[2px] lg:border-t-0">
            {recipe.imageUrl ? (
              <img
                src={recipe.imageUrl}
                alt={recipe.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full flex-col justify-between p-8 text-[#FAF8F3]">
                <span className="font-mono-tech text-xs uppercase tracking-widest text-[#D9F94E]">
                  SHELF LIFE ARCHIVE
                </span>
                <div>
                  <div className="mb-4 h-[4px] w-16 bg-[#FF3B1F]" />
                  <p className="font-editorial italic text-5xl leading-none">
                    {recipe.title}
                  </p>
                </div>
                <div className="font-mono-tech text-xs uppercase tracking-widest text-[#EAE6DC]/60">
                  {recipe.ingredients.length} INGREDIENTS · {recipe.steps.length} STEPS
                </div>
              </div>
            )}
          </div>
        </section>

        {/* TWO-COLUMN INGREDIENTS + METHOD */}
        <section className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* LEFT: INGREDIENTS WITH LIVE SERVING SCALER */}
          <div className="lg:col-span-5">
            <div className="sticky top-20 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-6">
              <div className="flex items-center justify-between border-b-[1.5px] border-[#0D0D0D] pb-4">
                <div>
                  <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                    MISE EN PLACE
                  </span>
                  <h2 className="font-display text-2xl font-bold uppercase">
                    Ingredients
                  </h2>
                </div>
                <span className="font-mono-tech text-xs font-semibold text-[#666157]">
                  {checkedCount}/{recipe.ingredients.length}
                </span>
              </div>

              {/* Serving Size Scaler */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border border-[#0D0D0D]/20 bg-[#EAE6DC]/70 p-3">
                <span className="font-mono-tech text-[11px] font-bold uppercase tracking-wider">
                  SERVINGS
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setTargetServings(Math.max(1, effectiveServings - 1))
                    }
                    aria-label="Decrease servings"
                    className="flex h-7 w-7 items-center justify-center border border-[#0D0D0D] bg-[#FAF8F3] hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[2.2rem] text-center font-mono-tech text-base font-bold">
                    {effectiveServings}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setTargetServings(Math.min(48, effectiveServings + 1))
                    }
                    aria-label="Increase servings"
                    className="flex h-7 w-7 items-center justify-center border border-[#0D0D0D] bg-[#FAF8F3] hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  {effectiveServings !== recipe.servings && (
                    <button
                      type="button"
                      onClick={() => setTargetServings(recipe.servings)}
                      className="ml-1 font-mono-tech text-[10px] font-bold uppercase text-[#FF3B1F] underline"
                    >
                      RESET
                    </button>
                  )}
                </div>
              </div>

              {/* Interactive Checklist */}
              <ul className="mt-5 divide-y divide-[#0D0D0D]/15">
                {recipe.ingredients.map((ing) => {
                  const checked = Boolean(checkedIds[ing.id]);
                  const scaledQty = scaleIngredientAmount(ing.amount, multiplier);
                  return (
                    <li key={ing.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setCheckedIds((prev) => ({ ...prev, [ing.id]: !checked }))
                        }
                        className="flex w-full items-start gap-3 py-3 text-left transition-opacity"
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border-[1.5px] border-[#0D0D0D] ${
                            checked ? "bg-[#0D0D0D] text-[#D9F94E]" : "bg-[#FAF8F3]"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <span
                          className={`text-sm leading-snug ${
                            checked ? "text-[#787266] line-through" : "text-[#0D0D0D]"
                          }`}
                        >
                          {(scaledQty || ing.unit) && (
                            <span className="mr-1.5 font-mono-tech text-xs font-bold text-[#FF3B1F]">
                              {[scaledQty, ing.unit].filter(Boolean).join(" ")}
                            </span>
                          )}
                          <span className="font-medium">{ing.item}</span>
                          {ing.note && (
                            <span className="text-[#666157]">, {ing.note}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* RIGHT: NUMBERED METHOD STEPS */}
          <div className="space-y-6 lg:col-span-7">
            <div className="border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-6 sm:p-8">
              <div className="mb-6 flex items-center justify-between border-b-[1.5px] border-[#0D0D0D] pb-4">
                <div>
                  <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                    EXECUTION
                  </span>
                  <h2 className="font-display text-2xl font-bold uppercase">
                    Method ({recipe.steps.length} Steps)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveStepIdx(0);
                    setCookMode(true);
                  }}
                  className="font-mono-tech text-xs font-bold uppercase tracking-wider text-[#FF3B1F] underline decoration-2 underline-offset-4 hover:text-[#0D0D0D]"
                >
                  FOCUS MODE →
                </button>
              </div>

              <ol className="space-y-7">
                {recipe.steps.map((step, idx) => {
                  const isActiveTimer = timerStepId === step.id;
                  return (
                    <li
                      key={step.id}
                      className="grid grid-cols-12 gap-4 border-b border-[#0D0D0D]/15 pb-7 last:border-b-0 last:pb-0"
                    >
                      <div className="col-span-2 sm:col-span-2">
                        <span className="font-mono-tech text-3xl font-bold leading-none text-[#FF3B1F] sm:text-4xl">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                      </div>
                      <div className="col-span-10 sm:col-span-10">
                        {step.title && (
                          <h3 className="mb-1.5 font-display text-lg font-bold uppercase text-[#0D0D0D]">
                            {step.title}
                          </h3>
                        )}
                        <p className="text-base leading-relaxed text-[#2A2824]">
                          {step.instruction}
                        </p>

                        {step.timerMinutes && step.timerMinutes > 0 && (
                          <div className="mt-3 flex items-center gap-2">
                            {isActiveTimer ? (
                              <>
                                <span className="border border-[#0D0D0D] bg-[#D9F94E] px-2.5 py-1 font-mono-tech text-xs font-bold">
                                  {formatSeconds(timerSecondsLeft)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setTimerRunning((r) => !r)}
                                  className="border border-[#0D0D0D] bg-[#FAF8F3] p-1.5 hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                                >
                                  {timerRunning ? (
                                    <Pause className="h-3.5 w-3.5" />
                                  ) : (
                                    <Play className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    startStepTimer(step.id, step.timerMinutes!)
                                  }
                                  className="border border-[#0D0D0D] bg-[#FAF8F3] p-1.5 hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  startStepTimer(step.id, step.timerMinutes!)
                                }
                                className="inline-flex items-center gap-1.5 border border-[#0D0D0D] bg-[#EAE6DC] px-2.5 py-1 font-mono-tech text-[11px] font-semibold uppercase tracking-wider hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                              >
                                <Clock className="h-3 w-3 text-[#FF3B1F]" />
                                TIMER {step.timerMinutes} MIN
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            {recipe.notes && (
              <div className="border-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] p-6 text-[#FAF8F3]">
                <div className="mb-2 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#D9F94E]">
                  CHEF&apos;S NOTES
                </div>
                <p className="font-editorial italic text-2xl leading-snug text-[#FAF8F3]">
                  “{recipe.notes}”
                </p>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
