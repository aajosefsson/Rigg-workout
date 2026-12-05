import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../firebase";

// The organization's saved session templates (templates/{id} = { name, title, blocks, ... }), for quick picking in the calendar
export function useSessionTemplates(orgId) {
  const [list, setList] = useState([]);
  useEffect(() => {
    if (!orgId) return undefined;
    return onSnapshot(
      query(collection(db, "templates"), where("orgId", "==", orgId)),
      (snap) =>
        setList(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(a.name).localeCompare(String(b.name), "sv")),
        ),
      () => setList([]),
    );
  }, [orgId]);
  return list;
}
