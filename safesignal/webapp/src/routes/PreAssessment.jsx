/* First-time Pre-Assessment flow after Sign Up — aligned with Figma Asses 0 (node 32:412).
 *
 * Flow:
 *   1. Intro (Figma 32:412): "Pre-assessment" / "Before we begin, we'd like to
 *      understand how you're feeling today." / "Start Assessment"
 *   2. Step-by-step C-SSRS questions (Figma Asses 1–6)
 *   3. Calm Result (or ProfessionalHelp for high) — persists POST /pre-assessment
 *      and marks `pre_assessment_completed = true`
 *   4. Optional skippable Emergency Contact setup (Figma 52:51) if 0 contacts
 *   5. Enter Home (/home)
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import ProfessionalHelp from "../components/ProfessionalHelp";
import ResourceLinks from "../components/ResourceLinks";
import {
  AssessmentIntroScreen,
  AssessmentQuestionsScreen,
  OnboardingEmergencyContact,
} from "../components/AssessmentWizard";
import { ArrowCircleRightIcon } from "../components/Icons";
import { api } from "../api";
import { useApp } from "../context/AppContext";

export default function PreAssessment() {
  const navigate = useNavigate();
  const { authUser, clearAuth, markPreAssessmentCompleted } = useApp();

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [followUp, setFollowUp] = useState("");
  const [contacts, setContacts] = useState([]);

  // Wizard phase: "intro" | "questions" | "result" | "contact"
  const [phase, setPhase] = useState("intro");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [result, setResult] = useState(null);
  const [justCompleted, setJustCompleted] = useState(false);

  const bootedRef = useRef(false);

  const guard = useCallback(
    async (path, opts) => {
      try {
        return await api(path, opts);
      } catch (err) {
        if (err.status === 401) {
          clearAuth();
          navigate("/signin", { replace: true });
          return null;
        }
        throw err;
      }
    },
    [clearAuth, navigate]
  );

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;

    (async () => {
      try {
        const meta = await guard("/assessment/questions");
        if (!meta) return;
        setQuestions(meta.questions);
        setFollowUp(meta.q6_follow_up);

        const mine = await guard("/me/contacts");
        if (mine) setContacts(mine.contacts || []);
        setLoading(false);
      } catch (err) {
        setPageError(err.message || "Couldn't load your pre-assessment.");
        setLoading(false);
      }
    })();
  }, [guard]);

  // If the account has already completed Pre-Assessment earlier (not during
  // this active session), send them directly to Home.
  if (authUser?.pre_assessment_completed && !justCompleted) {
    return <Navigate to="/home" replace />;
  }

  async function submitPreAssessment(payload) {
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await guard("/pre-assessment", {
        method: "POST",
        body: payload,
      });
      if (res) {
        setJustCompleted(true);
        markPreAssessmentCompleted();
        setResult(res);
        setPhase("result");
      }
    } catch (err) {
      setFormError(err.message || "Couldn't save your answers. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <MobileShell tone="gradient">
        <p className="muted" style={{ textAlign: "center", marginTop: 64 }}>
          Loading…
        </p>
      </MobileShell>
    );
  }

  if (pageError) {
    return (
      <MobileShell tone="gradient">
        <h1 className="page-title page-title-sm">Pre-assessment</h1>
        <p className="error-banner" role="alert">
          {pageError}
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => window.location.reload()}
        >
          Try Again
        </button>
      </MobileShell>
    );
  }

  // ---- Phase 1: Intro (Figma Asses 0 / node 32:412) -----------------------
  if (phase === "intro") {
    return (
      <AssessmentIntroScreen
        eyebrow="Pre-assessment"
        headline="Before we begin, we'd like to understand how you're feeling today."
        ctaLabel="Start Assessment"
        onStart={() => setPhase("questions")}
      />
    );
  }

  // ---- Phase 2: Step-by-Step C-SSRS Wizard (Figma Asses 1–6) --------------
  if (phase === "questions") {
    return (
      <AssessmentQuestionsScreen
        questions={questions}
        followUp={followUp}
        submitting={submitting}
        formError={formError}
        onClearError={() => setFormError(null)}
        onExitToIntro={() => setPhase("intro")}
        onComplete={submitPreAssessment}
      />
    );
  }

  // ---- Phase 3: Calm Result Screen (No Stage Labels, Always Shows 119) ----
  if (phase === "result" && result) {
    const isHigh = result.next_step === "professional_help";
    const needsContact =
      result.next_step === "collect_contact" && contacts.length === 0;

    return (
      <MobileShell tone={isHigh ? "warm" : "calm"}>
        <h1 className="page-title page-title-sm" style={{ marginBottom: 18 }}>
          Pre-assessment Support
        </h1>

        {isHigh ? (
          <ProfessionalHelp
            headline={result.headline}
            body={result.body}
            resources={result.resources}
          />
        ) : (
          <section className="result-card">
            <h2>{result.headline}</h2>
            <p className="lead">{result.body}</p>
            <ResourceLinks resources={result.resources} />
            {result.offer_reach_button && (
              <Link
                className="btn btn-primary"
                to="/home?reach=1"
                style={{ marginTop: 6 }}
              >
                Reach my contacts now
              </Link>
            )}
          </section>
        )}

        <div className="stack" style={{ marginTop: "auto", paddingTop: 12 }}>
          {needsContact ? (
            <>
              <button
                type="button"
                className="btn btn-white"
                onClick={() => setPhase("contact")}
              >
                <span>Next: Emergency Contact</span>
                <ArrowCircleRightIcon size={20} />
              </button>
              <Link to="/home" replace className="btn btn-quiet">
                Continue to Home
              </Link>
            </>
          ) : (
            <Link to="/home" replace className="btn btn-white">
              <span>Continue to Home</span>
              <ArrowCircleRightIcon size={20} />
            </Link>
          )}
        </div>
      </MobileShell>
    );
  }

  // ---- Phase 4: Skippable Emergency Contact (Figma 52:51) -----------------
  return (
    <MobileShell tone="gradient">
      <OnboardingEmergencyContact
        onDone={() => navigate("/home", { replace: true })}
      />
    </MobileShell>
  );
}
