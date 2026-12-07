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
            <ArrowCircleRightIcon size={22} />
          </Link>
          <Link to="/" className="btn btn-quiet">
            Need support right now? Open Selfty without signing in
          </Link>
        </div>
      </div>
    </MobileShell>
  );
}
