/* Add or Edit Trusted Contact (Figma Add Contact 242:1582). */

import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import {
  BookmarkAddIcon,
  PhoneIcon,
  PlusIcon,
  RelationIcon,
  UserFieldIcon,
} from "../components/Icons";
import { api } from "../api";

function initialsOf(name) {
  if (!name || !name.trim()) return null;
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}

export default function ContactForm() {
  const navigate = useNavigate();
  const { contactId } = useParams();
  const isEdit = Boolean(contactId);

  const [label, setLabel] = useState("");
  const [phone, setPhone] = useState("");
  const [relation, setRelation] = useState("");
  const [nextPriority, setNextPriority] = useState(0);
  const [loading, setLoading] = useState(isEdit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);

  useEffect(() => {
    let active = true;
    api("/me/contacts")
      .then((res) => {
        if (!active) return;
        const list = res.contacts || [];
        setNextPriority(list.length);
        if (isEdit) {
          const found = list.find((c) => String(c.id) === String(contactId));
          if (!found) {
            setError("Contact not found.");
          } else {
            setLabel(found.label);
            setPhone(found.phone_e164);
            setRelation(found.relation || "");
          }
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) {
          navigate("/signin", { replace: true });
        } else {
          setError(err.message || "Couldn't load contacts.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [isEdit, contactId, navigate]);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setNote(null);
    if (!label.trim()) return setError("Please enter a name.");
    if (!phone.trim()) return setError("Please enter a phone number.");

    setBusy(true);
    try {
      const saved = isEdit
        ? await api(`/me/contacts/${contactId}`, {
            method: "PATCH",
            body: {
              label: label.trim(),
              phone: phone.trim(),
              relation: relation.trim(),
            },
          })
        : await api("/me/contacts", {
            method: "POST",
            body: {
              label: label.trim(),
              phone: phone.trim(),
              relation: relation.trim() || null,
              priority: nextPriority,
            },
          });

      // Surface E.164 normalization transparently instead of silently rewriting.
      if (saved.phone_e164 !== phone.trim()) {
        setNote(`Saved as ${saved.phone_e164} — that's the number we'll dial.`);
        setTimeout(() => navigate("/contacts", { replace: true }), 1100);
      } else {
        navigate("/contacts", { replace: true });
      }
    } catch (err) {
      if (err.status === 401) return navigate("/signin", { replace: true });
      setError(err.message || "Couldn't save that contact.");
      setBusy(false);
    }
  }

  async function onRemove() {
    if (!isEdit || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/me/contacts/${contactId}`, { method: "DELETE" });
      navigate("/contacts", { replace: true });
    } catch (err) {
      if (err.status === 401) return navigate("/signin", { replace: true });
      setError(err.message || "Couldn't remove that contact.");
      setBusy(false);
    }
  }

  const initials = initialsOf(label);

  return (
    <MobileShell tone="gradient">
      <div style={{ textAlign: "center", paddingTop: 12 }}>
        <div className="avatar-picker-circle" aria-hidden="true">
          {initials || <PlusIcon size={38} />}
        </div>
        <span className="avatar-picker-tag">
          {isEdit ? "Edit Contact" : "New Contact"}
        </span>
      </div>

      {loading ? (
        <p className="muted" style={{ textAlign: "center" }}>
          Loading…
        </p>
      ) : (
        <form onSubmit={onSubmit} noValidate>
          <div className="contact-form-card">
            <div className="contact-underline-row">
              <span className="contact-underline-icon" aria-hidden="true">
                <UserFieldIcon size={20} />
              </span>
              <input
                className="contact-underline-input"
                type="text"
                placeholder="Name"
                aria-label="Name"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
              />
            </div>

            <div className="contact-underline-row">
              <span className="contact-underline-icon" aria-hidden="true">
                <PhoneIcon size={18} />
              </span>
              <input
                className="contact-underline-input"
                type="tel"
                placeholder="Phone (e.g. 0812 3456 7890)"
                aria-label="Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>

            <div className="contact-underline-row" style={{ marginBottom: 8 }}>
              <span className="contact-underline-icon" aria-hidden="true">
                <RelationIcon size={20} />
              </span>
              <input
                className="contact-underline-input"
                type="text"
                placeholder="Relationship (e.g. Wife, Close friend)"
                aria-label="Relationship"
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
              />
            </div>
          </div>

          <p className="fine-print" style={{ margin: "0 4px 16px" }}>
            When you press your Selfty button, this person receives an automated
            phone call and SMS asking them to check in on you. Indonesian{" "}
            <code>08xx</code> numbers normalize automatically to{" "}
            <code>+628xx</code>.
          </p>

          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}
          {note && (
            <p className="hint-banner" role="status">
              {note}
            </p>
          )}

          <div className="stack">
            <button type="submit" className="btn btn-deep" disabled={busy}>
              <BookmarkAddIcon size={18} />
              <span>{busy ? "Saving…" : "Save"}</span>
            </button>
            <button
              type="button"
              className="btn btn-danger-soft"
              disabled={busy}
              onClick={() => navigate("/contacts")}
            >
              Cancel
            </button>
            {isEdit && (
              <button
                type="button"
                className="btn btn-quiet"
                disabled={busy}
                onClick={onRemove}
                style={{ color: "#cd0000" }}
              >
                Remove Contact
              </button>
            )}
          </div>
        </form>
      )}
    </MobileShell>
  );
}
