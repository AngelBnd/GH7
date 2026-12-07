import { NavLink } from "react-router-dom";
import { ContactsIcon, HomeIcon, ProfileIcon } from "./Icons";

export default function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <NavLink
        to="/"
        end
        className={({ isActive }) => `bottom-nav-item${isActive ? " active" : ""}`}
      >
        {({ isActive }) => (
          <>
            <span className="bottom-nav-icon">
              <HomeIcon filled={isActive} size={24} />
            </span>
            <span className="bottom-nav-label">Home</span>
            {isActive && <span className="bottom-nav-dot" aria-hidden="true" />}
          </>
        )}
      </NavLink>

      <NavLink
        to="/contacts"
        className={({ isActive }) => `bottom-nav-item${isActive ? " active" : ""}`}
      >
        {({ isActive }) => (
          <>
            <span className="bottom-nav-icon">
              <ContactsIcon filled={isActive} size={24} />
            </span>
            <span className="bottom-nav-label">Contact</span>
            {isActive && <span className="bottom-nav-dot" aria-hidden="true" />}
          </>
        )}
      </NavLink>

      <NavLink
        to="/profile"
        className={({ isActive }) => `bottom-nav-item${isActive ? " active" : ""}`}
      >
        {({ isActive }) => (
          <>
            <span className="bottom-nav-icon">
              <ProfileIcon filled={isActive} size={24} />
            </span>
            <span className="bottom-nav-label">Profile</span>
            {isActive && <span className="bottom-nav-dot" aria-hidden="true" />}
          </>
        )}
      </NavLink>
    </nav>
  );
}
