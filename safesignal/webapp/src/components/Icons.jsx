/* Crisp local SVG icons — zero CDN dependency, 100% offline-ready. */

export function HomeIcon({ filled = false, size = 24 }) {
  return filled ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M10.07 2.82 3.14 8.37c-.78.62-1.28 1.93-1.11 2.91l1.33 7.96c.24 1.42 1.6 2.57 3.04 2.57h11.2c1.43 0 2.8-1.16 3.04-2.57l1.33-7.96c.16-.98-.34-2.29-1.11-2.91l-6.93-5.54c-1.07-.86-2.8-.86-3.86-.01Z"
        fill="#8FC9FF"
      />
      <path
        d="M12 18.75c-.41 0-.75-.34-.75-.75v-3c0-.41.34-.75.75-.75s.75.34.75.75v3c0 .41-.34.75-.75.75Z"
        fill="#007BFF"
      />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9.02 2.84 3.63 7.04c-.9.7-1.63 2.19-1.63 3.32v7.41c0 2.32 1.89 4.22 4.21 4.22h11.58c2.32 0 4.21-1.9 4.21-4.21V10.5c0-1.21-.81-2.76-1.8-3.45l-6.18-4.33c-1.4-.98-3.65-.93-5 .12Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 17.99v-3"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ContactsIcon({ filled = false, size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="4"
        y="3"
        width="15"
        height="18"
        rx="3.5"
        fill={filled ? "#8FC9FF" : "#d0d7de"}
      />
      <circle cx="11.5" cy="9.5" r="2.75" fill={filled ? "#007BFF" : "#1c1c1e"} />
      <path
        d="M7.2 17.2c.5-2.1 2.2-3.2 4.3-3.2s3.8 1.1 4.3 3.2"
        stroke={filled ? "#007BFF" : "#1c1c1e"}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M19 8h2M19 12h2M19 16h2"
        stroke={filled ? "#007BFF" : "#1c1c1e"}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ProfileIcon({ filled = false, size = 24 }) {
  return filled ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="7.5" r="4.25" fill="#8FC9FF" />
      <path
        d="M12 13.75c-4.55 0-7.75 2.38-7.75 5.15 0 1.15.93 2.1 2.1 2.1h11.3c1.17 0 2.1-.95 2.1-2.1 0-2.77-3.2-5.15-7.75-5.15Z"
        fill="#007BFF"
      />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="7.5" r="4" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M4.8 19.5c.45-3.1 3.3-5.25 7.2-5.25s6.75 2.15 7.2 5.25"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BluetoothIcon({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m6.5 6.5 11 11L12 22V2l5.5 4.5-11 11"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HandHeartIcon({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path
        d="M21.5 15.8c-.45.4-.95.35-1.35-.05-2.6-2.3-4.65-4.1-4.65-6.25 0-1.65 1.3-2.95 2.9-2.95 1 0 1.95.5 2.45 1.3.5-.8 1.45-1.3 2.45-1.3 1.6 0 2.9 1.3 2.9 2.95 0 2.15-2.05 3.95-4.7 6.3Z"
        fill="#2d343d"
      />
      <path
        d="M5 20.5h3.5a2 2 0 0 1 2 2v5.5a2 2 0 0 1-2 2H5v-9.5Z"
        fill="#2d343d"
      />
      <path
        d="M10.5 22h5.2c1.2 0 2.3.45 3.2 1.2l1.2 1h5.4c1.3 0 2.35 1 2.35 2.25 0 1.2-.95 2.25-2.2 2.35l-8.15.7a6 6 0 0 1-3.1-.65L10.5 27v-5Z"
        fill="#8c96a4"
      />
    </svg>
  );
}

export function BellHelpIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3a6 6 0 0 0-6 6v3.6c0 .8-.3 1.6-.85 2.2L4 16h16l-1.15-1.2a3.2 3.2 0 0 1-.85-2.2V9a6 6 0 0 0-6-6Z"
        fill="#0060c8"
      />
      <path d="M9.6 18a2.5 2.5 0 0 0 4.8 0H9.6Z" fill="#0060c8" />
      <circle cx="17.5" cy="6.5" r="3" fill="#f5a623" stroke="#ffffff" strokeWidth="1.5" />
    </svg>
  );
}

