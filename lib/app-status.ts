import { useSyncExternalStore } from "react";
import { apiRequest } from "./api/client";

/** What an admin has switched on or off for the website and the mobile app. */
export type AppStatus = {
  announcement: string;
  maintenance_enabled: boolean;
  maintenance_message: string;
  registration_enabled: boolean;
  ai_enabled: boolean;
  import_enabled: boolean;
};

const CHECK_EVERY_MS = 60_000;
const everythingOn: AppStatus = {
  announcement: "",
  maintenance_enabled: false,
  maintenance_message: "",
  registration_enabled: true,
  ai_enabled: true,
  import_enabled: true,
};

let status = everythingOn;
let timer: number | undefined;
const listeners = new Set<() => void>();

async function check(): Promise<void> {
  try {
    const { data } = await apiRequest<{ data: AppStatus }>("/app-status", { auth: false });
    if (JSON.stringify(data) === JSON.stringify(status)) return;
    status = data;
    listeners.forEach((listener) => listener());
  } catch {
    // Without an answer, nothing changes. The server still guards what is off.
  }
}

const checkNow = () => void check();

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    checkNow();
    timer = window.setInterval(checkNow, CHECK_EVERY_MS);
    window.addEventListener("focus", checkNow);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(timer);
      window.removeEventListener("focus", checkNow);
    }
  };
}

export function useAppStatus(): AppStatus {
  return useSyncExternalStore(subscribe, () => status, () => everythingOn);
}
