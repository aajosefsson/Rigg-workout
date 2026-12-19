// ─── Rehab helpers ─────────────────────────────────────────────────────────────
// Shown wherever a patient or a physio can write free text: no health data lives in this app.
export const NO_HEALTH_DATA_TEXT =
  "Don't write sensitive health information here. Diagnoses and anything that belongs in the medical record stays in Cosmic.";

// Where each kind of user starts after logging in
export const homeFor = (role) =>
  role === "admin" || role === "coach"
    ? "dashboard"
    : role === "physio"
      ? "patients"
      : role === "patient"
        ? "myrehab"
        : role === "member"
          ? "myplan"
          : "member";

// Roles that land on their own page when the app is first opened (everyone else lands on Home)
export const landsOnOwnPage = (role) =>
  role === "member" || role === "physio" || role === "patient";

// When a new invite stops working: seven days from now (in milliseconds)
export const inviteExpiryMs = () => Date.now() + 7 * 86400000;
