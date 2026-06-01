"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      closeButton
      richColors={false}
      position="top-right"
      visibleToasts={3}
      toastOptions={{
        duration: 3500,
        classNames: {
          toast:
            "border-border bg-card text-card-foreground shadow-lg shadow-slate-900/10",
          title: "text-sm font-semibold",
          description: "text-xs text-muted-foreground",
          actionButton: "bg-primary text-primary-foreground",
          cancelButton: "bg-muted text-muted-foreground",
          closeButton: "border-border bg-card text-muted-foreground",
          success: "border-emerald-200",
          error: "border-red-200",
          warning: "border-orange-200",
          info: "border-primary/20",
        },
      }}
    />
  );
}
