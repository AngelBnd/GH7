/* Shared C-SSRS wizard steps & post-assessment Emergency Contact onboarding.
 *
 * Used by both:
 *   - /pre-assessment (first-time onboarding right after Sign Up, Figma 32:412)
 *   - /checkin        (daily Check-In after Login or from Home, Figma 242:1568)
 *
 * SAFETY RULES PRESERVED:
 *   - Verbatim C-SSRS questions & examples come strictly from /assessment/questions.
 *   - Conditional routing: Q2=no skips directly to Q6; Q6=yes asks 3-month recency.
 *   - `result.stage` routes the branch and is NEVER displayed as a label/score.
 *   - Every stage (including "none") displays crisis resources (tel:119).
 *   - No auto-triggering of calls from screening answers.
 */

import { useMemo, useState } from "react";
import MobileShell from "./MobileShell";
import {
  ArrowCircleLeftIcon,
  BookmarkAddIcon,
  PhoneIcon,
  RelationIcon,
  UserFieldIcon,
} from "./Icons";
import { api } from "../api";

export function AssessmentIntroScreen({
  eyebrow,
  headline,
  ctaLabel = "Start Assessment",
  busy = false,
  onStart,
  secondaryAction = null,
}) {
  return (
    <MobileShell tone="gradient">
      <div className="preassess-screen">
        <p className="preassess-eyebrow">{eyebrow}</p>

        <h1 className="preassess-hero">{headline}</h1>

        <div className="preassess-actions">
          <button
            type="button"
            className="btn preassess-start-btn"
            disabled={busy}
            onClick={onStart}
          >
            {busy ? "Starting…" : ctaLabel}
          </button>
          {secondaryAction}
        </div>
      </div>
    </MobileShell>
  );
}

export function AssessmentQuestionsScreen({
  questions,
  followUp,
  submitting,
  formError,
  onClearError,
  onExitToIntro,
  onComplete,
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState({});

  const questionById = useMemo(() => {
    const map = {};
    for (const q of questions) map[q.id] = q;
    return map;
  }, [questions]);

  const activeSteps = useMemo(() => {
    if (!questions.length) return [];
    const list = [];
    if (questionById.q1) list.push({ ...questionById.q1, progressSlot: 0 });
    if (questionById.q2) list.push({ ...questionById.q2, progressSlot: 1 });

    if (answers.q2 === true) {
      if (questionById.q3) list.push({ ...questionById.q3, progressSlot: 2 });
      if (questionById.q4) list.push({ ...questionById.q4, progressSlot: 3 });
      if (questionById.q5) list.push({ ...questionById.q5, progressSlot: 4 });
    }
    if (questionById.q6) list.push({ ...questionById.q6, progressSlot: 5 });

    if (answers.q6 === true) {
      list.push({
        id: "q6_past_3_months",
        timeframe: "Past 3 months",
        text: followUp,
        example: null,
        progressSlot: 5,
      });
    }
    return list;
  }, [questions, questionById, answers.q2, answers.q6, followUp]);

  const currentStep = activeSteps[stepIdx] || null;
  if (!currentStep) return null;

  const slot = currentStep.progressSlot;
  const chosen = answers[currentStep.id];

  function handleAnswer(val) {
    if (submitting) return;
    if (onClearError) onClearError();

    const nextAnswers = { ...answers, [currentStep.id]: val };
    if (currentStep.id === "q2" && val === false) {
      nextAnswers.q3 = null;
      nextAnswers.q4 = null;
      nextAnswers.q5 = null;
    }
    if (currentStep.id === "q6" && val === false) {
      nextAnswers.q6_past_3_months = null;
    }
    setAnswers(nextAnswers);

    const nextIds = ["q1", "q2"];
    if (nextAnswers.q2 === true) nextIds.push("q3", "q4", "q5");
    nextIds.push("q6");
    if (nextAnswers.q6 === true) nextIds.push("q6_past_3_months");

    const curPos = nextIds.indexOf(currentStep.id);
    if (curPos >= 0 && curPos < nextIds.length - 1) {
      setStepIdx(curPos + 1);
    } else {
      const payload = {
        q1: nextAnswers.q1 ?? null,
        q2: nextAnswers.q2 ?? null,
        q3: nextAnswers.q2 === false ? null : (nextAnswers.q3 ?? null),
        q4: nextAnswers.q2 === false ? null : (nextAnswers.q4 ?? null),
        q5: nextAnswers.q2 === false ? null : (nextAnswers.q5 ?? null),
        q6: nextAnswers.q6 ?? null,
        q6_past_3_months:
          nextAnswers.q6 === true
            ? (nextAnswers.q6_past_3_months ?? null)
            : null,
      };
      onComplete(payload);
    }
  }

  function handleBack() {
    if (stepIdx > 0) {
      setStepIdx((i) => i - 1);
    } else if (onExitToIntro) {
      onExitToIntro();
    }
  }

  return (
    <MobileShell tone="sky">
      <div className="wizard-screen">
        <div>
          <ol className="wizard-progress" aria-label="Assessment progress">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <li
                key={i}
                className={i < slot ? "done" : i === slot ? "active" : undefined}
                aria-current={i === slot ? "step" : undefined}
              />
            ))}
          </ol>

          <button
            type="button"
            className="wizard-back-btn"
            onClick={handleBack}
            aria-label="Previous question"
          >
            <ArrowCircleLeftIcon size={26} />
          </button>
        </div>

        <div className="wizard-body">
          <span className="wizard-timeframe">{currentStep.timeframe}</span>
          <h1 className="wizard-question">{currentStep.text}</h1>
          {currentStep.example && (
            <p className="wizard-example">For example: “{currentStep.example}”</p>
          )}
        </div>

        <div>
          {formError && (
            <p className="error-banner" role="alert">
              {formError}
            </p>
          )}
          <div className="wizard-yn-row">
            <button
              type="button"
              className={`btn btn-yn btn-yn-no${chosen === false ? " selected" : ""}`}
              disabled={submitting}
              onClick={() => handleAnswer(false)}
            >
              No
            </button>
            <button
              type="button"
              className={`btn btn-yn btn-yn-yes${chosen === true ? " selected" : ""}`}
              disabled={submitting}
              onClick={() => handleAnswer(true)}
            >
              Yes
            </button>
          </div>
        </div>
      </div>
    </MobileShell>
  );
}

