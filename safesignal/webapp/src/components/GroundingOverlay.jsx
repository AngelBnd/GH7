/* Global "I'd like support now" calming sequence overlay — aligned with Figma:
 *   - Stage 1: Breathing (Breath 1–3: nodes 62:234, 62:255, 201:83)
 *   - Stage 2: Rhythm    (Rhythm 1–2: nodes 62:261, 62:272)
 *   - Stage 3: Grounding (Grounding 1–12: nodes 62:278, 68:305, 69:362, 69:402)
 *   - Stage 4: Finish    (Finish: node 71:426)
 *   - Subtle emergency contact log pill in EVERY state (Figma node 342:450)
 *   - Cancel / "I Feel Safe" action in EVERY state (halts alert, timers, audio, mic)
 *
 * Offline-first: renders synchronously on trigger with zero network dependency.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import GroundingSequence from "./GroundingSequence";
import { PhoneIcon } from "./Icons";

const STAGES = [
  { id: "breathing", label: "Breathing" },
  { id: "rhythm", label: "Rhythm" },
  { id: "grounding", label: "Grounding" },
];

// Calm, unhurried breathing cycle: 5s In -> 2s Hold -> 5s Out (12s/cycle x 3 = 36s)
const BREATH_PHASES = [
  { key: "in", label: "Breathe In", ms: 5000 },
  { key: "hold", label: "Hold Gently", ms: 2000 },
  { key: "out", label: "Breathe Out", ms: 5000 },
];
const BREATH_TARGET_CYCLES = 3;

const RHYTHM_TARGET_TAPS = 5;

function useSoftChime(enabled) {
  const ctxRef = useRef(null);

  const stopAll = useCallback(() => {
    if (ctxRef.current) {
      try {
        ctxRef.current.close();
      } catch {
        /* ignore */
      }
      ctxRef.current = null;
    }
  }, []);

  const play = useCallback(
    (freq = 432) => {
      if (!enabled || typeof window === "undefined") return;
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      try {
        if (!ctxRef.current || ctxRef.current.state === "closed") {
          ctxRef.current = new AudioCtor();
        }
        const ctx = ctxRef.current;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const now = ctx.currentTime;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.05, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.4);
      } catch {
        /* audio unavailable */
      }
    },
    [enabled]
  );

  useEffect(() => stopAll, [stopAll]);

  return { play, stopAll };
}

