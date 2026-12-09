/* Multimodal 3-3-3 Grounding sequence — aligned with Figma Grounding 1–12
 * (nodes 62:278, 68:305, 69:362, 69:402) while preserving every safety rule:
 *
 *   - Supports BOTH speech (Web Speech API mic button) AND direct text input
 *     equally, so someone who cannot speak out loud can type comfortably.
 *   - Answers are NEVER judged (never tells a panicked user their answer is wrong).
 *   - Audio error hints ONLY refer to microphone capture, never answer content.
 *   - The user is NEVER trapped (every step has "Skip this one").
 *   - Answers live purely in component state and are never sent or persisted.
 *   - Immediately stops speech recognition when cancelled or unmounted.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSpeechInput } from "../hooks/useSpeechInput";
import { MicIcon, WaveIcon } from "./Icons";

const STEPS = [
  {
    id: "see",
    title: "Look Around!",
    prompt: "Name 3 things you can see!",
    placeholder: ["Something you can see…", "And another…", "One more…"],
  },
  {
    id: "hear",
    title: "Listen Carefully!",
    prompt: "Name 3 things you can hear!",
    placeholder: ["Something you can hear…", "And another…", "One more…"],
  },
  {
    id: "feel",
    title: "Feel It!",
    prompt: "Name 3 things you can feel!",
    placeholder: ["Something you can feel…", "And another…", "One more…"],
  },
];

const SLOTS = 3;

function splitTranscript(transcript) {
  return transcript
    .split(/,|;|\bdan\b|\band\b/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function GroundingSequence({
  lang,
  calmed = false,
  onStepAdvance,
  onComplete,
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState(() =>
    STEPS.map(() => Array(SLOTS).fill(""))
  );
  const [praise, setPraise] = useState(false);
  const [nudge, setNudge] = useState(null);
  const inputRefs = useRef([]);
  const praiseTimerRef = useRef(null);

  const step = STEPS[stepIndex];
  const current = answers[stepIndex] || [];
  const filledCount = current.filter((v) => v.trim()).length;

  const setSlot = useCallback(
    (slot, value) => {
      setNudge(null);
      setAnswers((all) =>
        all.map((row, i) =>
          i === stepIndex ? row.map((v, j) => (j === slot ? value : v)) : row
        )
      );
    },
    [stepIndex]
  );

  const handleTranscript = useCallback(
    (transcript) => {
      const items = splitTranscript(transcript);
      if (!items.length) return;
      setNudge(null);
      setAnswers((all) =>
        all.map((row, i) => {
          if (i !== stepIndex) return row;
          const next = [...row];
          let cursor = 0;
          for (let slot = 0; slot < SLOTS && cursor < items.length; slot++) {
            if (!next[slot].trim()) next[slot] = items[cursor++];
          }
          return next;
        })
      );
    },
    [stepIndex]
  );

  const speech = useSpeechInput({ onTranscript: handleTranscript, lang });

  // Immediately stop microphone & timers if the user cancels the alert.
  useEffect(() => {
    if (calmed) {
      speech.stop();
      if (praiseTimerRef.current) {
        clearTimeout(praiseTimerRef.current);
        praiseTimerRef.current = null;
      }
    }
  }, [calmed, speech]);

  useEffect(
    () => () => {
      if (praiseTimerRef.current) clearTimeout(praiseTimerRef.current);
    },
    []
  );

  // Non-judgmental mic feedback ONLY about audio capture, never answer content.
  const micMessage = useMemo(() => {
    if (speech.listening) return "Listening… say them out loud.";
    if (speech.error === "no-speech")
      return "Didn't catch audio — try the mic again, or type above.";
    if (speech.error === "not-allowed")
      return "Microphone is blocked — typing above works just as well.";
    if (speech.error && speech.error !== "aborted")
      return "Microphone isn't available right now — you can type above.";
    return null;
  }, [speech.listening, speech.error]);

  const advance = useCallback(() => {
    speech.stop();
    setNudge(null);
    if (onStepAdvance) onStepAdvance();

    if (stepIndex >= STEPS.length - 1) {
      if (onComplete) onComplete();
      return;
    }

    setPraise(true);
    praiseTimerRef.current = setTimeout(() => {
      setPraise(false);
      setStepIndex((i) => i + 1);
      praiseTimerRef.current = null;
    }, 850);
  }, [stepIndex, onComplete, onStepAdvance, speech]);

  const onNext = useCallback(() => {
    if (filledCount < SLOTS) {
      const remaining = SLOTS - filledCount;
      setNudge(
        `Take your time — ${remaining} more when you're ready, or skip ahead.`
      );
      const firstEmpty = current.findIndex((v) => !v.trim());
      if (firstEmpty >= 0) inputRefs.current[firstEmpty]?.focus();
      return;
    }
    advance();
  }, [filledCount, current, advance]);

  if (praise) {
    return (
      <section className="support-stage-body" aria-live="polite">
        <h1 className="support-stage-title">Well Done!</h1>
        <p className="support-stage-prompt">Moving to the next sense…</p>
      </section>
    );
  }

  return (
    <section className="support-stage-body support-grounding-body">
      <ol className="seq-progress" aria-label="Grounding sense progress">
        {STEPS.map((s, i) => (
          <li
            key={s.id}
            className={i === stepIndex ? "on" : i < stepIndex ? "past" : undefined}
            aria-current={i === stepIndex ? "step" : undefined}
          >
            <span className="visually-hidden">{s.prompt}</span>
          </li>
        ))}
      </ol>

      <h1 className="support-stage-title support-grounding-title">{step.title}</h1>
      <p className="support-stage-prompt support-grounding-prompt">{step.prompt}</p>

      {/* Text inputs are always visible and equal to speech input */}
      <div className="grounding-inputs">
        {current.map((value, slot) => (
          <input
            key={`${step.id}-${slot}`}
            ref={(el) => (inputRefs.current[slot] = el)}
            className="grounding-slot-input"
            type="text"
            value={value}
            placeholder={step.placeholder[slot]}
            aria-label={`${step.prompt}, ${slot + 1} of ${SLOTS}`}
            onChange={(e) => setSlot(slot, e.target.value)}
            autoComplete="off"
          />
        ))}
      </div>

      {/* Circular Figma mic button (nodes 85:56 / 242:1313) when Web Speech is supported */}
      {speech.supported && (
        <div className="grounding-mic-wrap">
          <button
            type="button"
            className={`grounding-mic-btn${speech.listening ? " listening" : ""}`}
            onClick={speech.listening ? speech.stop : speech.start}
            aria-label={
              speech.listening ? "Stop listening" : "Speak your answers aloud"
            }
          >
            {speech.listening ? <WaveIcon size={34} /> : <MicIcon size={34} />}
          </button>
          <p className="grounding-mic-hint">
            {micMessage || "Tap the mic to speak, or type above."}
          </p>
        </div>
      )}

      {nudge && (
        <p className="grounding-nudge" role="status">
          {nudge}
        </p>
      )}

      <div className="grounding-actions">
        <button type="button" className="btn btn-primary grounding-next-btn" onClick={onNext}>
          {stepIndex === STEPS.length - 1 ? "Finish" : "Next"}
        </button>
        <button
          type="button"
          className="support-skip-link"
          onClick={advance}
        >
          Skip this one
        </button>
      </div>
    </section>
  );
}
