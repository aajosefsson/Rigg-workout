import { useState } from "react";
import "../clientprofile.css";
import { ClientPlan } from "../views/ClientPlan";
import { PlanCheckInsDialog } from "./PlanCheckInsDialog";
import { ClientConsultation } from "./ClientConsultation";
import { ClientGoals } from "./ClientGoals";
import { ClientMeasurements } from "./ClientMeasurements";
import { ClientNotes } from "./ClientNotes";
import { Icon } from "./Icon";

// The menu entries. `ready: false` ones are not shown until they are built.
const SECTIONS = [
  { key: "overview", label: "Overview", ready: true },
  { key: "plan", label: "Plan", ready: true },
  { key: "results", label: "Results", ready: true },
  { key: "measurements", label: "Measurements", ready: true },
  { key: "goals", label: "Goals", ready: true },
  { key: "consultation", label: "Consultation", ready: true },
  { key: "checkins", label: "Check-ins", ready: true },
  { key: "notes", label: "Notes", ready: true },
];

// A client's page: header, a side menu and the chosen section
export function ClientProfile({ client, profile, authUser, coachName, allClients = [], focus = null, onBack }) {
  const [section, setSection] = useState(focus ? focus.section || "plan" : "overview");
  const [planCi, setPlanCi] = useState(false);
  const copyOptions = allClients.some((c) => c.id === client.id) ? allClients : [client, ...allClients];

  return (
    <div className="page" style={{ position: "relative", zIndex: 1, maxWidth: "1500px" }}>
      <button className="btn btn-ghost btn-sm mb-3" onClick={onBack}><Icon name="caretLeft" /> All clients</button>
      <div className="cp-head">
        <div>
          <h1 className="cp-name">{client.name}</h1>
          <p className="muted small">{client.email} · Coach: {coachName}</p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setPlanCi(true)}>+ Plan check-ins</button>
      </div>
      {planCi && (
        <PlanCheckInsDialog clients={copyOptions} preselected={[client.id]} profile={profile} authUser={authUser} onClose={() => setPlanCi(false)} />
      )}

      <div className="cp-layout">
        <nav className="cp-menu" aria-label="Client sections">
          {SECTIONS.filter((s) => s.ready).map((s) => (
            <button key={s.key} type="button" className="cp-item" aria-current={section === s.key ? "page" : undefined} onClick={() => setSection(s.key)}>
              {s.label}
            </button>
          ))}
        </nav>
        <div className="cp-content">
          <ClientPlan
            client={client}
            profile={profile}
            authUser={authUser}
            coachName={coachName}
            allClients={allClients}
            section={section}
            onSection={setSection}
            focus={focus}
            onPlanCheckIns={() => setPlanCi(true)}
          />
          {section === "measurements" && <ClientMeasurements client={client} profile={profile} authUser={authUser} />}
          {section === "goals" && <ClientGoals client={client} profile={profile} authUser={authUser} />}
          {section === "notes" && <ClientNotes client={client} profile={profile} authUser={authUser} />}
          {section === "consultation" && <ClientConsultation client={client} profile={profile} authUser={authUser} />}
        </div>
      </div>
    </div>
  );
}
