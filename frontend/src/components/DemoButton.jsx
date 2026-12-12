import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { errorMessage } from "../api/client";

// Spins up a throwaway demo account. If the free-tier server is asleep, the
// site-wide "waking up" notice (ServerWaking) explains the wait.
// `to` is where to land afterwards (e.g. back to checkout).
export default function DemoButton({ className = "btn btn-primary", children = "Try the demo", to = "/" }) {
  const { tryDemo } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState("idle"); // idle | loading | error
  const [error, setError] = useState("");

  async function handleClick() {
    setError("");
    setState("loading");
    try {
      await tryDemo();
      navigate(to);
    } catch (err) {
      setError(errorMessage(err, "Couldn't start the demo. Try again in a moment."));
      setState("error");
    }
  }

  const busy = state === "loading";

  return (
    <div className="flex flex-col items-center gap-2">
      <button type="button" onClick={handleClick} disabled={busy} className={className}>
        {busy ? "Setting up your demo…" : children}
      </button>
      {error && (
        <p className="max-w-xs text-center text-sm text-bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
