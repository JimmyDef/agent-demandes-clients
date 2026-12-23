"use client";

import { useSyncExternalStore } from "react";

/** Ce que le visiteur a déjà traité, gardé dans son navigateur. Rien ne part nulle part. */
export type Outcome = "sent" | "manual" | "ignored";
type Handled = Record<string, Outcome>;

const KEY = "demandes-traitees";
const NOTHING: Handled = {};
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Handled } = { raw: null, value: NOTHING };

function read(): Handled {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    try {
      cache = { raw, value: raw ? (JSON.parse(raw) as Handled) : NOTHING };
    } catch {
      cache = { raw, value: NOTHING };
    }
  }
  return cache.value;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useHandled(): Handled {
  return useSyncExternalStore(subscribe, read, () => NOTHING);
}

export function setHandled(id: string, outcome: Outcome | null) {
  const next = { ...read() };
  if (outcome) next[id] = outcome;
  else delete next[id];
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}
