/* The global crisis grounding overlay.
 *
 * Renders synchronously on trigger with ZERO network dependency. Everything it
 * shows — including the 119 crisis hotline — is baked into the bundle.
 *
 * Visuals follow Figma's calming sky-blue Breathing & Grounding screens, while
 * strictly keeping the hotline, live status feed, and cancel button visible
 * throughout. Under `prefers-reduced-motion: reduce`, CSS swaps the animated
 * orb for static breathing instructions so JS failure can never break it.
 */

import { useEffect, useState } from "react";
import GroundingSequence from "./GroundingSequence";
import ResourceLinks from "./ResourceLinks";

export default function GroundingOverlay({
  calmed,
  statusLines,
  resources,
  lang,
  onCancel,
}) {
  const [inhale, setInhale] = useState(true);

  useEffect(() => {
    if (calmed) return undefined;
    const id = setInterval(() => setInhale((v) => !v), 4000);
    return () => clearInterval(id);
  }, [calmed]);

  return (
    <div
      className={`overlay${calmed ? " calmed" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Grounding support"
    >
      <div className="overlay-inner">
        <p className="reassure">You're not alone. Reaching out to your contact now.</p>
        <p className="reassure-sub">
          These steps work right here on your device, even with no signal.
        </p>

        <div className="breathing-wrap">
          <h2 className="breathing-heading">Breathing</h2>
          <div className="breathing-circle" aria-hidden="true" />
          <p className="breathing-text">
            {calmed ? "Take your time." : inhale ? "Breathe In" : "Breathe Out"}
          </p>
          <p className="breathing-text-static">
            Try slow breaths: in for 4 counts, hold for 4, out for 4. Repeat as
            long as it helps.
          </p>
        </div>

        {/* 3-3-3: see, hear, feel. Spoken or typed — both work, neither required. */}
        <GroundingSequence lang={lang} />

        {/* Always present during an alert, whatever the server manages to do. */}
        <section className="overlay-resources">
          <h2 className="visually-hidden">Call for support</h2>
          <ResourceLinks resources={resources} />
        </section>

        <section className="live-status" aria-live="polite">
          <h2 className="visually-hidden">Contact status</h2>
          <ul>
            {statusLines.map((line, i) => (
              <li key={i} className={line.isError ? "status-error" : undefined}>
                {line.text}
              </li>
            ))}
          </ul>
        </section>

        <button className="btn btn-cancel" type="button" onClick={onCancel}>
          I'm OK — cancel the alert
        </button>
      </div>
    </div>
  );
}
