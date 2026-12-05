// ─── Consultation form: the questions, and what counts as answered ─────────────
// Based on "Konsultationsformulär – nya klienter". The coach fills it in with the client at the
// first meeting. Types: text (free answer), scale (1–5 plus a note), yesno (with a note), check (ticked or not).
export const MAX_ANSWER = 2000;
export const MAX_ANSWERS = 300;
export const SCALE = [1, 2, 3, 4, 5];

const t = (id, text) => ({ id, text, type: "text" });
const sc = (id, text) => ({ id, text, type: "scale" });

export const TYPES = { text: "Text", scale: "Scale 1–5", yesno: "Yes / No" };

// The standard template. Sections are numbered when shown, so titles carry no numbers.
// Sections marked athleteOnly are only shown when the client is marked as an athlete.
export const DEFAULT_TEMPLATE = {
  id: "default",
  name: "Standard consultation",
  sections: [
    {
      id: "basics",
      title: "Grunduppgifter",
      note: "Namn och ålder hämtas från profilen.",
      questions: [t("contact", "Telefon och e-post"), t("source", "Hur hittade klienten dig?"), t("body", "Längd och vikt (valfritt, klienten väljer själv)")],
    },
    {
      id: "daily",
      title: "Vardag och arbete",
      questions: [
        t("job", "Vad arbetar du med?"),
        t("jobActivity", "Hur mycket sitter, står eller rör du dig på jobbet?"),
        t("hours", "Arbetstider, skiftarbete och resor"),
        t("family", "Familj och annat som tar tid i veckan"),
      ],
    },
    {
      id: "background",
      title: "Bakgrund",
      questions: [
        t("past", "Vad har du gjort tidigare? Jobb, idrott och träning"),
        t("now", "Vad gör du idag?"),
        t("training", "Hur tränar du nu: typ, antal pass i veckan, hur länge"),
        t("breaks", "Perioder utan träning och varför"),
        t("worked", "Vad har fungerat bra eller dåligt tidigare?"),
      ],
    },
    {
      id: "health",
      title: "Hälsa och skador",
      note: "Hälsouppgifter är känsliga: fråga bara efter det du behöver. Formuläret ersätter inte medicinsk rådgivning.",
      questions: [
        {
          id: "screening",
          type: "yesno",
          text: "Har en läkare sagt att du har hjärtproblem eller högt blodtryck, eller får du bröstsmärta, yrsel eller andnöd vid ansträngning?",
          warning: "Be personen kontakta läkare innan träningen börjar, och notera det här.",
        },
        t("injuries", "Aktuella skador och smärta: var, sedan när, vad som förvärrar"),
        t("pastInjuries", "Tidigare skador och operationer"),
        t("treatment", "Pågående behandling, till exempel fysio eller läkare"),
        t("conditions", "Medicinska tillstånd och mediciner som påverkar träningen, inklusive graviditet eller postpartum"),
        sc("sleep", "Sömn: timmar och kvalitet, skala 1–5"),
        sc("stress", "Stress, skala 1–5"),
        sc("energy", "Energi i vardagen, skala 1–5"),
        t("food", "Kost: måltidsrytm och vad som är svårast (kort, fördjupa vid ett eget tillfälle)"),
      ],
    },
    {
      id: "goals",
      title: "Målsättning (SMART)",
      note: "Låt klienten formulera målet själv först och bygg sedan ut det steg för steg.",
      questions: [
        t("goalOwn", "Mål med klientens egna ord"),
        t("goalSpecific", "Specifikt: vad vill du uppnå, och vad märker du när du är där?"),
        t("goalMeasurable", "Mätbart: hur mäter vi det? Vikt på ett lyft, tid, antal pass eller en känsla på en skala"),
        t("goalAttractive", "Attraktivt: varför är det viktigt för dig just nu?"),
        t("goalRealistic", "Realistiskt: vad behöver finnas på plats, och vad kan stå i vägen?"),
        t("goalTimebound", "Tidsbundet: till vilket datum ska målet vara nått?"),
        t("goalSub", "Delmål om 4–6 veckor"),
      ],
    },
    {
      id: "conditions",
      title: "Förutsättningar",
      questions: [
        t("perWeek", "Hur många pass i veckan kan du faktiskt lägga?"),
        t("times", "Vilka dagar och tider passar?"),
        t("place", "Utrustning och plats: gym, hemma eller utomhus"),
        t("social", "Tränar du helst själv, i grupp eller med någon bredvid dig?"),
        t("feedback", "Vilken sorts feedback och uppföljning fungerar bäst för dig?"),
      ],
    },
    {
      id: "a_sport",
      title: "Idrott, nivå och säsong",
      athleteOnly: true,
      questions: [
        t("a_sport", "Idrott, gren eller position"),
        t("a_club", "Klubb eller lag, serie och nivå (motion, tävling, elit)"),
        t("a_years", "Hur länge har du hållit på med idrotten?"),
        t("a_season", "Var i säsongen är du: off-season, försäsong eller tävlingsperiod?"),
        t("a_next", "Nästa viktiga tävling eller match, med datum"),
      ],
    },
    {
      id: "a_load",
      title: "Träning och belastning",
      athleteOnly: true,
      questions: [
        t("a_week", "Träning per vecka: sportspecifik, styrka, kondition (pass och timmar)"),
        t("a_planner", "Vem planerar din träning idag, och finns tränare, fysio eller lag som jag ska samarbeta med?"),
        t("a_response", "Hur reagerar kroppen efter hårda pass? Trötthet, värk, sömn"),
        t("a_data", "Följer du puls, HRV eller annan data?"),
        t("a_rest", "Vilodagar och återhämtning i en vanlig vecka"),
      ],
    },
    {
      id: "a_perf",
      title: "Prestation och skador",
      athleteOnly: true,
      questions: [
        t("a_results", "Nuvarande resultat eller testvärden (till exempel 1RM, hopp, sprint, tid)"),
        t("a_weak", "Vad ser du själv som din svagaste länk?"),
        t("a_rehab", "Återkommande skador och rehab: vad är avklarat, och vad känns fortfarande?"),
      ],
    },
    {
      id: "closing",
      title: "Avslut",
      questions: [
        t("worry", "Är du orolig för något, eller finns det något jag borde veta?"),
        t("clientQuestions", "Klientens frågor till dig"),
        t("summary", "Coachens sammanfattning av klientens mål och förutsättningar"),
        t("next", "Nästa steg och datum för första passet"),
      ],
    },
  ],
};

