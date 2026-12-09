/* Contacts tab (Figma Contact 218:47, Reorder 261:1830, Pop Up: Reorder 261:1814).
 *
 * - Priority timeline (1, 2, ...) mirrors `contact_list()` call order.
 * - Default crisis hotline (119 ext. 8) stays pinned as a read-only fallback
 *   item at the bottom — never sent to Twilio and always tap-to-dial.
 * - Reorder supports both drag-and-drop AND accessible up/down buttons so
 *   mobile touch & keyboard users can reorder reliably.
 */

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import {
  BookmarkAddIcon,
  CloseIcon,
  DragHandleIcon,
  EditIcon,
  MoreVerticalIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
} from "../components/Icons";
import { api } from "../api";
import { DEFAULT_RESOURCES } from "../config";

function initialsOf(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}

export default function Contacts() {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const [reordering, setReordering] = useState(false);
  const [draftOrder, setDraftOrder] = useState([]);
  const [dragIdx, setDragIdx] = useState(null);
  const [savingOrder, setSavingOrder] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api("/me/contacts");
      setContacts(res.contacts || []);
      setSignedOut(false);
    } catch (err) {
      if (err.status === 401) {
        setSignedOut(true);
      } else {
        setError(err.message || "Couldn't load contacts right now.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function startReorder() {
    setMenuOpen(false);
    setSearchOpen(false);
    setQuery("");
    setDraftOrder([...contacts]);
    setReordering(true);
  }

  function moveItem(from, to) {
    if (to < 0 || to >= draftOrder.length || from === to) return;
    setDraftOrder((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }

  async function saveOrder() {
    setSavingOrder(true);
    setError(null);
    try {
      const res = await api("/me/contacts/reorder", {
        method: "PUT",
        body: { contact_ids: draftOrder.map((c) => c.id) },
      });
      setContacts(res.contacts || draftOrder);
      setReordering(false);
    } catch (err) {
      setError(err.message || "Couldn't save contact order.");
    } finally {
      setSavingOrder(false);
    }
  }

  const filtered = query.trim()
    ? contacts.filter((c) => {
      const q = query.trim().toLowerCase();
      return (
        c.label.toLowerCase().includes(q) ||
        (c.relation || "").toLowerCase().includes(q) ||
        c.phone_e164.toLowerCase().includes(q)
      );
    })
    : contacts;

  const hotline = DEFAULT_RESOURCES[0];

  return (
    <MobileShell showNav tone="gradient">
      <h1 className="page-title">Contacts</h1>

      {!signedOut && !reordering && (
        <div className="contacts-toolbar">
          <Link
            to="/contacts/new"
            className="icon-toolbar-btn"
            aria-label="Add contact"
            title="Add contact"
          >
            <PlusIcon size={19} />
          </Link>
          <button
            type="button"
            className="icon-toolbar-btn"
            aria-label="Search contacts"
            title="Search contacts"
            onClick={() => {
              setSearchOpen((v) => !v);
              setMenuOpen(false);
            }}
          >
            <SearchIcon size={17} />
          </button>
          <button
            type="button"
            className="icon-toolbar-btn"
            aria-label="More contact options"
            title="More options"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <MoreVerticalIcon size={19} />
          </button>

          {menuOpen && (
            <div className="popover-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={startReorder}
                disabled={contacts.length < 2}
              >
                Reorder Contacts
              </button>
            </div>
          )}
        </div>
      )}

      {searchOpen && !reordering && (
        <div className="search-bar-wrap">
          <div className="selfty-input-wrap">
            <span
              style={{
                display: "inline-flex",
                paddingLeft: 14,
                color: "rgba(12, 12, 12, 0.48)",
              }}
              aria-hidden="true"
            >
              <SearchIcon size={16} />
            </span>
            <input
              className="selfty-input"
              type="text"
              placeholder="Search by name, relation, or phone…"
              aria-label="Search contacts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
            <button
              type="button"
              className="selfty-eye-btn"
              aria-label={query ? "Clear search" : "Close search"}
              onClick={() => {
                if (query) {
                  setQuery("");
                } else {
                  setSearchOpen(false);
                }
              }}
            >
              <CloseIcon size={17} />
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="muted" style={{ textAlign: "center", marginTop: 24 }}>
          Loading contacts…
        </p>
      ) : signedOut ? (
        <>
          <section className="soft-card" style={{ textAlign: "center" }}>
            <h2>Sign in to manage trusted contacts</h2>
            <p>
              Add people Selfty should call and text in priority order when you
              press your ring.
            </p>
            <div className="stack">
              <Link to="/signin" className="btn btn-primary">
                Login
              </Link>
              <Link to="/signup" className="btn btn-soft">
                Create an account
              </Link>
            </div>
          </section>

          {/* Crisis hotline stays reachable even when signed out */}
          <ol className="contact-timeline" style={{ marginTop: 14 }}>
            <li className="contact-timeline-item">
              <div className="priority-rail">
                <span className="priority-badge">1</span>
              </div>
              <div className="contact-card">
                <div className="contact-avatar avatar-tone-2" aria-hidden="true">
                  SH
                </div>
                <div className="contact-card-info">
                  <p className="contact-card-name">Crisis Hotline</p>
                  <p className="contact-card-sub">{hotline.label} · Default fallback</p>
                </div>
                <a
                  href={`tel:${hotline.tel}`}
                  className="call-pill-btn"
                  aria-label={`Call ${hotline.label}`}
                >
                  <PhoneIcon size={18} />
                </a>
              </div>
            </li>
          </ol>
        </>
      ) : reordering ? (
        <>
          <p className="muted" style={{ textAlign: "center", fontSize: 13.5, marginTop: 0 }}>
            Drag contacts or use the arrows to arrange call priority.
          </p>

          <ul className="contact-timeline" style={{ marginBottom: 24 }}>
            {draftOrder.map((c, idx) => (
              <li
                key={c.id}
                className={`contact-card draggable${dragIdx === idx ? " dragging" : ""}`}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) moveItem(dragIdx, idx);
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
              >
                <div
                  className={`contact-avatar avatar-tone-${idx % 4}`}
                  aria-hidden="true"
                >
                  {initialsOf(c.label)}
                </div>
                <div className="contact-card-info">
                  <p className="contact-card-name">{c.label}</p>
                  <p className="contact-card-sub">
                    {c.relation ? `Relation: ${c.relation}` : c.phone_e164}
                  </p>
                </div>
                <div className="reorder-controls">
                  <button
                    type="button"
                    className="reorder-arrow-btn"
                    aria-label={`Move ${c.label} up`}
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, idx - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="reorder-arrow-btn"
                    aria-label={`Move ${c.label} down`}
                    disabled={idx === draftOrder.length - 1}
                    onClick={() => moveItem(idx, idx + 1)}
                  >
                    ↓
                  </button>
                  <span style={{ color: "rgba(12,12,12,0.45)", display: "inline-flex" }}>
                    <DragHandleIcon size={18} />
                  </span>
                </div>
              </li>
            ))}

            {/* Default hotline stays fixed at the bottom as fallback */}
            <li className="contact-card" style={{ opacity: 0.85 }}>
              <div className="contact-avatar avatar-tone-2" aria-hidden="true">
                SH
              </div>
              <div className="contact-card-info">
                <p className="contact-card-name">Crisis Hotline</p>
                <p className="contact-card-sub">{hotline.label} · Default fallback</p>
              </div>
            </li>
          </ul>

          <div className="stack">
            <button
              type="button"
              className="btn btn-deep"
              disabled={savingOrder}
              onClick={saveOrder}
            >
              <BookmarkAddIcon size={18} />
              <span>{savingOrder ? "Saving…" : "Save Order"}</span>
            </button>
            <button
              type="button"
              className="btn btn-danger-soft"
              disabled={savingOrder}
              onClick={() => setReordering(false)}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <ol className="contact-timeline">
            {filtered.map((c, idx) => (
              <li className="contact-timeline-item" key={c.id}>
                <div className="priority-rail">
                  <span className="priority-badge">{idx + 1}</span>
                </div>
                <div className="contact-card">
                  <div
                    className={`contact-avatar avatar-tone-${idx % 4}`}
                    aria-hidden="true"
                  >
                    {initialsOf(c.label)}
                  </div>
                  <div className="contact-card-info">
                    <p className="contact-card-name">{c.label}</p>
                    <p className="contact-card-sub">
                      {c.relation ? `Relation: ${c.relation}` : c.phone_e164}
                    </p>
                  </div>
                  <Link
                    to={`/contacts/${c.id}/edit`}
                    className="edit-circle-btn"
                    aria-label={`Edit ${c.label}`}
                  >
                    <EditIcon size={15} />
                  </Link>
                </div>
              </li>
            ))}

            {/* Default Emergency Contact fallback — always visible, tap-to-dial 119 */}
            <li className="contact-timeline-item">
              <div className="priority-rail">
                <span className="priority-badge">{filtered.length + 1}</span>
              </div>
              <div className="contact-card">
                <div className="contact-avatar avatar-tone-2" aria-hidden="true">
                  SH
                </div>
                <div className="contact-card-info">
                  <p className="contact-card-name">Crisis Hotline</p>
                  <p className="contact-card-sub">{hotline.label} · Default fallback</p>
                </div>
                <a
                  href={`tel:${hotline.tel}`}
                  className="call-pill-btn"
                  aria-label={`Call ${hotline.label}`}
                >
                  <PhoneIcon size={18} />
                </a>
              </div>
            </li>
          </ol>

          {query.trim() && filtered.length === 0 && (
            <p className="fine-print" style={{ textAlign: "center", marginTop: 14 }}>
              No contacts match “{query.trim()}”.
            </p>
          )}

          {contacts.length === 0 && !query.trim() && (
            <p className="fine-print" style={{ textAlign: "center", marginTop: 18 }}>
              You haven't added a personal trusted contact yet. Tap{" "}
              <strong>+</strong> above anytime, or rely on the crisis hotline.
            </p>
          )}
        </>
      )}
    </MobileShell>
  );
}
