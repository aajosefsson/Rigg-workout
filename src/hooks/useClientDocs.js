import { useEffect, useState } from "react";
import { addDoc, updateDoc, deleteDoc, doc, collection, onSnapshot, query, where, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

// Live list of one client's documents in a collection (goals, measurements, notes). Staff only.
export function useClientDocs(coll, client, profile) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const q = query(
      collection(db, coll),
      where("orgId", "==", profile.orgId),
      where("clientId", "==", client.id),
      where("coachId", "==", client.coachId),
    );
    return onSnapshot(
      q,
      (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => setErr("Could not load. Check the Firestore rules."),
    );
  }, [coll, client.id, client.coachId, profile.orgId]);
  return { items, err };
}

// Add (id = null) or change a document
export async function saveClientDoc(coll, id, client, profile, authUser, data) {
  if (id) {
    await updateDoc(doc(db, coll, id), { ...data, updatedAt: serverTimestamp(), updatedBy: authUser.uid });
    return id;
  }
  const ref = await addDoc(collection(db, coll), {
    ...data,
    orgId: profile.orgId,
    clientId: client.id,
    coachId: client.coachId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: authUser.uid,
  });
  return ref.id;
}

export const removeClientDoc = (coll, id) => deleteDoc(doc(db, coll, id));
