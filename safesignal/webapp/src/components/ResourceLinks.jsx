/* Tap-to-dial crisis resources.
 *
 * The handset places the call, which is why a short code like 119 works here
 * when Twilio can't dial it. Shown on every assessment result (every stage,
 * including "none") and throughout the alert overlay.
 */

export default function ResourceLinks({ resources = [] }) {
  return (
    <>
      {resources.map((r) => (
        <a className="resource-link" key={r.tel + r.label} href={`tel:${r.tel}`}>
          <strong>Call {r.label}</strong>
          {r.note ? <span className="resource-note">{r.note}</span> : null}
        </a>
      ))}
    </>
  );
}