export default function GroundingOverlay({
  calmed,
  cancelling = false,
  statusLines = [],
  resources = [],
  lang,
  soundEffects = false,
  onCancel,
  onDismiss,
}) {
  // "breathing" | "rhythm" | "grounding" | "finish"
  const [stage, setStage] = useState("breathing");
  const chime = useSoftChime(soundEffects);

  const handleSafeCancel = useCallback(() => {
    chime.stopAll();
    onCancel();
  }, [chime, onCancel]);

  const handleDismiss = useCallback(() => {
    chime.stopAll();
    if (onDismiss) {
      onDismiss();
    } else {
      onCancel();
    }
  }, [chime, onDismiss, onCancel]);

  const stageIdx = STAGES.findIndex((s) => s.id === stage);

  return (
    <div
      className={`support-overlay support-overlay-${stage}${calmed ? " calmed" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Selfty calming support"
    >
      <div className="support-overlay-shell">
        {/* Subtle top step indicator (Breathing · Rhythm · Grounding) */}
        <header className="support-top-bar">
          {stage !== "finish" ? (
            <ol className="support-stage-pills" aria-label="Calming stages">
              {STAGES.map((s, idx) => (
                <li
                  key={s.id}
                  className={
                    idx < stageIdx
                      ? "done"
                      : idx === stageIdx
                        ? "active"
                        : undefined
                  }
                  aria-current={idx === stageIdx ? "step" : undefined}
                >
                  <span>{s.label}</span>
                </li>
              ))}
            </ol>
          ) : (
            <span className="support-stage-complete-tag">Completed</span>
          )}
        </header>

        {/* Main stage content */}
        <main className="support-stage-main">
          {stage === "breathing" && (
            <BreathingStage
              calmed={calmed}
              onTick={() => chime.play(396)}
              onComplete={() => {
                chime.play(528);
                setStage("rhythm");
              }}
            />
          )}

          {stage === "rhythm" && (
            <RhythmStage
              calmed={calmed}
              onHit={() => chime.play(528)}
              onComplete={() => {
                chime.play(587);
                setStage("grounding");
              }}
            />
          )}

          {stage === "grounding" && (
            <GroundingSequence
              lang={lang}
              calmed={calmed}
              onStepAdvance={() => chime.play(528)}
              onComplete={() => {
                chime.play(660);
                setStage("finish");
              }}
            />
          )}

          {stage === "finish" && (
            <section className="support-stage-body support-finish-body">
              <h1 className="support-stage-title">You're All Set!</h1>
              <p className="support-finish-sub">
                You have completed the activity.
              </p>
              <button
                type="button"
                className="btn preassess-start-btn support-finish-home-btn"
                onClick={handleDismiss}
              >
                Return to Home
              </button>
            </section>
          )}
        </main>

        {/* Bottom Dock: Subtle Contact Status Pill (Figma 342:450) + Cancel / I Feel Safe */}
        <footer className="support-bottom-dock">
          <SubtleContactLog
            statusLines={statusLines}
            resources={resources}
            calmed={calmed}
          />

          <button
            type="button"
            className="support-cancel-btn"
            disabled={cancelling}
            onClick={handleSafeCancel}
          >
            {cancelling ? "Cancelling alert…" : "I Feel Safe — Cancel Alert"}
          </button>
        </footer>
      </div>
    </div>
  );
}

/* ---- Stage 1: Unhurried Breathing (Figma Breath 1–3: 62:234, 62:255, 201:83) ---- */
function BreathingStage({ calmed, onTick, onComplete }) {
  const [phaseIdx, setPhaseIdx] = useState(0); // 0=in, 1=hold, 2=out
  const [cycle, setCycle] = useState(1);
  const [started, setStarted] = useState(false);

  const onTickRef = useRef(onTick);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onTickRef.current = onTick;
    onCompleteRef.current = onComplete;
  }, [onTick, onComplete]);

  // Brief frame tick so CSS transition expands smoothly from small -> full on mount.
  useEffect(() => {
    const raf = requestAnimationFrame(() => setStarted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (calmed) return undefined;
    const current = BREATH_PHASES[phaseIdx];
    const timer = setTimeout(() => {
      if (phaseIdx < BREATH_PHASES.length - 1) {
        setPhaseIdx((p) => p + 1);
      } else if (cycle < BREATH_TARGET_CYCLES) {
        onTickRef.current();
        setCycle((c) => c + 1);
        setPhaseIdx(0);
      } else {
        onCompleteRef.current();
      }
    }, current.ms);
    return () => clearTimeout(timer);
  }, [phaseIdx, cycle, calmed]);

  const currentPhase = BREATH_PHASES[phaseIdx];
  const orbState = !started ? "out" : currentPhase.key;

  return (
    <section className="support-stage-body" aria-label="Breathing exercise">
      <h1 className="support-stage-title">Breathing</h1>

      <div className="support-orb-stage" aria-hidden="true">
        <div className={`breath-orb breath-orb-${orbState}`} />
      </div>

      <p className="support-stage-prompt" aria-live="polite">
        {calmed ? "Take your time." : currentPhase.label}
      </p>
      <p className="support-reduced-guide">
        Breathe in slowly for 5 · Hold for 2 · Breathe out slowly for 5
      </p>

      <div className="support-stage-meta">
        <span>
          Cycle {cycle} of {BREATH_TARGET_CYCLES}
        </span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          className="support-skip-link"
          onClick={onComplete}
        >
          Skip to Rhythm
        </button>
      </div>
    </section>
  );
}

/* ---- Stage 2: Rhythm Focus (Figma Rhythm 1–2: 62:261, 62:272) ---- */
function RhythmStage({ calmed, onHit, onComplete }) {
  const [isRed, setIsRed] = useState(false);
  const [hits, setHits] = useState(0);
  const [justHit, setJustHit] = useState(false);

  const timerRef = useRef(null);
  const hitFeedbackRef = useRef(null);
  const onHitRef = useRef(onHit);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onHitRef.current = onHit;
    onCompleteRef.current = onComplete;
  }, [onHit, onComplete]);

  useEffect(() => {
    if (calmed || hits >= RHYTHM_TARGET_TAPS) return undefined;

    // Gentle non-rushed rhythm: wait 1.9–2.9s white, then glow red for 2.6s.
    const delay = isRed ? 2600 : 1900 + ((hits * 370) % 1000);
    timerRef.current = setTimeout(() => {
      setIsRed((prev) => !prev);
    }, delay);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isRed, hits, calmed]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (hitFeedbackRef.current) clearTimeout(hitFeedbackRef.current);
    },
    []
  );

  function handleOrbTap() {
    if (calmed || !isRed) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    const next = hits + 1;
    setIsRed(false);
    setHits(next);
    setJustHit(true);
    onHitRef.current();

    if (hitFeedbackRef.current) clearTimeout(hitFeedbackRef.current);
    hitFeedbackRef.current = setTimeout(() => {
      setJustHit(false);
      if (next >= RHYTHM_TARGET_TAPS) {
        onCompleteRef.current();
      }
    }, 450);
  }

  return (
    <section className="support-stage-body" aria-label="Rhythm focus exercise">
      <h1 className="support-stage-title">Keep Focus!</h1>

      <div className="support-orb-stage">
        <button
          type="button"
          className={`rhythm-focus-orb${isRed ? " red" : ""}${justHit ? " hit" : ""}`}
          onClick={handleOrbTap}
          aria-label={isRed ? "Press now — orb is red" : "Wait until orb turns red"}
        />
      </div>

      <p className="support-stage-prompt" aria-live="polite">
        {justHit
          ? "Nice!"
          : isRed
            ? "Press! Press! Press!"
            : "Press when Red!"}
      </p>

      <div className="rhythm-progress-dots" aria-label={`${hits} of ${RHYTHM_TARGET_TAPS} taps`}>
        {Array.from({ length: RHYTHM_TARGET_TAPS }).map((_, i) => (
          <span key={i} className={i < hits ? "filled" : undefined} />
        ))}
      </div>

      <div className="support-stage-meta">
        <span>
          {hits} of {RHYTHM_TARGET_TAPS}
        </span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          className="support-skip-link"
          onClick={onComplete}
        >
          Skip to Grounding
        </button>
      </div>
    </section>
  );
}

/* ---- Subtle Emergency Contact Log Pill (Figma node 342:450) ---- */
function SubtleContactLog({ statusLines, resources, calmed }) {
  const [expanded, setExpanded] = useState(false);

  const latest =
    statusLines.length > 0
      ? statusLines[statusLines.length - 1]
      : { text: "Reaching out to your emergency contact…", isError: false };

  const allDone =
    latest.text.toLowerCase().includes("finished") ||
    latest.text.toLowerCase().includes("placed") ||
    latest.text.toLowerCase().includes("sent") ||
    latest.text.toLowerCase().includes("cancelled");

  const primaryResource = resources[0] || {
    label: "119 ext. 8",
    tel: "119",
    note: "Kemenkes crisis support — press 8 after the call connects.",
  };

  return (
    <div className="support-log-container">
      {expanded && (
        <div className="support-log-drawer" role="region" aria-label="Emergency contact status log">
          <ul className="support-log-history">
            {statusLines.map((line, i) => (
              <li key={i} className={line.isError ? "is-error" : undefined}>
                {line.text}
              </li>
            ))}
          </ul>
          <a
            href={`tel:${primaryResource.tel}`}
            className="support-log-call-link"
            aria-label={`Call ${primaryResource.label}`}
          >
            <PhoneIcon size={14} />
            <span>Call {primaryResource.label}</span>
          </a>
        </div>
      )}

      <div className="support-log-bar-row">
        <button
          type="button"
          className={`support-log-pill${latest.isError ? " is-error" : ""}`}
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-live="polite"
        >
          <span
            className={`support-log-dot${
              latest.isError
                ? " error"
                : calmed || allDone
                  ? " done"
                  : " live"
            }`}
            aria-hidden="true"
          />
          <span className="support-log-text">{latest.text}</span>
          <span className="support-log-chevron" aria-hidden="true">
            {expanded ? "▾" : "▴"}
          </span>
        </button>

        <a
          href={`tel:${primaryResource.tel}`}
          className="support-hotline-chip"
          aria-label={`Call crisis hotline ${primaryResource.label}`}
          title={`Call ${primaryResource.label}`}
        >
          <PhoneIcon size={14} />
          <span>{primaryResource.tel}</span>
        </a>
      </div>
    </div>
  );
}
