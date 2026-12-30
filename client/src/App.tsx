import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

const CabinetScan = lazy(() => import("./pages/CabinetScan"));
const RecipeEditor = lazy(() => import("./pages/RecipeEditor"));
const RecipeDetail = lazy(() => import("./pages/RecipeDetail"));
const Privacy = lazy(() => import("./pages/Privacy"));

function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F4EE] font-mono-tech text-xs uppercase tracking-widest text-[#666157]">
      LOADING SHELF...
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Switch>
        <Route path={"/"} component={Home} />
        <Route path={"/scan"} component={CabinetScan} />
        <Route path={"/new"} component={RecipeEditor} />
        <Route path={"/recipe/:id/edit"} component={RecipeEditor} />
        <Route path={"/recipe/:id"} component={RecipeDetail} />
        <Route path={"/privacy"} component={Privacy} />
        <Route path={"/404"} component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster position="bottom-right" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
