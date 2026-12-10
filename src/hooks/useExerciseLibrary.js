import { useMemo, useSyncExternalStore } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { videoLookup } from "../lib/exercises";

// exercises/{id} = { name, videoUrl, updatedAt }. Public to read (Home needs it), admin-only to write.
// One shared listener for the whole app, so many editors can use the library without many connections.
let state = { list: [], error: false };
const listeners = new Set();
let unsub = null;

const emit = (next) => {
  state = next;
  listeners.forEach((l) => l());
};
const start = () => {
  unsub = onSnapshot(
    collection(db, "exercises"),
    (snap) =>
      emit({
        list: snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(a.name).localeCompare(String(b.name), "sv")),
        error: false,
      }),
    () => emit({ ...state, error: true }),
  );
};
const subscribe = (l) => {
  listeners.add(l);
  if (!unsub) start();
  return () => {
    listeners.delete(l);
    if (!listeners.size && unsub) {
      unsub();
      unsub = null;
    }
  };
};
const getSnapshot = () => state;

export function useExerciseLibrary() {
  const { list, error } = useSyncExternalStore(subscribe, getSnapshot);
  const videoFor = useMemo(() => videoLookup(list), [list]);
  return { list, error, videoFor };
}
