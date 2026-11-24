"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

/**
 * A short note in the corner that something worked.
 *
 * Mounted once in the layout, so a note raised just before a navigation is
 * still on screen after it: creating a profile sends somebody to the profile
 * they made, and the note saying it was created has to survive the trip.
 */

type Tone = "success" | "error";

interface Toast {
  id: number;
  text: string;
  tone: Tone;
}

const Context = createContext<((text: string, tone?: Tone) => void) | null>(null);

/** How long a note stays before it goes on its own. */
const SHOWN_FOR_MS = 4_000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const still = useReducedMotion();

  const dismiss = useCallback((id: number) => {
    setToasts((all) => all.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (text: string, tone: Tone = "success") => {
      const id = Date.now() + Math.random();

      setToasts((all) => [...all, { id, text, tone }]);
      window.setTimeout(() => dismiss(id), SHOWN_FOR_MS);
    },
    [dismiss],
  );

  const value = useMemo(() => show, [show]);

  return (
    <Context.Provider value={value}>
      {children}

      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2 px-4"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={still ? false : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={still ? { opacity: 0 } : { opacity: 0, y: 8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto flex items-center gap-3 rounded-[1rem] bg-ink py-3 pl-4 pr-3 text-[0.9375rem] text-paper shadow-[0_12px_32px_rgb(0_0_0/0.18)]"
            >
              <span
                className={`grid size-5 shrink-0 place-items-center rounded-full text-paper ${
                  toast.tone === "error" ? "bg-danger" : "bg-verified"
                }`}
              >
                {toast.tone === "error" ? (
                  <span aria-hidden className="text-[0.75rem] font-bold leading-none">!</span>
                ) : (
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className="size-3" aria-hidden>
                    <path d="m4 8.5 2.5 2.5L12 5.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </span>

              {toast.text}

              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss"
                className="grid size-7 place-items-center rounded-full text-paper/60 transition-colors hover:bg-paper/10 hover:text-paper"
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-3.5" aria-hidden>
                  <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
                </svg>
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Context.Provider>
  );
}

export function useToast(): (text: string, tone?: Tone) => void {
  const show = useContext(Context);

  if (show === null) {
    throw new Error("useToast was called outside the provider");
  }

  return show;
}
