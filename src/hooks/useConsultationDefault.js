import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";

// Which template new consultations start with ("" = the built-in standard)
export function useConsultationDefault(orgId) {
  const [state, setState] = useState({ defaultId: "", loaded: false });
  useEffect(
    () =>
      onSnapshot(
        doc(db, "consultationSettings", orgId),
        (s) => setState({ defaultId: s.exists() ? s.data().defaultTemplateId || "" : "", loaded: true }),
        () => setState({ defaultId: "", loaded: true }),
      ),
    [orgId],
  );
  return state;
}
