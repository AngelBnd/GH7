/* Voluntary Calming Activities Hub (Figma Activities 62:60, Breath 1-3,
 * Rhythm 1-2, Grounding 1-12, Finish 71:426).
 *
 * NOTE: These are self-guided exercises and NEVER call /trigger.
 * Under `prefers-reduced-motion`, animations are replaced with calm static cues.
 */

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import GroundingSequence from "../components/GroundingSequence";
import { ArrowCircleLeftIcon } from "../components/Icons";
import { useApp } from "../context/AppContext";

export default function Activities() {
  const { prefs } = useApp();
  const [mode, setMode] = useState("hub"); // "hub" | "breathing" | "rhythm" | "grounding" | "finish"

  if (mode === "finish") {
    return (
      <MobileShell tone="gradient">
        <div className="welcome-screen">
          <div />
          <div>
            <h1 className="welcome-hero" style={{ marginBottom: 12 }}>
              You're All Set!
            </h1>
            <p className="muted" style={{ fontSize: 15 }}>
              You have completed the activity.
            </p>
          </div>
          <div className="welcome-actions">
            <Link to="/home" className="btn btn-primary">
              Return to Home
            </Link>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => setMode("hub")}
            >
              Back to Activities
            </button>
          </div>
        </div>
      </MobileShell>
    );
  }

  if (mode === "breathing") {
    return (
      <BreathingSession
        onBack={() => setMode("hub")}
        onFinish={() => setMode("finish")}
      />
    );
  }

  if (mode === "rhythm") {
    return (
      <RhythmFocusSession
        onBack={() => setMode("hub")}
        onFinish={() => setMode("finish")}
      />
    );
  }

  if (mode === "grounding") {
    return (
      <MobileShell tone="sky">
        <button
          type="button"
          className="wizard-back-btn"
          onClick={() => setMode("hub")}
        >
          <ArrowCircleLeftIcon size={24} />
          <span>Activities</span>
        </button>
        <div style={{ marginTop: 18 }}>
          <GroundingSequence
            lang={prefs.language}
            onComplete={() => setMode("finish")}
          />
        </div>
      </MobileShell>
    );
  }

  return (
    <MobileShell showNav tone="gradient">
      <div style={{ display: "flex", alignItems: "center" }}>
        <Link to="/home" className="wizard-back-btn">
          <ArrowCircleLeftIcon size={24} />
          <span>Home</span>
        </Link>
      </div>

      {/* Fixed Figma typo where the header mistakenly read "Contact" */}
      <h1 className="page-title" style={{ marginTop: 8 }}>
        Activities
      </h1>

      <div className="activity-cards">
        <button
          type="button"
          className="activity-card activity-card-breathing"
          onClick={() => setMode("breathing")}
        >
          <h2 className="activity-card-title">Breathing</h2>
          <p className="activity-card-desc">
            Slow 4-second inhale &amp; exhale pacing orb
          </p>
        </button>

        <button
          type="button"
          className="activity-card activity-card-rhythm"
          onClick={() => setMode("rhythm")}
        >
          <h2 className="activity-card-title">Rhythm Focus</h2>
          <p className="activity-card-desc">
            Gentle attention-anchoring tap exercise
          </p>
        </button>

        <button
          type="button"
          className="activity-card activity-card-grounding"
          onClick={() => setMode("grounding")}
        >
          <h2 className="activity-card-title">Grounding Exercise</h2>
          <p className="activity-card-desc">
            3-3-3 sensory exercise: see, hear, and feel
          </p>
        </button>
      </div>
    </MobileShell>
  );
}

function BreathingSession({ onBack, onFinish }) {
  const [inhale, setInhale] = useState(true);
  const [cycles, setCycles] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setInhale((prev) => {
        if (!prev) setCycles((c) => c + 1);
        return !prev;
      });
    }, 4000);
    return () => clearInterval(id);
  }, []);

  return (
    <MobileShell tone="sky">
      <button type="button" className="wizard-back-btn" onClick={onBack}>
        <ArrowCircleLeftIcon size={24} />
        <span>Activities</span>
      </button>

      <div className="welcome-screen" style={{ paddingTop: 24 }}>
        <h1 className="page-title" style={{ margin: 0 }}>
          Breathing
        </h1>

        <div style={{ width: "100%" }}>
          <div className="breathing-circle" style={{ width: 170, height: 170 }} aria-hidden="true" />
          <p className="breathing-text" style={{ fontSize: 22, marginTop: 22 }}>
            {inhale ? "Breathe In" : "Breathe Out"}
          </p>
          <p className="breathing-text-static" style={{ marginTop: 12 }}>
            Try slow breaths: in for 4 counts, hold for 4, out for 4. Repeat as
            long as it helps.
          </p>
          {cycles > 0 && (
            <p className="fine-print" style={{ marginTop: 10 }}>
              {cycles} calm breath{cycles > 1 ? "s" : ""} completed
            </p>
          )}
        </div>

        <div className="welcome-actions">
          <button type="button" className="btn btn-white" onClick={onFinish}>
            Done
          </button>
        </div>
      </div>
    </MobileShell>
  );
}

/* Gentle, non-flashing Rhythm Focus exercise (adapted safely from Figma Rhythm 1-2). */
function RhythmFocusSession({ onBack, onFinish }) {
  const TARGET = 5;
  const [isCue, setIsCue] = useState(false);
  const [hits, setHits] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setIsCue((v) => !v);
    }, 2400);
    return () => clearInterval(id);
  }, []);

  function onTap() {
    if (!isCue) return;
    const next = hits + 1;
    setHits(next);
    setIsCue(false);
    if (next >= TARGET) onFinish();
  }

  return (
    <MobileShell tone="sky">
      <button type="button" className="wizard-back-btn" onClick={onBack}>
        <ArrowCircleLeftIcon size={24} />
        <span>Activities</span>
      </button>

      <div className="welcome-screen" style={{ paddingTop: 24 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>
            Keep Focus!
          </h1>
          <p className="fine-print" style={{ fontSize: 13 }}>
            {hits} of {TARGET} gentle taps
          </p>
        </div>

        <div>
          <button
            type="button"
            className={`rhythm-orb${isCue ? " cue" : ""}`}
            onClick={onTap}
            aria-label={isCue ? "Tap now" : "Wait for the warm glow"}
          />
          <p style={{ fontSize: 20, fontWeight: 500, margin: "8px 0 0" }}>
            {isCue ? "Tap softly now" : "Wait for the warm glow…"}
          </p>
        </div>

        <div className="welcome-actions">
          <button type="button" className="btn btn-white" onClick={onFinish}>
            Skip / Finish
          </button>
        </div>
      </div>
    </MobileShell>
  );
}
