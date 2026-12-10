import { useCallback, useState } from "react";

/** useState that survives reloads via localStorage. Falls back silently if storage is unavailable. */
export function usePersistentState<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* private mode or quota: keep the in-memory value */
      }
    },
    [key],
  );

  return [value, update];
}
