"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import Link from "next/link";

import { Pop, Press } from "./motion";
import { useToast } from "./toast";
import { browserClient } from "../../lib/supabase/client";

/**
 * The bell beside the avatar: what happened to you while you were elsewhere.
 *
 * Read straight from the browser under the reader's own session. The table's
 * policy only ever returns somebody's own notes, so there is nothing a server
 * round trip would add except latency on every page.
 *
 * Live through Realtime, so an invitation that arrives while somebody is
 * reading a hackathon lights the bell then rather than on their next click. A
 * note that arrives live is also said once in a toast, because a badge
 * changing in the corner is easy to miss and the toast is not.
 */

interface Note {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  created_at: string;
  read_at: string | null;
}

const SHOWN = 20;
const COLUMNS = "id, kind, title, body, href, created_at, read_at";

export function NotificationBell({ userId }: { userId: string }) {
  const toast = useToast();
  const [notes, setNotes] = useState<Note[]>([]);
  const [open, setOpen] = useState(false);
  /* Read the moment the list is opened: seeing a note in the list is reading
     it. Their dots stay until the list closes, so it is still clear which ones
     are new. */
  const [justRead, setJustRead] = useState<string[]>([]);
  const holder = useRef<HTMLDivElement>(null);

  const unread = notes.filter((note) => note.read_at === null).length;

  const load = useCallback(async () => {
    const db = browserClient();

    if (db === null) {
      return;
    }

    const query = () =>
      db.from("notifications").select(COLUMNS).order("created_at", { ascending: false }).limit(SHOWN);

    /* Cleared notes stay out of the list. A database without the column yet
       still gets a bell, just one that cannot be cleared. */
    const cleared = await query().is("dismissed_at", null);
    const { data } = cleared.error === null ? cleared : await query();

    if (data !== null) {
      setNotes(data as Note[]);
    }
  }, []);

  useEffect(() => {
    void load();

    const db = browserClient();

    if (db === null) {
      return;
    }

    const channel = db
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient=eq.${userId}`,
        },
        (change) => {
          const note = change.new as Note;

          setNotes((all) => [note, ...all.filter((one) => one.id !== note.id)].slice(0, SHOWN));
          toast(note.title);
        },
      )
      .subscribe();

    /* Back to a tab that sat in the background. A socket that dropped while
       the laptop slept says nothing about what it missed. */
    function returned() {
      if (document.visibilityState === "visible") {
        void load();
      }
    }

    document.addEventListener("visibilitychange", returned);

    return () => {
      document.removeEventListener("visibilitychange", returned);
      void db.removeChannel(channel);
    };
  }, [userId, load, toast]);

  useEffect(() => {
    if (!open) {
      setJustRead([]);
      return;
    }

    function away(event: MouseEvent) {
      if (!holder.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function markRead(ids: string[]) {
    const db = browserClient();

    if (db === null || ids.length === 0) {
      return;
    }

    const now = new Date().toISOString();

    /* Optimistic. Marking read is not a decision anybody waits on, and a list
       that keeps its dots until a round trip finishes reads as broken. */
    setNotes((all) => all.map((note) => (ids.includes(note.id) ? { ...note, read_at: now } : note)));

    await db.from("notifications").update({ read_at: now }).in("id", ids);
  }

  const unreadIds = notes.filter((note) => note.read_at === null).map((note) => note.id);

  async function clearAll() {
    const db = browserClient();
    const ids = notes.map((note) => note.id);

    if (db === null || ids.length === 0) {
      return;
    }

    const kept = notes;
    const now = new Date().toISOString();

    setNotes([]);

    const { error } = await db
      .from("notifications")
      .update({ dismissed_at: now, read_at: now })
      .in("id", ids);

    /* Put them back rather than pretend: a list that empties and refills on
       the next visit reads as a bug. */
    if (error !== null) {
      setNotes(kept);
      toast("The notifications could not be cleared.");
    }
  }

  return (
    <div ref={holder} className="relative">
      <Press>
        <button
          type="button"
          onClick={() => {
            if (open) {
              setOpen(false);
              return;
            }

            setJustRead(unreadIds);
            setOpen(true);
            void markRead(unreadIds);
          }}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
          className="relative grid size-10 place-items-center rounded-full text-ink ring-1 ring-inset ring-rule transition-colors duration-150 ease-settle hover:bg-paper-sunk"
        >
          <Bell />

          {unread > 0 && (
            <span className="absolute -right-1 -top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-danger px-1 text-[0.6875rem] font-bold leading-none text-paper ring-2 ring-paper">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </Press>

      <Pop open={open} className="absolute right-0 top-13 z-20 w-[min(22rem,calc(100vw-2rem))] origin-top-right">
        <div className="overflow-hidden rounded-[1rem] bg-paper shadow-[0_18px_40px_-24px_oklch(19%_0.008_60/0.5)] ring-1 ring-rule">
          <div className="flex items-center justify-between border-b border-rule px-4 py-3">
            <p className="text-[1rem] font-semibold text-ink">Notifications</p>

            {notes.length > 0 && (
              <button
                type="button"
                onClick={() => void clearAll()}
                className="label rounded-full px-2.5 py-1 text-ink-soft transition-colors duration-150 ease-settle hover:bg-paper-sunk hover:text-ink"
              >
                Clear all
              </button>
            )}
          </div>

          {notes.length === 0 ? (
            <p className="px-4 py-10 text-center text-[0.9375rem] text-ink-soft">
              Nothing yet. Invitations, team requests and application decisions show up here.
            </p>
          ) : (
            <ul className="max-h-[24rem] overflow-y-auto py-1">
              {notes.map((note) => (
                <li key={note.id}>
                  <Row
                    note={note}
                    fresh={note.read_at === null || justRead.includes(note.id)}
                    onOpen={() => {
                      setOpen(false);

                      if (note.read_at === null) {
                        void markRead([note.id]);
                      }
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </Pop>
    </div>
  );
}

function Row({ note, fresh, onOpen }: { note: Note; fresh: boolean; onOpen: () => void }) {
  const inside = (
    <>
      <span
        aria-hidden
        className={`mt-1.5 size-2 shrink-0 rounded-full ${fresh ? "bg-danger" : "bg-transparent"}`}
      />

      <span className="min-w-0 flex-1">
        <span className={`block text-[0.9375rem] leading-snug text-ink ${fresh ? "font-semibold" : ""}`}>
          {note.title}
        </span>

        {note.body !== null && (
          <span className="mt-0.5 block text-[0.875rem] leading-snug text-ink-soft">{note.body}</span>
        )}

        <span className="mt-1 block text-[0.75rem] text-ink-faint">{ago(note.created_at)}</span>
      </span>
    </>
  );

  const shape =
    "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-150 ease-settle hover:bg-paper-sunk";

  return note.href !== null ? (
    <Link href={note.href} onClick={onOpen} className={shape}>
      {inside}
    </Link>
  ) : (
    <button type="button" onClick={onOpen} className={shape}>
      {inside}
    </button>
  );
}

/** "3 min ago" rather than a timestamp: what matters is how fresh it is. */
function ago(when: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(when).getTime()) / 1000);

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  if (seconds < 604_800) return `${Math.floor(seconds / 86_400)} d ago`;

  return new Date(when).toLocaleDateString();
}

function Bell() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-5" aria-hidden>
      <path
        d="M5 8a5 5 0 0 1 10 0c0 3.5 1.2 5 1.8 5.6a.4.4 0 0 1-.3.7H3.5a.4.4 0 0 1-.3-.7C3.8 13 5 11.5 5 8Z"
        strokeLinejoin="round"
      />
      <path d="M8 16.5a2.1 2.1 0 0 0 4 0" strokeLinecap="round" />
    </svg>
  );
}
