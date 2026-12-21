import { useState, useEffect } from "react";
import "./styles.css";
import { auth } from "./firebase";
import { signOut } from "firebase/auth";
import { roleLabel, readInviteParam } from "./lib/invites";
import { homeFor, landsOnOwnPage } from "./lib/rehab";
import { migrateLegacyResults } from "./lib/legacyMigration";
import { useAuthProfile } from "./hooks/useAuthProfile";
import { usePlanning } from "./hooks/usePlanning";
import { GrainBg } from "./components/GrainBg";
import { Logo } from "./components/Logo";
import { ErrorBanner } from "./components/ErrorBanner";
import { NoAccess } from "./components/NoAccess";
import { AccountNotice } from "./components/AccountNotice";
import { DeactivatedNotice } from "./components/DeactivatedNotice";
import { LoginView } from "./views/LoginView";
import { RegisterView } from "./views/RegisterView";
import { ClientsView } from "./views/ClientsView";
import { ProgramsView } from "./views/ProgramsView";
import { DashboardView } from "./views/DashboardView";
import { MyPlanView } from "./views/MyPlanView";
import { PatientsView } from "./views/PatientsView";
import { MyRehabView } from "./views/MyRehabView";
import { MemberView } from "./views/MemberView";
import { AdminView } from "./views/admin/AdminView";

