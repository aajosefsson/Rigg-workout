import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../firebase";

// The consultation templates shared inside the organization
export function useConsultationTemplates(orgId) {
  const [templates, setTemplates] = useState([]);
  const [err, setErr] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const q = query(collection(db, "consultationTemplates"), where("orgId", "==", orgId));
    return onSnapshot(
      q,
      (s) => {
        setTemplates(
          s.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(a.name).localeCompare(String(b.name), "sv")),
        );
        setLoaded(true);
      },
      () => {
        setErr("Could not load templates. Check the Firestore rules.");
        setLoaded(true);
      },
    );
  }, [orgId]);
  return { templates, err, loaded };
}