// One card per sport: pick the ones that apply (fixed, not part of the template)
export const SPORTS = [
  { key: "football", title: "Fotboll", prompt: "Position och serie. Matcher och träningar per vecka. Speltid. Tidigare skador i hamstring, ljumske, knä eller fotled. Hur ser sprint och riktningsförändringar ut?" },
  { key: "racket", title: "Racketsporter (tennis, padel, bordtennis)", prompt: "Gren, nivå och eventuell ranking. Timmar spel och träning per vecka. Dominant arm. Tidigare problem med axel, armbåge, handled, rygg eller höft. Antal turneringar per år." },
  { key: "running", title: "Löpning och friidrott", prompt: "Gren och distans. Personbästa, med datum. Kilometer per vecka och underlag. Skor. Tidigare skador, till exempel hälsena, sträckning, löparknä eller stressfraktur. Banpass eller landsväg?" },
  { key: "weightlifting", title: "Tyngdlyftning", prompt: "Ryck och stöt: personbästa och 1RM i knäböj. Viktklass och tävlingsnivå. Teknik du känner dig osäker på. Rörlighet i axlar, handleder och höfter. Har du tränare som följer tekniken?" },
];

export const CONSENT = {
  id: "consent",
  text: "Klienten har fått veta vad som sparas, varför och hur länge, och har samtyckt till att uppgifterna sparas på sin profil.",
};

const textOf = (answers, id) => String(answers?.[id] ?? "").trim();

// Sections shown for this client (athlete sections only for athletes)
export const shownSections = (template, athlete) => template.sections.filter((s) => !s.athleteOnly || athlete);

// How many of the questions have an answer (scale questions count when a number or a note is given)
export function progress(answers, athlete, sports = [], template = DEFAULT_TEMPLATE) {
  let total = 0;
  let done = 0;
  const count = (id, scale) => {
    total++;
    if (textOf(answers, id) || (scale && textOf(answers, id + "_scale"))) done++;
  };
  shownSections(template, athlete).forEach((sec) => sec.questions.forEach((q) => count(q.id, q.type === "scale")));
  if (athlete) sports.forEach((k) => count("sport_" + k));
  count(CONSENT.id);
  return { done, total };
}

