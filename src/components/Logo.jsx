import "../logo.css";

// The Better Performance logo with its wordmark. The size follows the surrounding font size (inline),
// or is fixed and centred when `stacked` (wordmark under the logo, for login and sign-up).
export function Logo({ stacked = false, wordmark = true }) {
  return (
    <span className={`brand${stacked ? " brand-stack" : ""}`}>
      <img src="/logo.svg" alt={wordmark ? "" : "Better Performance"} className="brand-mark" draggable="false" />
      {wordmark && <span className="brand-word">BETTER PERFORMANCE</span>}
    </span>
  );
}
