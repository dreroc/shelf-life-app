import { Camera, Plus, BookOpen } from "lucide-react";
import { Link, useLocation } from "wouter";

export function ShelfLifeLogo() {
  return (
    <Link href="/" className="group inline-flex items-center gap-3 focus:outline-none">
      {/* Custom geometric shelf + viewfinder mark */}
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5"
        aria-hidden="true"
      >
        <rect x="0.75" y="0.75" width="34.5" height="34.5" fill="#F6F4EE" stroke="#0D0D0D" strokeWidth="1.5" />
        {/* Viewfinder top corners */}
        <path d="M7 13V7H13" stroke="#0D0D0D" strokeWidth="2.2" strokeLinecap="square" />
        <path d="M23 7H29V13" stroke="#0D0D0D" strokeWidth="2.2" strokeLinecap="square" />
        {/* Minimalist vessel silhouette */}
        <path d="M10 17H26V21.5C26 23.9853 23.9853 26 21.5 26H14.5C12.0147 26 10 23.9853 10 21.5V17Z" fill="#0D0D0D" />
        <rect x="6.5" y="18" width="3.5" height="2.4" fill="#0D0D0D" />
        <rect x="26" y="18" width="3.5" height="2.4" fill="#0D0D0D" />
        {/* Signature Chili Vermilion shelf bar */}
        <rect x="5" y="28" width="26" height="3.2" fill="#FF3B1F" />
      </svg>

      <div className="flex flex-col leading-none">
        <div className="flex items-baseline gap-1.5">
          <span className="font-display text-xl sm:text-2xl font-bold tracking-[-0.04em] uppercase text-[#0D0D0D]">
            SHELF
          </span>
          <span className="font-editorial italic text-2xl sm:text-[28px] leading-none text-[#0D0D0D] -mt-0.5">
            life
          </span>
        </div>
        <div className="mt-1 h-[2.5px] w-full bg-[#FF3B1F] transition-all duration-200 group-hover:bg-[#0D0D0D]" />
      </div>
    </Link>
  );
}

export function ShellHeader() {
  const [location] = useLocation();

  const isArchive = location === "/" || location.startsWith("/recipe/");
  const isScan = location === "/scan";
  const isNew = location === "/new";

  return (
    <header className="sticky top-0 z-40 border-b-[1.5px] border-[#0D0D0D] bg-[#F6F4EE]/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <ShelfLifeLogo />

        <nav className="flex items-center gap-2 sm:gap-3" aria-label="Primary">
          <Link
            href="/"
            className={`inline-flex items-center gap-1.5 border-[1.5px] px-3 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider transition-colors ${
              isArchive
                ? "border-[#0D0D0D] bg-[#0D0D0D] text-[#FAF8F3]"
                : "border-transparent text-[#0D0D0D] hover:border-[#0D0D0D] hover:bg-[#EAE6DC]"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Shelves</span>
          </Link>

          <Link
            href="/scan"
            className={`inline-flex items-center gap-1.5 border-[1.5px] border-[#0D0D0D] px-3 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider transition-all ${
              isScan
                ? "bg-[#FF3B1F] text-[#FAF8F3] shadow-[3px_3px_0px_#0D0D0D]"
                : "bg-[#D9F94E] text-[#0D0D0D] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0px_#0D0D0D]"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Scan Cabinet</span>
          </Link>

          <Link
            href="/new"
            className={`inline-flex items-center gap-1.5 border-[1.5px] border-[#0D0D0D] px-3 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider transition-all ${
              isNew
                ? "bg-[#FF3B1F] text-[#FAF8F3] shadow-[3px_3px_0px_#0D0D0D]"
                : "bg-[#0D0D0D] text-[#FAF8F3] hover:bg-[#FF3B1F]"
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden xs:inline sm:inline">New Recipe</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