export function HourglassIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 2h12v4.5a6 6 0 0 1-3 5.2l-.6.3.6.3a6 6 0 0 1 3 5.2V22H6v-4.5a6 6 0 0 1 3-5.2l.6-.3-.6-.3a6 6 0 0 1-3-5.2V2Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CheckCircleIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" fillOpacity="0.25" />
      <path
        d="m8 12.4 2.7 2.7 5.5-5.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PhoneIcon({ size = 19 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6.6 10.8a15.3 15.3 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.6 21 3 13.4 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.02l-2.22 2.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ChevronRightIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m9 6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ArrowCircleRightIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M8.5 12h7m0 0-3-3m3 3-3 3"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ArrowCircleLeftIcon({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M15.5 12h-7m0 0 3-3m-3 3 3 3"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EyeIcon({ off = false, size = 20 }) {
  return off ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 3l18 18M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5M9.9 5.1A10.2 10.2 0 0 1 12 4.9c5.2 0 9.1 4.2 10 7.1a12.3 12.3 0 0 1-3.1 4.4M6.5 6.8C4.3 8.2 2.7 10.3 2 12c.9 2.9 4.8 7.1 10 7.1 1.6 0 3.1-.4 4.4-1"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2 12c.9-2.9 4.8-7.1 10-7.1S21.1 9.1 22 12c-.9 2.9-4.8 7.1-10 7.1S2.9 14.9 2 12Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function EditIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 20h4.5L19.8 8.7a2.1 2.1 0 0 0 0-3l-1.5-1.5a2.1 2.1 0 0 0-3 0L4 15.5V20Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function PlusIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SearchIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
      <path d="m20 20-3.8-3.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function MoreVerticalIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="5.5" r="1.75" fill="currentColor" />
      <circle cx="12" cy="12" r="1.75" fill="currentColor" />
      <circle cx="12" cy="18.5" r="1.75" fill="currentColor" />
    </svg>
  );
}

export function DragHandleIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 7h14M5 12h14M5 17h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BookmarkAddIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M17 11v9l-5-3-5 3V5a2 2 0 0 1 2-2h5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19 3v6M16 6h6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LogoutIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function UserFieldIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3.8" fill="currentColor" />
      <path
        d="M5.5 19.5c.6-3.2 3.1-5 6.5-5s5.9 1.8 6.5 5"
        fill="currentColor"
      />
    </svg>
  );
}

export function RelationIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="5.5" r="2.2" fill="currentColor" />
      <circle cx="6.2" cy="16.5" r="2.2" fill="currentColor" />
      <circle cx="17.8" cy="16.5" r="2.2" fill="currentColor" />
      <circle
        cx="12"
        cy="12.5"
        r="6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.55"
      />
    </svg>
  );
}

export function BatteryIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="7" y="4" width="10" height="17" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="9.5" y="7" width="5" height="2.2" rx="0.6" fill="currentColor" />
      <rect x="9.5" y="10.8" width="5" height="2.2" rx="0.6" fill="currentColor" />
      <rect x="9.5" y="14.6" width="5" height="2.2" rx="0.6" fill="currentColor" />
    </svg>
  );
}

export function PinIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"
        fill="currentColor"
      />
      <circle cx="12" cy="10" r="2.5" fill="#7c7e82" />
    </svg>
  );
}

export function CloseIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 6l12 12M18 6 6 18"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MicIcon({ size = 28 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Z"
        fill="currentColor"
      />
      <path
        d="M18 11a6 6 0 0 1-12 0M12 17v4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function WaveIcon({ size = 28 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {[3, 8, 13, 18].map((x, i) => (
        <rect
          key={x}
          className={`wave-bar wave-bar-${i}`}
          x={x}
          y="8"
          width="3"
          height="8"
          rx="1.5"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

export function GoogleIcon({ size = 20 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.51 5.51 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

export function AppleIcon({ size = 20 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="#000000"
        d="M16.37 1.64c0 1.14-.42 2.2-1.17 3-.84.9-2.06 1.56-3.25 1.46-.14-1.08.38-2.22 1.12-3.01.81-.87 2.13-1.5 3.3-1.45ZM20.23 17.1c-.46 1.04-.99 1.99-1.69 2.86-.86 1.07-1.93 2.38-3.36 2.4-1.26.02-1.6-.82-3.33-.81-1.73.01-2.1.83-3.36.81-1.43-.02-2.45-1.21-3.31-2.28-2.4-2.97-2.65-6.46-1.17-8.32 1.05-1.32 2.71-2.1 4.27-2.1 1.61 0 2.62.84 3.95.84 1.29 0 2.08-.84 3.94-.84 1.38 0 2.84.75 3.88 2.04-3.41 1.87-2.86 6.75.58 8.06-.14.48-.28.93-.4 1.34Z"
      />
    </svg>
  );
}
