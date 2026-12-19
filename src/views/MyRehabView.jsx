// ─── MY REHAB (what a patient sees; the plan itself comes in the next step) ────
export function MyRehabView({ profile }) {
  return (
    <div className="page" style={{ position: "relative", zIndex: 1, maxWidth: "560px" }}>
      <div className="card" style={{ padding: "28px" }}>
        <h2 style={{ fontSize: "1.5rem", color: "#FF6B1A", marginBottom: "8px" }}>
          WELCOME{profile?.name ? `, ${profile.name.split(" ")[0].toUpperCase()}` : ""}
        </h2>
        <p className="small" style={{ color: "#c8bfb0", marginBottom: 10 }}>
          Your physiotherapist will put your rehab plan here, and you will be
          able to tick off what you have done and leave a comment.
        </p>
        <p className="muted small">
          Please don't write sensitive health information in this app. Talk to
          your physiotherapist about that directly.
        </p>
      </div>
    </div>
  );
}