export default function App() {
  const [view, setView] = useState(() =>
    readInviteParam() ? "register" : "start",
  );
  const [inviteCode, setInviteCode] = useState(() => readInviteParam());
  const [pendingClientId, setPendingClientId] = useState(null); // opened from the dashboard
  const [pendingTarget, setPendingTarget] = useState(null); // {workoutId, block}: the session to open for that client
  const {
    registeringRef,
    authReady,
    authUser,
    profile,
    org,
    profileError,
    profileLoading,
    setProfileLoading,
    loadProfile,
  } = useAuthProfile();

  const finishRegistration = async () => {
    registeringRef.current = false;
    setProfileLoading(true);
    await loadProfile(auth.currentUser);
    setProfileLoading(false);
    try {
      window.history.replaceState({}, "", window.location.pathname);
    } catch {
      // only tidies the ?invite= from the address bar; harmless if the browser refuses
    }
    setInviteCode("");
    setView("login"); // derived routing sends the new user to their role's home
  };

  const role = profile ? profile.role : null;
  const logout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.warn("Sign out failed:", err);
    }
    setView("member");
  };
  const isAdminUser =
    role === "admin" && !(profile && profile.active === false);
  const [migration, setMigration] = useState(null); // {status: "running" | "done" | "error", count}
  const {
    periods,
    activePeriodId,
    setActivePeriodId,
    memberRoster,
    planningStatus,
    loaded,
    saveFailed,
    activePeriod,
    allWorkouts,
    editMemberRoster,
    setSessionMembersForWod,
    getSessionMembers,
    updatePeriod,
    addPeriod,
    deletePeriod,
    addWorkout,
    updateWorkout,
    deleteWorkout,
  } = usePlanning(isAdminUser);

  // One-time move of the old results blobs into per-session documents (runs for an admin only)
  useEffect(() => {
    if (!loaded || !isAdminUser) return;
    let cancelled = false;
    (async () => {
      try {
        const validIds = new Set(
          periods.flatMap((p) => p.workouts.map((w) => String(w.id))),
        );
        const r = await migrateLegacyResults(validIds, () => {
          if (!cancelled) setMigration({ status: "running" });
        });
        if (!cancelled && !r.skipped)
          setMigration({ status: "done", count: r.count });
      } catch {
        if (!cancelled) setMigration({ status: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, isAdminUser]);
  useEffect(() => {
    if (migration?.status !== "done") return;
    const t = setTimeout(() => setMigration(null), 10000);
    return () => clearTimeout(t);
  }, [migration]);

  if (planningStatus === "loading" || !authReady)
    return (
      <div
        style={{
          color: "#FF6B1A",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100vh",
          fontFamily: "sans-serif",
        }}
      >
        Loading…
      </div>
    );

  // Which screen is actually shown (derived, so the nav highlight always matches)
  const PROTECTED = [
    "dashboard",
    "classes",
    "clients",
    "programs",
    "myplan",
    "patients",
    "myrehab",
  ];
  const deactivated = !!profile && profile.active === false;
  // "start" = the page was just opened and nobody has clicked anything yet. A signed-in client lands
  // on My Plan (not Home, which is for group sessions); everyone else lands on Home as before.
  const startView =
    view === "start"
      ? authUser && (profileLoading || landsOnOwnPage(role))
        ? "login"
        : "member"
      : view;
  let current = startView;
  if (
    authUser &&
    profileLoading &&
    (startView === "login" || PROTECTED.includes(startView))
  )
    current = "loading";
  else if (startView === "login" && authUser)
    current = profile
      ? deactivated
        ? "deactivated"
        : homeFor(role)
      : "account";
  if (PROTECTED.includes(current) && authUser && profile === false)
    current = "account";
  if (PROTECTED.includes(current) && authUser && deactivated)
    current = "deactivated";
  if (PROTECTED.includes(current) && !authUser) current = "login";

  // Physios and patients have nothing to do with the group sessions, so Home is not in their menu
  const tabs =
    role === "physio" || role === "patient" ? [] : [{ id: "member", label: "Home" }];
  if (!deactivated) {
    if (role === "admin")
      tabs.push(
        { id: "dashboard", label: "Dashboard" },
        { id: "classes", label: "Classes" },
        { id: "clients", label: "Clients" },
        { id: "programs", label: "Programs" },
        { id: "patients", label: "Patients" },
      );
    else if (role === "coach")
      tabs.push(
        { id: "dashboard", label: "Dashboard" },
        { id: "clients", label: "Clients" },
        { id: "programs", label: "Programs" },
      );
    else if (role === "member") tabs.push({ id: "myplan", label: "My Plan" });
    else if (role === "physio") tabs.push({ id: "patients", label: "Patients" });
    else if (role === "patient") tabs.push({ id: "myrehab", label: "My Rehab" });
  }

  const noAccess = <NoAccess />;

  return (
    <>
      <div className="app-root">
        <GrainBg />
        <nav className="nav">
          <button
            type="button"
            className="nav-logo"
            aria-label="Better Performance, go to Home"
            onClick={() => {
              setPendingClientId(null);
              setPendingTarget(null);
              setView(role === "physio" || role === "patient" ? homeFor(role) : "member");
            }}
          >
            <Logo />
          </button>
          {/* Logged out there is only Home and the Log in button, so the tabs wait until you are signed in */}
          {authUser && (
          <div className="nav-tabs">
            {tabs.map((t) => (
              <button
                key={t.id}
                className={`nav-tab ${current === t.id ? "active" : ""}`}
                onClick={() => {
                  setPendingClientId(null);
                  setPendingTarget(null);
                  setView(t.id);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          )}
          <div className="nav-account">
            {authUser ? (
              <>
                <span className="nav-user">
                  {profile?.name || authUser.email}
                </span>
                {role && (
                  <span className="role-badge">
                    {deactivated ? "inactive" : roleLabel(role)}
                  </span>
                )}
                <button className="nav-tab" onClick={logout}>
                  Log out
                </button>
              </>
            ) : (
              <button
                className={`nav-tab ${current === "login" ? "active" : ""}`}
                onClick={() => setView("login")}
              >
                Log in
              </button>
            )}
          </div>
        </nav>

        {migration && isAdminUser && (
          <div
            className="page"
            style={{
              position: "relative",
              zIndex: 1,
              paddingTop: "12px",
              paddingBottom: 0,
              maxWidth: "900px",
            }}
          >
            <div
              className="card"
              style={{
                padding: "10px 16px",
                fontSize: "0.85rem",
                color: migration.status === "error" ? "#ff7070" : "#c8bfb0",
              }}
            >
              {migration.status === "running" &&
                "Moving class results to the new storage… keep this page open for a moment."}
              {migration.status === "done" &&
                `Class results moved to the new storage (${migration.count} session${migration.count !== 1 ? "s" : ""}).`}
              {migration.status === "error" &&
                "Moving the class results didn't finish. Reload the page to try again. Nothing is lost."}
            </div>
          </div>
        )}

        {current === "member" &&
          (planningStatus === "error" ? (
            <ErrorBanner>
              Could not load the workouts. Check your connection and reload the
              page.
            </ErrorBanner>
          ) : (
            <MemberView
              allWorkouts={allWorkouts}
              periods={periods}
              getSessionMembers={getSessionMembers}
              memberRoster={memberRoster}
            />
          ))}
        {current === "classes" && role === "admin" && (
          <>
            {planningStatus === "error" && (
              <ErrorBanner>
                Could not load the planning. Editing is paused so nothing gets
                overwritten. Reload the page.
              </ErrorBanner>
            )}
            {saveFailed && (
              <ErrorBanner>
                Your last change could not be saved. Reload before editing
                more.
              </ErrorBanner>
            )}
          </>
        )}
        {current === "loading" && (
          <div
            className="page text-center muted"
            style={{ position: "relative", zIndex: 1 }}
          >
            Loading your account…
          </div>
        )}
        {current === "login" && (
          <LoginView onRegister={() => setView("register")} />
        )}
        {current === "register" && (
          <RegisterView
            initialCode={inviteCode}
            authUser={authUser}
            onLogout={async () => {
              try {
                await signOut(auth);
              } catch (err) {
                console.warn("Sign out failed:", err);
              }
            }}
            onBegin={() => {
              registeringRef.current = true;
            }}
            onAbort={() => {
              registeringRef.current = false;
            }}
            onDone={finishRegistration}
            onBackToLogin={() => setView("login")}
          />
        )}
        {current === "account" && (
          <AccountNotice
            email={authUser?.email}
            error={profileError}
            onLogout={logout}
          />
        )}
        {current === "deactivated" && (
          <DeactivatedNotice email={authUser?.email} onLogout={logout} />
        )}
        {current === "classes" &&
          (role !== "admin" ? (
            noAccess
          ) : planningStatus === "error" ? null : (
            <AdminView
              periods={periods}
              activePeriod={activePeriod}
              activePeriodId={activePeriodId}
              setActivePeriodId={setActivePeriodId}
              updatePeriod={updatePeriod}
              addPeriod={addPeriod}
              deletePeriod={deletePeriod}
              addWorkout={addWorkout}
              updateWorkout={updateWorkout}
              deleteWorkout={deleteWorkout}
              setSessionMembersForWod={setSessionMembersForWod}
              getSessionMembers={getSessionMembers}
              memberRoster={memberRoster}
              editMemberRoster={editMemberRoster}
              orgId={profile.orgId}
              profile={profile}
              authUser={authUser}
            />
          ))}
        {current === "dashboard" &&
          (role === "admin" || role === "coach" ? (
            <DashboardView
              profile={profile}
              authUser={authUser}
              onOpenClient={(id, target) => {
                setPendingClientId(id);
                setPendingTarget(target ? { clientId: id, ...target } : null);
                setView("clients");
              }}
            />
          ) : (
            noAccess
          ))}
        {current === "clients" &&
          (role === "admin" || role === "coach" ? (
            <ClientsView
              profile={profile}
              authUser={authUser}
              org={org}
              initialClientId={pendingClientId}
              initialTarget={pendingTarget}
            />
          ) : (
            noAccess
          ))}
        {current === "programs" &&
          (role === "admin" || role === "coach" ? (
            <ProgramsView profile={profile} authUser={authUser} />
          ) : (
            noAccess
          ))}
        {current === "patients" &&
          (role === "admin" || role === "physio" ? (
            <PatientsView profile={profile} authUser={authUser} org={org} />
          ) : (
            noAccess
          ))}
        {current === "myrehab" &&
          (role === "patient" ? (
            <MyRehabView profile={profile} authUser={authUser} />
          ) : (
            noAccess
          ))}
        {current === "myplan" &&
          (role === "member" ? (
            <MyPlanView profile={profile} authUser={authUser} org={org} />
          ) : (
            noAccess
          ))}
      </div>
    </>
  );
}

