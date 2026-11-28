import { useEffect, useMemo, useState } from "react";
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import { imageDocId, imageLookup } from "../lib/exerciseImages";

// exerciseImages/{orgId}_{exerciseId} = { orgId, name, data, updatedAt, updatedBy }. Staff of the organization only.
export function useExerciseImages(orgId) {
  const [list, setList] = useState([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!orgId) return undefined;
    return onSnapshot(
      query(collection(db, "exerciseImages"), where("orgId", "==", orgId)),
      (snap) => {
        setList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setError(false);
      },
      () => setError(true),
    );
  }, [orgId]);
  const imageFor = useMemo(() => imageLookup(list), [list]);
  return { list, error, imageFor };
}

export const saveExerciseImage = (orgId, name, data) =>
  setDoc(doc(db, "exerciseImages", imageDocId(orgId, name)), {
    orgId,
    name: name.trim(),
    data,
    updatedAt: serverTimestamp(),
    updatedBy: auth.currentUser?.uid || "",
  });

export const removeExerciseImage = (orgId, name) => deleteDoc(doc(db, "exerciseImages", imageDocId(orgId, name)));
