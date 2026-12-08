/* Initial landing page — Figma Welcome (node 15:3).
 *
 * Selfty requires an account (buyers of Selfty Ring sign in or create an
 * account before entering the app).
 */

import { Link } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import { ArrowCircleRightIcon } from "../components/Icons";

export default function Welcome() {
  return (
    <MobileShell tone="gradient">
      <div className="welcome-screen">
        <p className="welcome-eyebrow">Welcome,</p>
        <h1 className="welcome-hero">You are safe here</h1>
        <div className="welcome-actions">
          <Link to="/signin" className="btn welcome-continue-btn">
            <span>Continue</span>
            <ArrowCircleRightIcon size={21} />
          </Link>
        </div>
      </div>
    </MobileShell>
  );
}