/* Skippable post-assessment Emergency Contact screen — aligned with Figma node 52:51. */
export function OnboardingEmergencyContact({ onDone }) {
  const [label, setLabel] = useState("");
  const [relation, setRelation] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setNote(null);

    if (!label.trim()) {
      setError("Please enter a contact name.");
      return;
    }
    if (!phone.trim()) {
      setError("Please enter a phone number.");
      return;
    }

    setBusy(true);
    try {
      const created = await api("/me/contacts", {
        method: "POST",
        body: {
          label: label.trim(),
          relation: relation.trim() || null,
          phone: phone.trim(),
          priority: 0,
        },
      });
      if (created.phone_e164 !== phone.trim()) {
        setNote(`Saved as ${created.phone_e164} — that's the number we'll dial.`);
        setTimeout(() => onDone(created), 1000);
      } else {
        onDone(created);
      }
    } catch (err) {
      setError(err.message || "Couldn't add that contact.");
      setBusy(false);
    }
  }

  return (
    <div className="emergency-onboard-screen">
      <h1 className="emergency-onboard-title">
        Emergency
        <br />
        Contact
      </h1>

      <form className="emergency-onboard-form" onSubmit={onSubmit} noValidate>
        <div className="emergency-input-group">
          <div className="login-input-wrap emergency-input-wrap">
            <span className="emergency-input-icon" aria-hidden="true">
              <UserFieldIcon size={21} />
            </span>
            <input
              className="emergency-input"
              type="text"
              placeholder="Name"
              aria-label="Contact name"
              maxLength={80}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              required
            />
          </div>

          <div className="login-input-wrap emergency-input-wrap">
            <span className="emergency-input-icon" aria-hidden="true">
              <RelationIcon size={21} />
            </span>
            <input
              className="emergency-input"
              type="text"
              placeholder="Relation"
              aria-label="Relationship"
              maxLength={60}
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
            />
          </div>

          <div className="login-input-wrap emergency-input-wrap">
            <span className="emergency-input-icon" aria-hidden="true">
              <PhoneIcon size={19} />
            </span>
            <input
              className="emergency-input"
              type="tel"
              inputMode="tel"
              placeholder="Phone Number"
              aria-label="Phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>
        </div>

        {error && (
          <p className="error-banner" role="alert" style={{ marginTop: 14, marginBottom: 0 }}>
            {error}
          </p>
        )}
        {note && (
          <p className="hint-banner" role="status" style={{ marginTop: 14, marginBottom: 0 }}>
            {note}
          </p>
        )}

        <button
          type="submit"
          className="btn btn-primary login-submit-btn emergency-save-btn"
          disabled={busy}
        >
          <BookmarkAddIcon size={19} />
          <span>{busy ? "Saving…" : "Save Contact"}</span>
        </button>
      </form>

      <div className="login-divider emergency-divider">or</div>

      <button
        type="button"
        className="btn emergency-skip-btn"
        disabled={busy}
        onClick={() => onDone(null)}
      >
        Skip for Now
      </button>

      <p className="emergency-tip">
        <strong>Tip</strong>: You can always add an emergency contact later in
        Settings. Until then, we'll provide trusted crisis hotline information
        whenever appropriate.
      </p>
    </div>
  );
}
