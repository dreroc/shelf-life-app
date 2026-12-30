import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  History,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  ScanEye,
  Sparkles,
  SwitchCamera,
  Users,
  VideoOff,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";
import type {
  CabinetSuggestedRecipe,
  DetectedIngredient,
} from "../../../shared/recipeTypes";
import { ShellHeader } from "../components/ShellHeader";
import { captureNativePhoto, isNativeApp } from "../lib/nativeCamera";
import { trpc } from "../lib/trpc";

async function compressImageDataUrl(dataUrl: string, maxDim = 1280, quality = 0.85): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read photo"));
    image.src = dataUrl;
  });
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

export default function CabinetScan() {
  const utils = trpc.useUtils();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Preview & scan results state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dietaryNote, setDietaryNote] = useState("");
  const [shelfSummary, setShelfSummary] = useState<string | null>(null);
  const [ingredients, setIngredients] = useState<DetectedIngredient[]>([]);
  const [suggestedRecipes, setSuggestedRecipes] = useState<CabinetSuggestedRecipe[]>([]);
  const [customIngInput, setCustomIngInput] = useState("");
  const [expandedRecipeId, setExpandedRecipeId] = useState<string | null>(null);
  const [selectedShelfId, setSelectedShelfId] = useState<number | "">("");
  const [savedIds, setSavedIds] = useState<Record<string, number>>({});

  const collectionsQuery = trpc.collections.list.useQuery();
  const recentScansQuery = trpc.cabinet.listScans.useQuery();

  const scanMutation = trpc.cabinet.scan.useMutation({
    onSuccess: (data) => {
      setPreviewUrl(data.imageUrl);
      setShelfSummary(data.shelfSummary);
      setIngredients(data.detectedIngredients);
      setSuggestedRecipes(data.suggestedRecipes);
      setSavedIds({});
      utils.cabinet.listScans.invalidate();
      toast.success(
        `Spotted ${data.detectedIngredients.length} items on your shelf and matched ${data.suggestedRecipes.length} recipes.`
      );
    },
    onError: (err) => {
      toast.error(err.message || "Could not analyze cabinet photo.");
    },
  });

  const resuggestMutation = trpc.cabinet.resuggest.useMutation({
    onSuccess: (recipes) => {
      setSuggestedRecipes(recipes);
      setSavedIds({});
      toast.success(`Updated ${recipes.length} recipes for your edited shelf.`);
    },
    onError: (err) => toast.error(err.message),
  });

  const saveRecipeMutation = trpc.recipes.create.useMutation({
    onSuccess: () => {
      utils.recipes.list.invalidate();
      utils.collections.list.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async (mode: "environment" | "user" = facingMode) => {
    setCameraError(null);
    stopCamera();
    if (isNativeApp()) {
      try {
        const dataUrl = await captureNativePhoto();
        if (!dataUrl) return;
        const compressed = await compressImageDataUrl(dataUrl);
        setPreviewUrl(compressed);
        scanMutation.mutate({
          imageDataUrl: compressed,
          dietaryNote: dietaryNote.trim() || undefined,
        });
      } catch {
        setCameraError(
          "Camera permission was blocked or no camera was detected. You can still upload a cabinet photo or test with our Sample Cabinet!"
        );
      }
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Live camera stream is unavailable in this browser. Use Upload Photo or Try Sample Cabinet below."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setPreviewUrl(null);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        "Camera permission was blocked or no camera was detected. You can still upload a cabinet photo or test with our Sample Cabinet!"
      );
    }
  };

  const handleFlipCamera = () => {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    if (cameraActive) {
      startCamera(next);
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const maxW = 1280;
    const ratio = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    canvas.width = Math.max(320, Math.round(video.videoWidth * ratio));
    canvas.height = Math.max(240, Math.round(video.videoHeight * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    stopCamera();
    setPreviewUrl(dataUrl);
    scanMutation.mutate({
      imageDataUrl: dataUrl,
      dietaryNote: dietaryNote.trim() || undefined,
    });
  };

  const handleFileUpload = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose a JPEG, PNG, or WebP photo.");
      return;
    }
    stopCamera();
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Compress client-side to max 1280px JPEG so upload + vision is blazing fast
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const compressed = c.toDataURL("image/jpeg", 0.85);
        setPreviewUrl(compressed);
        scanMutation.mutate({
          imageDataUrl: compressed,
          dietaryNote: dietaryNote.trim() || undefined,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleTrySampleCabinet = () => {
    stopCamera();
    setPreviewUrl("/images/demo-cabinet.jpg");
    scanMutation.mutate({
      useSampleCabinet: true,
      dietaryNote: dietaryNote.trim() || undefined,
    });
  };

  const handleAddIngredient = () => {
    const val = customIngInput.trim();
    if (!val) return;
    setIngredients((prev) => [
      ...prev,
      { name: val, category: "Added", quantityHint: "", confidence: "high" },
    ]);
    setCustomIngInput("");
  };

  const handleRemoveIngredient = (index: number) => {
    setIngredients((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveSuggestedRecipe = async (recipe: CabinetSuggestedRecipe) => {
    const collections = collectionsQuery.data ?? [];
    const scannedShelf = collections.find((c) => c.slug === "scanned-picks");
    const collectionIds =
      typeof selectedShelfId === "number"
        ? [selectedShelfId]
        : scannedShelf
          ? [scannedShelf.id]
          : [];

    const created = await saveRecipeMutation.mutateAsync({
      title: recipe.title,
      subtitle: recipe.subtitle,
      description: recipe.description,
      imageUrl: null,
      sourceType: "cabinet_scan",
      sourceName: `Cabinet Vision (${recipe.matchPercent}% Shelf Match)`,
      prepMinutes: recipe.prepMinutes,
      cookMinutes: recipe.cookMinutes,
      servings: recipe.servings,
      difficulty: recipe.difficulty,
      cuisine: recipe.cuisine,
      tags: recipe.tags,
      ingredients: recipe.ingredients,
      steps: recipe.steps,
      notes: recipe.chefNote || null,
      collectionIds,
    });

    setSavedIds((prev) => ({ ...prev, [recipe.id]: created.id }));
    toast.success(`Saved "${created.title}" to your recipe collection.`);
  };

  const isScanning = scanMutation.isPending;
  const collections = collectionsQuery.data ?? [];
  const recentScans = recentScansQuery.data ?? [];

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#0D0D0D]">
      <ShellHeader />

      {/* Editorial Studio Header */}
      <section className="border-b-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] text-[#FAF8F3]">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-end justify-between gap-6 px-4 py-8 sm:px-6 lg:px-8">
          <div>
            <div className="mb-2 flex items-center gap-2 font-mono-tech text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D9F94E]">
              <ScanEye className="h-3.5 w-3.5" />
              <span>OPTICAL PANTRY RECOGNITION</span>
            </div>
            <h1 className="leading-[0.95] tracking-[-0.03em]">
              <span className="font-display text-4xl font-bold uppercase sm:text-6xl">
                SHOW US THE
              </span>{" "}
              <span className="font-editorial italic text-5xl text-[#D9F94E] sm:text-7xl">
                shelf.
              </span>
            </h1>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[#EAE6DC]/80">
            Snap a live photo of your open kitchen cabinet, fridge, or counter—or upload any
            shelf photo. We read every jar, tin, box, and bottle to build instant recipes from
            what you already own.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* LEFT COLUMN: CAMERA VIEWFINDER & CAPTURE CONTROLS */}
          <div className="space-y-4 lg:col-span-5">
            <div className="border-[2px] border-[#0D0D0D] bg-[#0D0D0D] shadow-[5px_5px_0px_#0D0D0D]">
              {/* Viewfinder Top Bar */}
              <div className="flex items-center justify-between border-b border-[#FAF8F3]/15 px-4 py-2.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#FAF8F3]">
                <span className="flex items-center gap-2">
                  <span
                    className={`inline-block h-2 w-2 ${
                      isScanning
                        ? "animate-ping bg-[#FF3B1F]"
                        : cameraActive
                          ? "bg-[#D9F94E]"
                          : "bg-[#EAE6DC]/40"
                    }`}
                  />
                  {isScanning
                    ? "ANALYZING SHELF..."
                    : cameraActive
                      ? "LIVE VIEWFINDER"
                      : previewUrl
                        ? "CAPTURED FRAME"
                        : "VIEWFINDER STANDBY"}
                </span>
                <span>4:3 OPTICAL</span>
              </div>

              {/* Viewfinder Stage */}
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#171614]">
                {/* Architectural Corner Reticles */}
                <div className="pointer-events-none absolute inset-4 z-20">
                  <div className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-[#D9F94E]" />
                  <div className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-[#D9F94E]" />
                  <div className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[#D9F94E]" />
                  <div className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[#D9F94E]" />
                </div>

                {/* Animated Scan Sweep */}
                {isScanning && (
                  <div className="animate-scan-sweep pointer-events-none absolute left-3 right-3 z-30 h-[2px] bg-[#FF3B1F] shadow-[0_0_16px_4px_rgba(255,59,31,0.75)]" />
                )}

                {cameraActive ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                ) : previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Cabinet shelf"
                    className={`h-full w-full object-cover transition-opacity ${
                      isScanning ? "opacity-65" : "opacity-100"
                    }`}
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center text-[#EAE6DC]">
                    <Camera className="mb-3 h-10 w-10 text-[#FF3B1F]" />
                    <p className="font-display text-lg font-bold uppercase">
                      Point at your cabinet
                    </p>
                    <p className="mt-1 max-w-xs font-mono-tech text-[11px] text-[#EAE6DC]/60">
                      Open live camera, upload a shelf photo, or try our stocked demo pantry below.
                    </p>
                  </div>
                )}

                {isScanning && (
                  <div className="absolute inset-x-4 bottom-4 z-30 flex items-center justify-center gap-2 border border-[#FF3B1F] bg-[#0D0D0D]/90 px-3 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-widest text-[#FAF8F3]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF3B1F]" />
                    READING LABELS &amp; MATCHING RECIPES...
                  </div>
                )}
              </div>

              <canvas ref={canvasRef} className="hidden" />

              {/* Primary Shutter & Capture Controls */}
              <div className="grid grid-cols-2 gap-2 border-t border-[#FAF8F3]/15 bg-[#0D0D0D] p-3">
                {cameraActive ? (
                  <>
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      disabled={isScanning}
                      className="col-span-2 flex items-center justify-center gap-2 bg-[#FF3B1F] px-4 py-3.5 font-mono-tech text-xs font-bold uppercase tracking-widest text-[#FAF8F3] transition-colors hover:bg-[#D9F94E] hover:text-[#0D0D0D]"
                    >
                      <Camera className="h-4 w-4" />
                      SNAP &amp; IDENTIFY SHELF
                    </button>
                    <button
                      type="button"
                      onClick={handleFlipCamera}
                      className="flex items-center justify-center gap-1.5 border border-[#FAF8F3]/25 px-3 py-2 font-mono-tech text-[11px] uppercase tracking-wider text-[#FAF8F3] hover:border-[#D9F94E] hover:text-[#D9F94E]"
                    >
                      <SwitchCamera className="h-3.5 w-3.5" />
                      FLIP LENS
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="flex items-center justify-center gap-1.5 border border-[#FAF8F3]/25 px-3 py-2 font-mono-tech text-[11px] uppercase tracking-wider text-[#FAF8F3] hover:border-[#FF3B1F] hover:text-[#FF3B1F]"
                    >
                      <VideoOff className="h-3.5 w-3.5" />
                      STOP
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => startCamera()}
                      className="flex items-center justify-center gap-2 bg-[#FF3B1F] px-4 py-3 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#FAF8F3] transition-colors hover:bg-[#D9F94E] hover:text-[#0D0D0D] disabled:opacity-50"
                    >
                      <Camera className="h-4 w-4" />
                      OPEN CAMERA
                    </button>

                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center justify-center gap-2 border border-[#FAF8F3]/35 bg-[#1D1C19] px-4 py-3 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#FAF8F3] transition-colors hover:border-[#FAF8F3] hover:bg-[#FAF8F3] hover:text-[#0D0D0D] disabled:opacity-50"
                    >
                      <ImagePlus className="h-4 w-4" />
                      UPLOAD PHOTO
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload(file);
                        e.target.value = "";
                      }}
                    />
                  </>
                )}
              </div>
            </div>

            {cameraError && (
              <div className="border-[1.5px] border-[#FF3B1F] bg-[#FAF8F3] p-3 text-xs text-[#0D0D0D]">
                <span className="font-mono-tech font-bold uppercase text-[#FF3B1F]">
                  CAMERA NOTE:{" "}
                </span>
                {cameraError}
              </div>
            )}

            {/* Optional Craving / Dietary Filter */}
            <div className="border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-4">
              <label className="mb-1.5 block font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#666157]">
                OPTIONAL CRAVING OR DIETARY FILTER
              </label>
              <input
                type="text"
                value={dietaryNote}
                onChange={(e) => setDietaryNote(e.target.value)}
                placeholder="e.g. vegan, high-protein, under 20 min, extra spicy..."
                className="w-full border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-3 py-2 text-sm text-[#0D0D0D] placeholder:text-[#787266] focus:outline-none"
              />

              {/* One-Click Demo Cabinet Button */}
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#0D0D0D]/15 pt-3">
                <div className="text-xs text-[#544F46]">
                  <strong className="font-semibold text-[#0D0D0D]">On desktop?</strong> Test live
                  AI vision on a stocked sample pantry.
                </div>
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={handleTrySampleCabinet}
                  className="inline-flex shrink-0 items-center gap-1.5 border-[1.5px] border-[#0D0D0D] bg-[#D9F94E] px-3 py-2 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#0D0D0D] hover:bg-[#0D0D0D] hover:text-[#FAF8F3] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  TRY SAMPLE CABINET
                </button>
              </div>
            </div>

            {/* Recent Cabinet Scans History */}
            {recentScans.length > 0 && (
              <div className="border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-4">
                <div className="mb-3 flex items-center gap-2 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#666157]">
                  <History className="h-3.5 w-3.5 text-[#FF3B1F]" />
                  <span>RECENT SHELF SCANS</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {recentScans.slice(0, 6).map((scan) => (
                    <button
                      key={scan.id}
                      type="button"
                      onClick={() => {
                        setPreviewUrl(scan.imageUrl);
                        setShelfSummary(scan.shelfSummary);
                        setIngredients(scan.detectedIngredients);
                        setSuggestedRecipes(scan.suggestedRecipes);
                        setSavedIds({});
                      }}
                      className="group relative aspect-[4/3] overflow-hidden border border-[#0D0D0D] bg-[#EAE6DC]"
                    >
                      <img
                        src={scan.imageUrl}
                        alt="Past shelf scan"
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                      <span className="absolute bottom-1 left-1 bg-[#0D0D0D]/85 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#D9F94E]">
                        {scan.detectedIngredients.length} ITEMS
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: DETECTED SHELF INVENTORY & MATCHED RECIPES */}
          <div className="space-y-6 lg:col-span-7">
            {/* Detected Ingredients Box */}
            <div className="border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0D0D0D]/15 pb-3">
                <div>
                  <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                    STEP 01 — DETECTED INVENTORY
                  </span>
                  <h2 className="font-display text-xl font-bold uppercase">
                    What&apos;s On Your Shelf ({ingredients.length})
                  </h2>
                </div>

                {ingredients.length > 0 && (
                  <button
                    type="button"
                    disabled={resuggestMutation.isPending || isScanning}
                    onClick={() =>
                      resuggestMutation.mutate({
                        ingredients: ingredients.map((i) => i.name),
                        dietaryNote: dietaryNote.trim() || undefined,
                      })
                    }
                    className="inline-flex items-center gap-1.5 border-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] px-3 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#FAF8F3] hover:bg-[#FF3B1F] disabled:opacity-50"
                  >
                    {resuggestMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    RE-MATCH RECIPES
                  </button>
                )}
              </div>

              {shelfSummary && (
                <p className="mt-3 font-editorial italic text-xl text-[#3A362E]">
                  “{shelfSummary}”
                </p>
              )}

              {ingredients.length === 0 ? (
                <p className="mt-4 font-mono-tech text-xs text-[#666157]">
                  Snap or upload a cabinet photo on the left—or manually type ingredients below to
                  match recipes immediately.
                </p>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  {ingredients.map((ing, idx) => (
                    <span
                      key={`${ing.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 border-[1.5px] border-[#0D0D0D] bg-[#EAE6DC] px-2.5 py-1 font-mono-tech text-xs font-medium text-[#0D0D0D]"
                    >
                      <span className="h-1.5 w-1.5 bg-[#FF3B1F]" />
                      <span>{ing.name}</span>
                      {ing.quantityHint && (
                        <span className="text-[10px] text-[#666157]">
                          ({ing.quantityHint})
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveIngredient(idx)}
                        aria-label={`Remove ${ing.name}`}
                        className="ml-0.5 text-[#666157] hover:text-[#FF3B1F]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Add extra ingredient manually */}
              <div className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={customIngInput}
                  onChange={(e) => setCustomIngInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddIngredient();
                    }
                  }}
                  placeholder="+ Add an item in the fridge (e.g. eggs, butter, spinach)..."
                  className="flex-1 border-[1.5px] border-[#0D0D0D] bg-[#F6F4EE] px-3 py-2 text-sm focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddIngredient}
                  className="inline-flex items-center gap-1 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] px-3.5 py-2 font-mono-tech text-xs font-bold uppercase tracking-wider hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  ADD
                </button>
              </div>
            </div>

            {/* Matched Recipe Suggestions */}
            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                    STEP 02 — SHELF-MATCHED MENU
                  </span>
                  <h2 className="font-display text-2xl font-bold uppercase">
                    Cook This Right Now
                  </h2>
                </div>

                {suggestedRecipes.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#666157]">
                      SAVE TO:
                    </span>
                    <select
                      value={selectedShelfId}
                      onChange={(e) =>
                        setSelectedShelfId(e.target.value ? Number(e.target.value) : "")
                      }
                      className="border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] px-2.5 py-1.5 font-mono-tech text-xs"
                    >
                      <option value="">Scanned Picks (Default)</option>
                      {collections.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {isScanning || resuggestMutation.isPending ? (
                <div className="flex flex-col items-center justify-center gap-3 border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] px-6 py-16 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-[#FF3B1F]" />
                  <p className="font-display text-xl font-bold uppercase">
                    Pairing your shelf into cookable dishes...
                  </p>
                </div>
              ) : suggestedRecipes.length === 0 ? (
                <div className="bg-blueprint-grid flex flex-col items-center justify-center border-[1.5px] border-[#0D0D0D] px-6 py-16 text-center">
                  <ScanEye className="mb-3 h-8 w-8 text-[#0D0D0D]/40" />
                  <p className="font-display text-xl font-bold uppercase">
                    Ready to read your cabinet
                  </p>
                  <p className="mt-1 max-w-sm font-editorial italic text-lg text-[#544F46]">
                    Hit Open Camera, Upload Photo, or click Try Sample Cabinet to see instant
                    shelf-matched recipes here.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {suggestedRecipes.map((rec, idx) => {
                    const isExpanded = expandedRecipeId === rec.id;
                    const savedRecipeId = savedIds[rec.id];
                    const totalMin = rec.prepMinutes + rec.cookMinutes;

                    return (
                      <article
                        key={rec.id}
                        className="editorial-card border-[1.5px] border-[#0D0D0D] bg-[#FAF8F3] p-5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="mb-1.5 flex flex-wrap items-center gap-2">
                              <span className="border border-[#0D0D0D] bg-[#D9F94E] px-2 py-0.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[#0D0D0D]">
                                {rec.matchPercent}% SHELF MATCH
                              </span>
                              <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-widest text-[#666157]">
                                PICK 0{idx + 1} · {rec.cuisine}
                              </span>
                            </div>
                            <h3 className="font-display text-2xl font-bold leading-tight text-[#0D0D0D]">
                              {rec.title}
                            </h3>
                            {rec.subtitle && (
                              <p className="mt-0.5 font-editorial italic text-lg text-[#544F46]">
                                {rec.subtitle}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-3 font-mono-tech text-xs font-semibold uppercase text-[#0D0D0D]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-[#FF3B1F]" />
                              {totalMin}M
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-[#666157]" />
                              {rec.servings}
                            </span>
                          </div>
                        </div>

                        <p className="mt-2 text-sm leading-relaxed text-[#4E4940]">
                          {rec.description}
                        </p>

                        {/* HAVE vs MISSING breakdown */}
                        <div className="mt-4 grid grid-cols-1 gap-3 border-y border-[#0D0D0D]/15 py-3 sm:grid-cols-2">
                          <div>
                            <div className="mb-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#2F6B3C]">
                              ✓ ON YOUR SHELF ({rec.haveIngredients.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {rec.haveIngredients.map((item) => (
                                <span
                                  key={item}
                                  className="border border-[#0D0D0D]/25 bg-[#D9F94E]/45 px-2 py-0.5 font-mono-tech text-[11px] text-[#0D0D0D]"
                                >
                                  {item}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div>
                            <div className="mb-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#666157]">
                              {rec.missingIngredients.length === 0
                                ? "★ ZERO EXTRAS NEEDED"
                                : `+ OPTIONAL / MISSING (${rec.missingIngredients.length})`}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {rec.missingIngredients.length === 0 ? (
                                <span className="font-mono-tech text-[11px] text-[#2F6B3C]">
                                  100% ready to cook from your shelf.
                                </span>
                              ) : (
                                rec.missingIngredients.map((item) => (
                                  <span
                                    key={item}
                                    className="border border-dashed border-[#0D0D0D]/35 bg-[#EAE6DC]/60 px-2 py-0.5 font-mono-tech text-[11px] text-[#544F46]"
                                  >
                                    {item}
                                  </span>
                                ))
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Actions Row */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRecipeId(isExpanded ? null : rec.id)
                            }
                            className="inline-flex items-center gap-1 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#0D0D0D] hover:text-[#FF3B1F]"
                          >
                            {isExpanded ? (
                              <>
                                HIDE FULL RECIPE <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                VIEW FULL RECIPE ({rec.steps.length} STEPS){" "}
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>

                          {savedRecipeId ? (
                            <Link
                              href={`/recipe/${savedRecipeId}`}
                              className="inline-flex items-center gap-1.5 border-[1.5px] border-[#0D0D0D] bg-[#D9F94E] px-4 py-2 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#0D0D0D] hover:bg-[#0D0D0D] hover:text-[#FAF8F3]"
                            >
                              <Check className="h-3.5 w-3.5" />
                              SAVED — OPEN SHEET →
                            </Link>
                          ) : (
                            <button
                              type="button"
                              disabled={saveRecipeMutation.isPending}
                              onClick={() => handleSaveSuggestedRecipe(rec)}
                              className="inline-flex items-center gap-1.5 border-[1.5px] border-[#0D0D0D] bg-[#0D0D0D] px-4 py-2 font-mono-tech text-xs font-bold uppercase tracking-wider text-[#FAF8F3] hover:bg-[#FF3B1F]"
                            >
                              <Download className="h-3.5 w-3.5" />
                              SAVE TO COLLECTION
                            </button>
                          )}
                        </div>

                        {/* Expanded Ingredients & Method */}
                        {isExpanded && (
                          <div className="mt-4 grid grid-cols-1 gap-5 border-t-[1.5px] border-[#0D0D0D] pt-4 md:grid-cols-12">
                            <div className="md:col-span-5">
                              <div className="mb-2 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                                INGREDIENTS
                              </div>
                              <ul className="space-y-1.5 text-sm">
                                {rec.ingredients.map((ing) => (
                                  <li key={ing.id} className="leading-snug">
                                    <span className="font-mono-tech text-xs font-bold">
                                      {[ing.amount, ing.unit].filter(Boolean).join(" ")}
                                    </span>{" "}
                                    {ing.item}
                                    {ing.note && (
                                      <span className="text-[#666157]">, {ing.note}</span>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="md:col-span-7">
                              <div className="mb-2 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#FF3B1F]">
                                DIRECTIONS
                              </div>
                              <ol className="space-y-3 text-sm">
                                {rec.steps.map((st) => (
                                  <li key={st.id} className="flex gap-3">
                                    <span className="font-mono-tech text-xs font-bold text-[#FF3B1F]">
                                      {String(st.stepNumber).padStart(2, "0")}
                                    </span>
                                    <div>
                                      {st.title && (
                                        <div className="font-display font-bold">
                                          {st.title}
                                        </div>
                                      )}
                                      <p className="leading-relaxed text-[#3A362E]">
                                        {st.instruction}
                                      </p>
                                    </div>
                                  </li>
                                ))}
                              </ol>
                              {rec.chefNote && (
                                <p className="mt-3 border-l-2 border-[#FF3B1F] pl-3 font-editorial italic text-base text-[#544F46]">
                                  Chef&apos;s note: {rec.chefNote}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
