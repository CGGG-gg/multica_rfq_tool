import { useState, useCallback } from "react";

export interface ToastData {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "destructive";
}

const toasts: ToastData[] = [];
let listeners: (() => void)[] = [];

function notify() {
  listeners.forEach((l) => l());
}

export function toast(data: Omit<ToastData, "id">) {
  const id = Math.random().toString(36).substring(2, 9);
  toasts.push({ ...data, id });
  notify();
  // Auto remove after 3s
  setTimeout(() => {
    const idx = toasts.findIndex((t) => t.id === id);
    if (idx >= 0) {
      toasts.splice(idx, 1);
      notify();
    }
  }, 3000);
}

export function useToast() {
  const [, setTick] = useState(0);

  const rerender = useCallback(() => setTick((t) => t + 1), []);

  // Register listener
  useState(() => {
    listeners.push(rerender);
    return () => {
      listeners = listeners.filter((l) => l !== rerender);
    };
  });

  const showToast = useCallback((data: Omit<ToastData, "id">) => {
    toast(data);
  }, []);

  return {
    toast: showToast,
    toasts: [...toasts],
  };
}

// For sonner compatibility
export { toasts };
