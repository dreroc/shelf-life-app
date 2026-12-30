import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  ImagePlus,
  ListPlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { nanoid } from "nanoid";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Link, useLocation, useParams } from "wouter";
import type {
  RecipeDifficulty,
  RecipeIngredient,
  RecipeStep,
} from "../../../shared/recipeTypes";
import { ShellHeader } from "../components/ShellHeader";
import { trpc } from "../lib/trpc";

function makeBlankIngredient(): RecipeIngredient {
  return { id: nanoid(8), amount: "", unit: "", item: "", note: "" };
}

function makeBlankStep(stepNumber: number): RecipeStep {
  return { id: nanoid(8), stepNumber, title: "", instruction: "", timerMinutes: undefined };
}

export default function RecipeEditor() {
  const params = useParams<{ id?: string }>();
  const editId = params.id ? Number(params.id) : null;
  const isEditing = Number.isInteger(editId) && (editId as number) > 0;
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [prepMinutes, setPrepMinutes] = useState(10);
  const [cookMinutes, setCookMinutes] = useState(20);
  const [servings, setServings] = useState(2);
  const [difficulty, setDifficulty] = useState<RecipeDifficulty>("Easy");
  const [cuisine, setCuisine] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [collectionIds, setCollectionIds] = useState<number[]>([]);
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([
    makeBlankIngredient(),
    makeBlankIngredient(),
    makeBlankIngredient(),
  ]);
  const [steps, setSteps] = useState<RecipeStep[]>([
    makeBlankStep(1),
    makeBlankStep(2),
  ]);
  const [notes, setNotes] = useState("");
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string | null>(null);

  // Helpers
  const [importUrlInput, setImportUrlInput] = useState("");
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [hydrated, setHydrated] = useState(false);

  const collectionsQuery = trpc.collections.list.useQuery();
  const existingQuery = trpc.recipes.getById.useQuery(
    { id: editId! },
    { enabled: isEditing }
  );

  useEffect(() => {
    if (isEditing && existingQuery.data && !hydrated) {
      const r = existingQuery.data;
      setTitle(r.title);
      setSubtitle(r.subtitle ?? "");
      setDescription(r.description ?? "");
      setImageUrl(r.imageUrl);
      setPrepMinutes(r.prepMinutes);
      setCookMinutes(r.cookMinutes);
      setServings(r.servings);
      setDifficulty(r.difficulty);
      setCuisine(r.cuisine ?? "");
      setTags(r.tags);
      setCollectionIds(r.collectionIds);
      setIngredients(r.ingredients.length > 0 ? r.ingredients : [makeBlankIngredient()]);
      setSteps(r.steps.length > 0 ? r.steps : [makeBlankStep(1)]);
      setNotes(r.notes ?? "");
      setSourceUrl(r.sourceUrl);
      setSourceName(r.sourceName);
      setHydrated(true);
    }
  }, [isEditing, existingQuery.data, hydrated]);

  const uploadPhotoMutation = trpc.recipes.uploadPhoto.useMutation({
    onSuccess: (res) => {
      setImageUrl(res.url);
      toast.success("Dish photo uploaded.");
    },
    onError: (err) => toast.error(err.message),
  });

  const importUrlMutation = trpc.internet.importUrl.useMutation({
    onSuccess: (rec) => {
      setTitle(rec.title);
      setSubtitle(rec.subtitle);
      setDescription(rec.description);
      setImageUrl(rec.imageUrl);
      setPrepMinutes(rec.prepMinutes);
      setCookMinutes(rec.cookMinutes);
      setServings(rec.servings);
      setDifficulty(rec.difficulty);
      setCuisine(rec.cuisine);
      setTags(rec.tags);
      setIngredients(rec.ingredients.length > 0 ? rec.ingredients : [makeBlankIngredient()]);
      setSteps(rec.steps.length > 0 ? rec.steps : [makeBlankStep(1)]);
      setSourceUrl(rec.sourceUrl);
      setSourceName(rec.sourceName);
      toast.success(`Imported "${rec.title}". Edit anything you like and hit Save!`);
    },
    onError: (err) => toast.error(err.message),
  });

  const createMutation = trpc.recipes.create.useMutation({
    onSuccess: (created) => {
      utils.recipes.list.invalidate();
      utils.collections.list.invalidate();
      toast.success(`Saved "${created.title}"!`);
      navigate(`/recipe/${created.id}`);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMutation = trpc.recipes.update.useMutation({
    onSuccess: (updated) => {
      utils.recipes.list.invalidate();
      utils.recipes.getById.invalidate({ id: updated.id });
      utils.collections.list.invalidate();
      toast.success("Recipe updated.");
      navigate(`/recipe/${updated.id}`);
    },
    onError: (err) => toast.error(err.message),
  });

  const handlePhotoFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        uploadPhotoMutation.mutate({ imageDataUrl: c.toDataURL("image/jpeg", 0.86) });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleBulkPasteIngredients = () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-•*]\s*/, "").trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed: RecipeIngredient[] = lines.map((line) => {
      const m = line.match(
        /^((?:\d+\s+)?\d+\/\d+|\d+(?:\.\d+)?|[⅛¼⅓⅜½⅝⅔¾⅞])\s+(?:(cups?|tbsp|tsp|tablespoons?|teaspoons?|oz|lbs?|g|kg|ml|cloves?|cans?|pinch|slices?|stalks?|bunch)\b\.?\s+)?(.*)$/i
      );
      if (m) {
        return {
          id: nanoid(8),
          amount: m[1] || "",
          unit: m[2] || "",
          item: m[3] || line,
          note: "",
        };
      }
      return { id: nanoid(8), amount: "", unit: "", item: line, note: "" };
    });

    setIngredients((prev) => {
      const nonEmpty = prev.filter((i) => i.item.trim().length > 0);
      return [...nonEmpty, ...parsed];
    });
    setBulkText("");
    setShowBulkPaste(false);
    toast.success(`Added ${parsed.length} ingredients.`);
  };

  const handleAddTag = () => {
    const clean = tagInput.trim();
    if (!clean || tags.includes(clean)) {
      setTagInput("");
      return;
    }
    setTags((prev) => [...prev, clean].slice(0, 10));
    setTagInput("");
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy.map((s, idx) => ({ ...s, stepNumber: idx + 1 }));
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanIngredients = ingredients.filter((i) => i.item.trim().length > 0);
    const cleanSteps = steps
      .filter((s) => s.instruction.trim().length > 0)
      .map((s, idx) => ({ ...s, stepNumber: idx + 1 }));

    if (!title.trim()) {
      toast.error("Give your recipe a title.");
      return;
    }
    if (cleanIngredients.length === 0) {
      toast.error("Add at least one ingredient.");
      return;
    }
    if (cleanSteps.length === 0) {
      toast.error("Add at least one direction step.");
      return;
    }

    const payload = {
      title: title.trim(),
      subtitle: subtitle.trim() || null,
      description: description.trim() || null,
      imageUrl,
      sourceType: sourceUrl ? ("url_import" as const) : ("manual" as const),
      sourceUrl,
      sourceName: sourceName || "Own Recipe",
      prepMinutes,
      cookMinutes,
      servings,
      difficulty,
      cuisine: cuisine.trim() || null,
      tags,
      ingredients: cleanIngredients,
      steps: cleanSteps,
      notes: notes.trim() || null,
      collectionIds,
    };

    if (isEditing && editId) {
      updateMutation.mutate({ id: editId, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const collections = collectionsQuery.data ?? [];
  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#0D0D0D]">
      <ShellHeader />

      <main className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b-[1.5px] border-[#0D0D0D] pb-5">
          <div>
            <Link
              href={isEditing && editId ? `/recipe/${editId}` : "/"}
              className="mb-2 inline-flex items-center gap-1.5 font-mono-tech text-[11px] font-semibold uppercase tracking-widest text-[#666157] hover:text-[#FF3B1F]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              BACK TO {isEditing ? "RECIPE" : "SHELVES"}
            </Link>
            <h1 className="leading-none">
              <span className="font-display text-3xl font-bold uppercase sm:text-5xl">
                {isEditing ? "EDIT" : "AUTHOR"}
              </span>{" "}
              <span className="font-editorial italic text-4xl sm:text-6xl">
                {isEditing ? "plate." : "your recipe."}
              </span>
            </h1>
          </div>
        </div>

        {/* Optional Quick URL Import Strip (Create mode only) */}
        {!isEditing && (
          <div className="mb-8 border-[1.5px] border-[#0D0D0D] bg-[#EAE6DC]/75 p-4">
            <div className="mb-2 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
              OPTIONAL — AUTO-FILL FROM ANY RECIPE URL
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={importUrlInput}
                onChange={(e) => setImportUrlInput(e.target.value)}
                placeholder="https://cooking.nytimes.com/... or any food blog URL"
                className="flex-1 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] px-3 py-2 text-sm focus:outline-none"
              />
              <button
                type="button"
                disabled={importUrlMutation.isPending || !importUrlInput.trim()}
                onClick={() => importUrlMutation.mutate({ url: importUrlInput.trim() })}
                className="inline-flex items-center justify-center gap-2 border-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] px-5 py-2 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#FAF8F3] hover:bg-[#FF3B1F] disabled:opacity-50"
              >
                {importUrlMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                FETCH &amp; FILL FORM
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* SECTION 01: IDENTITY & PHOTO */}
          <section className="grid grid-cols-1 gap-6 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                01 / RECIPE IDENTITY
              </div>

              <div>
                <label className="mb-1 block font-mono-tech text-[11px] font-bold uppercase tracking-wider">
                  RECIPE TITLE *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Brown Butter Sage Gnocchi"
                  className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-3.5 py-2.5 font-display text-lg font-bold focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono-tech text-[11px] font-bold uppercase tracking-wider">
                  EDITORIAL SUBTITLE
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="A crisp one-liner (e.g. Crispy edges, nutty sauce, 12 minutes flat)"
                  className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-3.5 py-2 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono-tech text-[11px] font-bold uppercase tracking-wider">
                  DESCRIPTION
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What makes this dish worth keeping on the shelf?"
                  className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-3.5 py-2 text-sm focus:outline-none"
                />
              </div>

              {/* Specs Row */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div>
                  <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#666157]">
                    PREP (MIN)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={prepMinutes}
                    onChange={(e) => setPrepMinutes(Number(e.target.value) || 0)}
                    className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2.5 py-2 font-mono-tech text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#666157]">
                    COOK (MIN)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={cookMinutes}
                    onChange={(e) => setCookMinutes(Number(e.target.value) || 0)}
                    className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2.5 py-2 font-mono-tech text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#666157]">
                    SERVINGS
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={48}
                    value={servings}
                    onChange={(e) => setServings(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2.5 py-2 font-mono-tech text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#666157]">
                    DIFFICULTY
                  </label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as RecipeDifficulty)}
                    className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2 py-2 font-mono-tech text-sm"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Chef">Chef</option>
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#666157]">
                    CUISINE
                  </label>
                  <input
                    type="text"
                    value={cuisine}
                    onChange={(e) => setCuisine(e.target.value)}
                    placeholder="Italian"
                    className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2.5 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Dish Photo Upload */}
            <div className="flex flex-col lg:col-span-4">
              <label className="mb-2 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#666157]">
                DISH PHOTO (OPTIONAL)
              </label>
              <div className="relative flex aspect-[4/4.3] w-full flex-col items-center justify-center overflow-hidden border-[1.5px] border-dashed border-[#0D0D0D] bg-[#EAE6DC]">
                {imageUrl ? (
                  <>
                    <img
                      src={imageUrl}
                      alt="Dish preview"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImageUrl(null)}
                      aria-label="Remove photo"
                      className="absolute right-2 top-2 border border-[#0D0D0D] bg-[#FAF8F3] p-1.5 text-[#0D0D0D] hover:bg-[#FF3B1F] hover:text-[#FAF8F3]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={uploadPhotoMutation.isPending}
                    onClick={() => fileRef.current?.click()}
                    className="flex flex-col items-center gap-2 p-6 text-center text-[#544F46] hover:text-[#0D0D0D]"
                  >
                    {uploadPhotoMutation.isPending ? (
                      <Loader2 className="h-7 w-7 animate-spin text-[#FF3B1F]" />
                    ) : (
                      <ImagePlus className="h-7 w-7 text-[#0D0D0D]" />
                    )}
                    <span className="font-mono-tech text-xs font-bold uppercase tracking-wider">
                      UPLOAD DISH PHOTO
                    </span>
                    <span className="text-xs">
                      Or leave blank for our typographic poster cover
                    </span>
                  </button>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePhotoFile(f);
                    e.target.value = "";
                  }}
                />
              </div>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="mt-2 border border-[#0D0D0D] py-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                >
                  REPLACE PHOTO
                </button>
              )}
            </div>
          </section>

          {/* SECTION 02: SHELVES & TAGS */}
          <section className="grid grid-cols-1 gap-6 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-6 md:grid-cols-2">
            <div>
              <div className="mb-3 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                02 / ASSIGN TO SHELVES
              </div>
              <div className="flex flex-wrap gap-2">
                {collections.map((shelf) => {
                  const checked = collectionIds.includes(shelf.id);
                  return (
                    <button
                      key={shelf.id}
                      type="button"
                      onClick={() =>
                        setCollectionIds((prev) =>
                          checked
                            ? prev.filter((id) => id !== shelf.id)
                            : [...prev, shelf.id]
                        )
                      }
                      className={`inline-flex items-center gap-2 border-[1.5px] border-[#0D0D0D] px-3 py-1.5 font-mono-tech text-xs font-semibold uppercase tracking-wider transition-colors ${
                        checked
                          ? "bg-[#0D0D0D] text-[#FAF8F3]"
                          : "bg-[#F6F4EE] text-[#0D0D0D] hover:bg-[#EAE6DC]"
                      }`}
                    >
                      <span
                        className="h-2 w-2"
                        style={{ backgroundColor: shelf.accentColor }}
                      />
                      {shelf.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-3 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                TAGS
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="e.g. Spicy, Weeknight, Vegan..."
                  className="flex-1 border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-3 py-1.5 text-sm focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="border-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] px-3 py-1.5 font-mono-tech text-xs font-bold uppercase text-[#FAF8F3]"
                >
                  ADD
                </button>
              </div>
              {tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 border border-[#0D0D0D] bg-[#EAE6DC] px-2 py-0.5 font-mono-tech text-[11px] uppercase"
                    >
                      {t}
                      <button
                        type="button"
                        onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                        className="hover:text-[#FF3B1F]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* SECTION 03: STRUCTURED INGREDIENTS */}
          <section className="border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                  03 / INGREDIENTS *
                </div>
                <p className="text-xs text-[#666157]">
                  Quantities automatically scale when you adjust servings on the recipe sheet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkPaste((v) => !v)}
                className="inline-flex items-center gap-1.5 border border-[#0D0D0D] px-3 py-1.5 font-mono-tech text-[11px] font-semibold uppercase tracking-wider hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
              >
                <ListPlus className="h-3.5 w-3.5" />
                PASTE LIST
              </button>
            </div>

            {showBulkPaste && (
              <div className="mb-4 border-[1.5px] border-[#0D0D0D] bg-[#EAE6DC] p-3">
                <textarea
                  rows={4}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={"Paste one ingredient per line:\n2 tbsp olive oil\n1 can chickpeas\n3 cloves garlic"}
                  className="w-full border border-[#0D0D0D] bg-[#FAF8F3] p-2.5 font-mono-tech text-xs focus:outline-none"
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBulkPaste(false)}
                    className="px-3 py-1 font-mono-tech text-xs uppercase"
                  >
                    CANCEL
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkPasteIngredients}
                    className="border border-[#0D0D0D] bg-[#FF3B1F] px-3 py-1 font-mono-tech text-xs font-bold uppercase text-[#FAF8F3]"
                  >
                    PARSE &amp; APPEND
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {ingredients.map((ing, idx) => (
                <div key={ing.id} className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    placeholder="Qty"
                    value={ing.amount}
                    onChange={(e) =>
                      setIngredients((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, amount: e.target.value } : row
                        )
                      )
                    }
                    className="col-span-3 border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2.5 py-2 font-mono-tech text-sm sm:col-span-2"
                  />
                  <input
                    type="text"
                    placeholder="Unit"
                    value={ing.unit}
                    onChange={(e) =>
                      setIngredients((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, unit: e.target.value } : row
                        )
                      )
                    }
                    className="col-span-3 border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2.5 py-2 font-mono-tech text-sm sm:col-span-2"
                  />
                  <input
                    type="text"
                    placeholder="Ingredient name *"
                    value={ing.item}
                    onChange={(e) =>
                      setIngredients((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, item: e.target.value } : row
                        )
                      )
                    }
                    className="col-span-6 border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2.5 py-2 text-sm sm:col-span-4"
                  />
                  <input
                    type="text"
                    placeholder="Prep note (e.g. minced)"
                    value={ing.note}
                    onChange={(e) =>
                      setIngredients((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, note: e.target.value } : row
                        )
                      )
                    }
                    className="col-span-10 border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-2.5 py-2 text-sm sm:col-span-3"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setIngredients((prev) =>
                        prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                      )
                    }
                    aria-label="Remove ingredient"
                    className="col-span-2 flex items-center justify-center border-[1.5px] border-[#0D0D0D]/30 text-[#666157] hover:border-[#CC1F0F] hover:text-[#CC1F0F] sm:col-span-1"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIngredients((prev) => [...prev, makeBlankIngredient()])}
              className="mt-4 inline-flex items-center gap-1.5 border-[1.5px] border-dashed border-[#0D0D0D] px-4 py-2 font-mono-tech text-xs font-bold uppercase tracking-wider hover:border-solid hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
            >
              <Plus className="h-3.5 w-3.5" />
              ADD INGREDIENT
            </button>
          </section>

          {/* SECTION 04: ORDERED METHOD STEPS */}
          <section className="border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-6">
            <div className="mb-4 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
              04 / METHOD STEPS *
            </div>

            <div className="space-y-4">
              {steps.map((st, idx) => (
                <div
                  key={st.id}
                  className="border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] p-4"
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tech text-xs font-bold uppercase tracking-widest text-[#FF3B1F]">
                      STEP {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveStep(idx, -1)}
                        aria-label="Move step up"
                        className="border border-[#0D0D0D]/40 p-1 hover:bg-[#0D0D0D] hover:text-[#FAF8F3] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === steps.length - 1}
                        onClick={() => moveStep(idx, 1)}
                        aria-label="Move step down"
                        className="border border-[#0D0D0D]/40 p-1 hover:bg-[#0D0D0D] hover:text-[#FAF8F3] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSteps((prev) =>
                            prev.length > 1
                              ? prev
                                  .filter((_, i) => i !== idx)
                                  .map((row, n) => ({ ...row, stepNumber: n + 1 }))
                              : prev
                          )
                        }
                        aria-label="Remove step"
                        className="border border-[#0D0D0D]/40 p-1 text-[#666157] hover:border-[#CC1F0F] hover:text-[#CC1F0F]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      placeholder="Short step headline (optional, e.g. Sear the aromatics)"
                      value={st.title ?? ""}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, title: e.target.value } : row
                          )
                        )
                      }
                      className="border border-[#0D0D0D] bg-[#FAF8F3] px-3 py-1.5 text-sm font-semibold sm:col-span-9"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Timer (min)"
                      value={st.timerMinutes ?? ""}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  timerMinutes: e.target.value
                                    ? Number(e.target.value)
                                    : undefined,
                                }
                              : row
                          )
                        )
                      }
                      className="border border-[#0D0D0D] bg-[#FAF8F3] px-3 py-1.5 font-mono-tech text-sm sm:col-span-3"
                    />
                  </div>

                  <textarea
                    rows={3}
                    placeholder="Write clear cooking instructions..."
                    value={st.instruction}
                    onChange={(e) =>
                      setSteps((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, instruction: e.target.value } : row
                        )
                      )
                    }
                    className="mt-2 w-full border border-[#0D0D0D] bg-[#FAF8F3] p-3 text-sm focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setSteps((prev) => [...prev, makeBlankStep(prev.length + 1)])
              }
              className="mt-4 inline-flex items-center gap-1.5 border-[1.5px] border-dashed border-[#0D0D0D] px-4 py-2 font-mono-tech text-xs font-bold uppercase tracking-wider hover:border-solid hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
            >
              <Plus className="h-3.5 w-3.5" />
              ADD STEP
            </button>
          </section>

          {/* SECTION 05: CHEF NOTES & SAVE */}
          <section className="border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-6">
            <label className="mb-2 block font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
              05 / CHEF&apos;S NOTES &amp; SUBSTITUTIONS
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Wine pairing, make-ahead tips, or secret shelf swaps..."
              className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] p-3 text-sm focus:outline-none"
            />
          </section>

          <div className="flex flex-wrap items-center justify-end gap-3 pb-12">
            <Link
              href={isEditing && editId ? `/recipe/${editId}` : "/"}
              className="border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] px-6 py-3 font-mono-tech text-xs font-bold uppercase tracking-widest hover:bg-[#EAE6DC]"
            >
              CANCEL
            </Link>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 border-[1.5px] border-[#0D0D0D] bg-[#FF3B1F] px-8 py-3 font-mono-tech text-xs font-bold uppercase tracking-widest text-[#FAF8F3] shadow-[4px_4px_0px_#0D0D0D] transition-all hover:bg-[#0D0D0D] disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isEditing ? "UPDATE RECIPE" : "SAVE TO SHELF"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
