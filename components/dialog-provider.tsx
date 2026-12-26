"use client";

import { createContext, useCallback, useMemo, useRef, useState, type ReactNode, type FC } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface DialogOptions {
  id?: string;
  open?: boolean;
  title?: string;
  description?: string;
  content?: FC<any>;
  contentProps?: Record<string, unknown>;
  actions?: FC<any>;
  containerProps?: React.HTMLAttributes<HTMLDivElement>;
  /** false = no close button, Escape or outside click (e.g. the age gate) */
  dismissible?: boolean;
  showCloseButton?: boolean;
  /** when set, the caller decides whether a dismiss closes the dialog */
  onDismiss?: () => void;
}

interface DialogContextType {
  /** opens a dialog on top of the stack and returns its id */
  show: (options: Omit<DialogOptions, "id" | "open">) => string;
  /** closes the dialog with this id, or the top one */
  hide: (id?: string) => void;
  /** changes any option of one dialog */
  update: (id: string, patch: Partial<DialogOptions>) => void;
  updateProps: (newProps: Record<string, unknown>) => void;
}

export const DialogContext = createContext<DialogContextType | undefined>(undefined);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<DialogOptions[]>([]);
  const counter = useRef(0);

  const show = useCallback((options: Omit<DialogOptions, "id" | "open">) => {
    const id = `dialog-${++counter.current}`;
    setStack((prev) => [...prev, { ...options, id, open: true }]);
    return id;
  }, []);

  const close = useCallback((id?: string) => {
    setStack((prev) => {
      const target = id ?? [...prev].reverse().find((d) => d.open)?.id;
      return prev.map((d) => (d.id === target ? { ...d, open: false } : d));
    });
  }, []);

  const update = useCallback((id: string, patch: Partial<DialogOptions>) => {
    setStack((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }, []);

  const updateProps = useCallback((newProps: Record<string, unknown>) => {
    setStack((prev) => {
      const at = prev.map((d) => d.open).lastIndexOf(true);
      if (at < 0) return prev;
      return prev.map((d, i) => (i === at ? { ...d, contentProps: { ...d.contentProps, ...newProps } } : d));
    });
  }, []);

  const value = useMemo(() => ({ show, hide: close, update, updateProps }), [show, close, update, updateProps]);

  return (
    <DialogContext.Provider value={value}>
      {children}

      {stack.map((d) => {
        const Component = d.content;
        const Actions = d.actions;
        const dismissible = d.dismissible !== false;

        return (
          <Dialog
            key={d.id}
            open={d.open}
            onOpenChange={(open, details) => {
              // Using the upload or download panel is not a click "outside" the dialog.
              const target = details.event.target;
              if (!open && details.reason === "outside-press" && target instanceof Element && target.closest("[data-transfers]")) return details.cancel();
              if (!open && dismissible) (d.onDismiss ?? (() => close(d.id)))();
            }}
            // unmount only after the close animation has finished
            onOpenChangeComplete={(open) => { if (!open) setStack((prev) => prev.filter((x) => x.id !== d.id)); }}
          >
            <DialogContent
              {...d.containerProps}
              showCloseButton={dismissible && d.showCloseButton !== false}
              className={cn("flex flex-col overflow-hidden", d.containerProps?.className)}
              style={{ maxHeight: "calc(100dvh - 4rem)", ...d.containerProps?.style }}
            >
              {d.title && (
                <DialogHeader className="flex-shrink-0">
                  <DialogTitle>{d.title}</DialogTitle>
                  {d.description && <DialogDescription>{d.description}</DialogDescription>}
                </DialogHeader>
              )}

              <div data-scroll-root className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {Component ? <Component {...d.contentProps} /> : null}
              </div>

              {Actions && (
                <DialogFooter className="flex-shrink-0 border-t pt-4">
                  <Actions {...d.contentProps} />
                </DialogFooter>
              )}
            </DialogContent>
          </Dialog>
        );
      })}
    </DialogContext.Provider>
  );
}
