/* The grounding overlay.
 *
 * Renders synchronously on trigger with zero network dependency. Everything it
 * shows — including the crisis number — is already on the device.
 *
 * The breathing circle animates via CSS; under prefers-reduced-motion the
 * stylesheet swaps it for static text. That fallback lives in CSS on purpose,
 * so it can't be broken by JS failing to run.
 */

import ResourceLinks from "./ResourceLinks";

export default function GroundingOverlay({
  calmed,
  statusLines,
  resources,
  onCancel,
}) {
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
          <div className="breathing-circle" aria-hidden="true" />
          <p className="breathing-text">Breathe in… and out…</p>
          <p className="breathing-text-static">
            Try slow breaths: in for 4 counts, hold for 4, out for 4. Repeat as
            long as it helps.
          </p>
        </div>

        <section className="grounding-steps">
          <h2>Notice what's around you</h2>
          <ul>
            <li><strong>5</strong> things you can see</li>
            <li><strong>4</strong> things you can touch</li>
            <li><strong>3</strong> things you can hear</li>
            <li><strong>2</strong> things you can smell</li>
            <li><strong>1</strong> thing you can taste</li>
          </ul>
          <p>Take your time. There's no wrong way to do this.</p>
        </section>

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
