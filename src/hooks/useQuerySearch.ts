import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Debounced search state synced with the ?q= URL parameter.
 *
 * - typing updates `text` immediately; `applied` follows after `debounceMs`
 * - `apply()` applies immediately (Enter / Search button), `clear()` resets
 * - `?q=` is written with `replace` so typing never spams the history, and
 *   back/forward (or an incoming ?q= link) restore the box in both directions
 */
export function useQuerySearch(debounceMs = 300) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = searchParams.get("q") ?? "";
  const [text, setText] = useState(urlQ);
  const [applied, setApplied] = useState(urlQ);

  /* Debounce: applied follows text unless they already agree. */
  useEffect(() => {
    if (text === applied) return;
    const timer = setTimeout(() => setApplied(text.trim()), debounceMs);
    return () => clearTimeout(timer);
  }, [text, applied, debounceMs]);

  /* URL → state: an external change of ?q= (back/forward, links) wins. */
  useEffect(() => {
    if (urlQ !== applied) {
      setText(urlQ);
      setApplied(urlQ);
    }
    // `applied` is deliberately not tracked — only URL changes re-sync.
  }, [urlQ]);

  /* state → URL: keep ?q= in step with what is applied. */
  useEffect(() => {
    if (applied === (searchParams.get("q") ?? "")) return;
    const next = new URLSearchParams(searchParams);
    if (applied) next.set("q", applied);
    else next.delete("q");
    setSearchParams(next, { replace: true });
    // single-purpose sync; extra deps would re-run the write
  }, [applied]);

  /** Apply the current text immediately (Enter / Search button). */
  const apply = () => setApplied(text.trim());
  /** Clear the box and the applied search. */
  const clear = () => {
    setText("");
    setApplied("");
  };

  return { text, setText, applied, apply, clear };
}
