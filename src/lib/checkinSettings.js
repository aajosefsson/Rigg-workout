import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { DEFAULT_QUESTIONS, cleanQuestions } from "./checkins";

// The organization's saved default questions, or the built-in ones
export async function loadDefaultQuestions(orgId) {
  try {
    const s = await getDoc(doc(db, "checkInSettings", orgId));
    const qs = s.exists() ? cleanQuestions(s.data().questions) : [];
    return qs.length ? qs : DEFAULT_QUESTIONS;
  } catch {
    return DEFAULT_QUESTIONS;
  }
}
