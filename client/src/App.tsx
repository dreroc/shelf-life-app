import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense, useEffect } from "react";
import { toast } from "sonner";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { loginErrorMessage } from "./const";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

const CabinetScan = lazy(() => import("./pages/CabinetScan"));
const RecipeEditor = lazy(() => import("./pages/RecipeEditor"));
const RecipeDetail = lazy(() => import("./pages/RecipeDetail"));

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
        <Route path={"/404"} component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  useEffect(() => {
    const message = loginErrorMessage();
    if (message) toast.error(message);
  }, []);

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