export const hasConsent = (answers) => textOf(answers, "consent") === "yes";
// True when any yes/no question that has a warning is answered Yes
export const needsDoctor = (answers, template = DEFAULT_TEMPLATE) =>
  template.sections.some((s) => s.questions.some((q) => q.type === "yesno" && q.warning && textOf(answers, q.id) === "yes"));

// Trim, cap and drop empty answers; at most MAX_ANSWERS entries
export function cleanAnswers(answers) {
  const out = {};
  for (const [k, v] of Object.entries(answers || {})) {
    if (!/^[\w]{1,60}$/.test(k)) continue;
    const val = typeof v === "number" ? v : String(v ?? "").trim().slice(0, MAX_ANSWER);
    if (val === "" || val === 0) continue;
    out[k] = val;
    if (Object.keys(out).length >= MAX_ANSWERS) break;
  }
  return out;
}

// ─── Templates: editing helpers ───
export const MAX_SECTIONS = 30;
export const MAX_QUESTIONS = 150;
const ID_RE = /^\w{1,40}$/;
export const newId = (prefix) => prefix + Math.random().toString(36).slice(2, 8);
const reserved = (id) => id === "consent" || /_(scale|note)$/.test(id) || id.startsWith("sport_");

// Move item i up (-1) or down (+1); returns a new list
export function moveItem(list, i, dir) {
  const j = i + dir;
  if (j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

// Checks a template and returns a tidy copy. ok=false gives a list of plain-language problems.
export function cleanTemplate(tpl) {
  const errors = [];
  const secs = Array.isArray(tpl?.sections) ? tpl.sections : [];
  if (secs.length === 0) errors.push("Add at least one section.");
  if (secs.length > MAX_SECTIONS) errors.push(`At most ${MAX_SECTIONS} sections.`);
  const seen = new Set();
  const seenQ = new Set();
  let total = 0;
  const sections = secs.map((s, i) => {
    const title = String(s.title || "").trim();
    if (!title) errors.push(`Section ${i + 1} needs a title.`);
    if (title.length > 80) errors.push(`Section ${i + 1}: the title is too long (max 80).`);
    const note = String(s.note || "").trim();
    if (note.length > 300) errors.push(`Section ${i + 1}: the note is too long (max 300).`);
    if (!ID_RE.test(s.id || "") || seen.has(s.id)) errors.push(`Section ${i + 1} has a bad id.`);
    seen.add(s.id);
    const questions = (s.questions || []).map((q, k) => {
      total++;
      const text = String(q.text || "").trim();
      if (!text) errors.push(`Section ${i + 1}, question ${k + 1} is empty.`);
      if (text.length > 300) errors.push(`Section ${i + 1}, question ${k + 1} is too long (max 300).`);
      if (!ID_RE.test(q.id || "") || reserved(q.id) || seenQ.has(q.id)) errors.push(`Section ${i + 1}, question ${k + 1} has a bad id.`);
      seenQ.add(q.id);
      const type = q.type in TYPES ? q.type : "text";
      const out = { id: q.id, text, type };
      if (type === "yesno" && q.warning) out.warning = String(q.warning).trim().slice(0, 300);
      return out;
    });
    const out = { id: s.id, title, questions };
    if (note) out.note = note;
    if (s.athleteOnly) out.athleteOnly = true;
    return out;
  });
  if (total > MAX_QUESTIONS) errors.push(`At most ${MAX_QUESTIONS} questions.`);
  return { ok: errors.length === 0, errors, value: errors.length === 0 ? { sections } : null };
}

// Prospects: people who are not clients (yet)
export const looksLikeEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "").trim());
export function cleanProspect({ name, email, phone, note }) {
  const errors = {};
  const n = String(name || "").trim();
  const e = String(email || "").trim();
  if (!n) errors.name = "Add a name.";
  else if (n.length > 80) errors.name = "Name is too long (max 80).";
  if (e && !looksLikeEmail(e)) errors.email = "That email does not look right.";
  const ok = Object.keys(errors).length === 0;
  return {
    ok,
    errors,
    value: ok ? { name: n, email: e, emailLower: e.toLowerCase(), phone: String(phone || "").trim().slice(0, 40), note: String(note || "").trim().slice(0, 500) } : null,
  };
}
export const PROSPECT_STATUS = { new: "New", invited: "Invited", converted: "Now a client", archived: "Archived" };
