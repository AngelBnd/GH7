/* The 3-3-3 grounding sequence: three things you can see, hear, then feel.
 *
 * Visuals aligned with Figma (Grounding 1-12 & Finish), while strictly preserving
 * every non-negotiable safety guarantee:
 *   - Answers are NEVER judged (no "does not seem quite right").
 *   - "Let's try again" ONLY ever means the microphone didn't catch audio.
 *   - Typing is always equal to speech (speech requires network & isn't in Firefox).
 *   - The user is NEVER trapped (every step can be skipped at any moment).
 *   - Answers live purely in component state and are never persisted or sent.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import { useSpeechInput } from "../hooks/useSpeechInput";
import { MicIcon, WaveIcon } from "./Icons";

const STEPS = [
  {
    id: "see",
    title: "Look Around!",
    prompt: "Name 3 things you can see",
    placeholder: ["Something you can see…", "And another…", "One more…"],
  },
  {
    id: "hear",
    title: "Listen Carefully!",
    prompt: "Name 3 things you can hear",
    placeholder: ["Something you can hear…", "And another…", "One more…"],
  },
  {
    id: "feel",
    title: "Feel It!",
    prompt: "Name 3 things you can feel",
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

export default function GroundingSequence({ lang, onComplete }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState(() => STEPS.map(() => Array(SLOTS).fill("")));
  const [praise, setPraise] = useState(false);
  const [done, setDone] = useState(false);
  const [nudge, setNudge] = useState(null);
  const inputRefs = useRef([]);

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

  // Non-judgmental mic feedback ONLY about audio capture, never answer content.
  const micMessage = useMemo(() => {
    if (speech.listening) return "Listening… say them out loud.";
    if (speech.error === "no-speech")
      return "Hmm, I didn't catch that. Let's try again — or type it instead.";
    if (speech.error === "not-allowed")
      return "The microphone is blocked, so typing it is. That works just as well.";
    if (speech.error && speech.error !== "aborted")
      return "The microphone isn't working right now. You can type instead.";
    return null;
  }, [speech.listening, speech.error]);

  const advance = useCallback(() => {
    setNudge(null);
    if (stepIndex >= STEPS.length - 1) {
      setDone(true);
      if (onComplete) onComplete();
      return;
    }
    setPraise(true);
    setTimeout(() => {
      setPraise(false);
      setStepIndex((i) => i + 1);
    }, 900);
  }, [stepIndex, onComplete]);

  const onNext = useCallback(() => {
    if (filledCount < SLOTS) {
      const remaining = SLOTS - filledCount;
      setNudge(
        `Take your time — ${remaining} more when you're ready. Or skip ahead, that's fine too.`
      );
      const firstEmpty = current.findIndex((v) => !v.trim());
      if (firstEmpty >= 0) inputRefs.current[firstEmpty]?.focus();
      return;
    }
    advance();
  }, [filledCount, current, advance]);

  if (done) {
    return (
      <section className="grounding-seq" aria-live="polite">
        <p className="seq-title">You're All Set!</p>
        <p className="seq-done">
          You just brought yourself back to the room. If it helped, you can go
          through it again any time.
        </p>
        <button
          type="button"
          className="btn btn-white btn-sm"
          onClick={() => {
            setAnswers(STEPS.map(() => Array(SLOTS).fill("")));
            setStepIndex(0);
            setDone(false);
          }}
        >
          Go through it again
        </button>
      </section>
    );
  }

  if (praise) {
    return (
      <section className="grounding-seq" aria-live="polite">
        <p className="seq-title">Perfect!</p>
        <p className="seq-sub">Next one.</p>
      </section>
    );
  }

  return (
    <section className="grounding-seq">
      <ol className="seq-progress" aria-label="Grounding progress">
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

      <h2 className="seq-title">{step.title}</h2>
      <p className="seq-prompt">{step.prompt}</p>

      <div className="seq-slots">
        {current.map((value, slot) => (
          <input
            key={`${step.id}-${slot}`}
            ref={(el) => (inputRefs.current[slot] = el)}
            className="seq-input"
            type="text"
            value={value}
            placeholder={step.placeholder[slot]}
            aria-label={`${step.prompt}, ${slot + 1} of ${SLOTS}`}
            onChange={(e) => setSlot(slot, e.target.value)}
            autoComplete="off"
          />
        ))}
      </div>

      {/* Speech is offered as a Figma circular mic button, never required. */}
      {speech.supported && (
        <div className="seq-mic-wrap">
          <button
            type="button"
            className={`seq-mic${speech.listening ? " listening" : ""}`}
            onClick={speech.listening ? speech.stop : speech.start}
            aria-label={
              speech.listening ? "Stop listening" : "Say your answers out loud"
            }
          >
            {speech.listening ? <WaveIcon size={28} /> : <MicIcon size={28} />}
          </button>
          <p className="seq-mic-hint">
            {micMessage || "Tap to say them out loud, or just type."}
          </p>
        </div>
      )}

      {nudge && (
        <p className="seq-nudge" role="status">
          {nudge}
        </p>
      )}

      <div className="seq-actions">
        <button type="button" className="btn btn-primary" onClick={onNext}>
          {stepIndex === STEPS.length - 1 ? "Done" : "Next"}
        </button>
        {/* Never trapped. */}
        <button type="button" className="btn btn-quiet" onClick={advance}>
          Skip this one
        </button>
      </div>
    </section>
  );
}
