import { trpc } from "@/lib/trpc";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";
import App from "./App";
import { apiUrl, getOrCreateDeviceId } from "./lib/device";
import { DEVICE_ID_HEADER } from "@shared/device";
import "./index.css";

const queryClient = new QueryClient();

async function boot() {
  const deviceId = await getOrCreateDeviceId();

  if (Capacitor.isNativePlatform()) {
    try {
      await StatusBar.setStyle({ style: Style.Light });
    } catch {
      // Status bar plugin is unavailable on web.
    }
  }

  const trpcClient = trpc.createClient({
    links: [
      httpBatchLink({
        url: apiUrl("/api/trpc"),
        transformer: superjson,
        headers() {
          return {
            [DEVICE_ID_HEADER]: deviceId,
          };
        },
        fetch(input, init) {
          return globalThis.fetch(input, {
            ...(init ?? {}),
            credentials: "include",
          });
        },
      }),
    ],
  });

  createRoot(document.getElementById("root")!).render(
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </trpc.Provider>
  );
}

boot().catch((error) => {
  console.error("Failed to start SHELF LIFE", error);
});
