import BottomNav from "./BottomNav";

export default function MobileShell({
  children,
  showNav = false,
  tone = "gradient",
  className = "",
}) {
  return (
    <div className="app-viewport">
      <div className={`mobile-frame tone-${tone}${showNav ? " has-nav" : ""} ${className}`}>
        <main id="main-screen" className="screen-content">
          {children}
        </main>
        {showNav && <BottomNav />}
      </div>
    </div>
  );
}
