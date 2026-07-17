/* The 3-3-3 grounding sequence: three things you can see, hear, then feel.
 *
 * Answers can be spoken (Web Speech API) or typed. Both are first-class —
 * speech needs a network round-trip to the browser vendor and doesn't exist in
 * every browser, so typing is what always works. See useSpeechInput.js.
 *
 * THE ANSWERS ARE NEVER JUDGED. Grounding works by directing attention, not by
 * being graded. There is no "wrong" thing to see. So:
 *   * Nothing here validates *what* the user wrote. We count filled boxes, and
 *     that's all we could honestly check anyway — semantic validation would
 *     mean telling someone mid-crisis that what they noticed doesn't count.
 *   * "Let's try again" only ever means the microphone didn't catch anything.
 *     It is never about the content of an answer.
 *   * The user is NEVER trapped. Every step can be skipped, at any point,
 *     without filling anything in. A grounding exercise that won't let you
 *     leave is the opposite of grounding.
 *
 * Answers live in component state and are never sent anywhere or persisted.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import { useSpeechInput } from "../hooks/useSpeechInput";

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
    title: "Notice Your Body",
    prompt: "Name 3 things you can feel",
    placeholder: ["Something you can feel…", "And another…", "One more…"],
  },
];

const SLOTS = 3;

/* Splits one spoken utterance into separate items, so "a chair, a lamp and my
 * phone" fills three boxes rather than one. Indonesian "dan" and English "and"
 * both act as separators. */
function splitTranscript(transcript) {
  return transcript
    .split(/,|;|\bdan\b|\band\b/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function GroundingSequence() {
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

  // Speech fills the empty boxes in order, leaving anything already typed alone.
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

  const speech = useSpeechInput({ onTranscript: handleTranscript });

  // "Let's try again" is ONLY ever about the mic not catching sound — never
  // about what the user said.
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
      return;
    }
    // A brief "Perfect!" beat between steps, as in the reference flow.
    setPraise(true);
    setTimeout(() => {
      setPraise(false);
      setStepIndex((i) => i + 1);
    }, 900);
  }, [stepIndex]);

  const onNext = useCallback(() => {
    if (filledCount < SLOTS) {
      // A nudge, not a rejection — and the skip button below still works.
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
        <p className="seq-title">You did that.</p>
        <p className="seq-done">
          You just brought yourself back to the room. If it helped, you can go
          through it again any time.
        </p>
        <button
          type="button"
          className="btn btn-ghost"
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

      {/* Speech is offered, never required. */}
      {speech.supported && (
        <div className="seq-mic-wrap">
          <button
            type="button"
            className={`seq-mic${speech.listening ? " listening" : ""}`}
            onClick={speech.listening ? speech.stop : speech.start}
            aria-label={speech.listening ? "Stop listening" : "Say your answers out loud"}
          >
            {speech.listening ? <WaveIcon /> : <MicIcon />}
          </button>
          <p className="seq-mic-hint">
            {micMessage || "Tap to say them out loud, or just type."}
          </p>
        </div>
      )}

      {nudge && <p className="seq-nudge" role="status">{nudge}</p>}

      <div className="seq-actions">
        <button type="button" className="btn btn-primary" onClick={onNext}>
          {stepIndex === STEPS.length - 1 ? "Done" : "Next"}
        </button>
        {/* Never trapped. */}
        <button type="button" className="btn btn-ghost" onClick={advance}>
          Skip this one
        </button>
      </div>
    </section>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path
        d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Z"
        fill="currentColor"
      />
      <path
        d="M18 11a6 6 0 0 1-12 0M12 17v4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function WaveIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      {[3, 8, 13, 18].map((x, i) => (
        <rect
          key={x}
          className={`wave-bar wave-bar-${i}`}
          x={x}
          y="8"
          width="3"
          height="8"
          rx="1.5"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}
