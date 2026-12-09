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

export function AppleIcon({ size = 21 }) {
  const w = Math.round((size * 19) / 22);
  return (
    <svg viewBox="0 0 19 22" width={w} height={size} fill="none" aria-hidden="true">
      <path
        d="M17.7339 16.7585C17.4087 17.5098 17.0238 18.2013 16.5778 18.8372C15.9698 19.7039 15.472 20.3039 15.0884 20.6371C14.4938 21.184 13.8566 21.4641 13.1743 21.48C12.6845 21.48 12.0938 21.3406 11.4063 21.0579C10.7164 20.7765 10.0825 20.6371 9.50278 20.6371C8.89484 20.6371 8.24282 20.7765 7.54541 21.0579C6.84694 21.3406 6.28426 21.488 5.85405 21.5026C5.19978 21.5304 4.54764 21.2424 3.89668 20.6371C3.48121 20.2747 2.96154 19.6535 2.33899 18.7734C1.67105 17.8336 1.12191 16.7439 0.691703 15.5014C0.230966 14.1594 0 12.8599 0 11.6018C0 10.1607 0.311406 8.91769 0.935146 7.87608C1.42535 7.03943 2.0775 6.37945 2.89371 5.89495C3.70992 5.41045 4.59184 5.16356 5.54159 5.14776C6.06126 5.14776 6.74274 5.30851 7.58961 5.62443C8.4341 5.94141 8.97634 6.10216 9.21407 6.10216C9.39181 6.10216 9.99418 5.9142 11.0153 5.53947C11.981 5.19196 12.796 5.04807 13.4637 5.10475C15.2729 5.25077 16.6322 5.96397 17.5361 7.24889C15.9181 8.2293 15.1176 9.60249 15.1336 11.3641C15.1482 12.7362 15.6459 13.878 16.6242 14.7846C17.0676 15.2054 17.5627 15.5306 18.1136 15.7616C17.9941 16.108 17.868 16.4399 17.7339 16.7585V16.7585ZM13.5845 0.430211C13.5845 1.50568 13.1916 2.50984 12.4084 3.43927C11.4633 4.5442 10.3202 5.18267 9.08054 5.08192C9.06474 4.9529 9.05558 4.81711 9.05558 4.67441C9.05558 3.64197 9.50504 2.53705 10.3032 1.63362C10.7017 1.1762 11.2085 0.795867 11.8231 0.492464C12.4363 0.193589 13.0164 0.0283043 13.5619 0C13.5779 0.143773 13.5845 0.287555 13.5845 0.430197V0.430211Z"
        fill="black"
      />
    </svg>
  );
}

/* Active subscriber star badge (Figma Profile 62:79 / node 337:441). */
export function StarBadgeIcon({ size = 17, color = "#FFE082" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.4l2.86 5.8 6.4.93-4.63 4.51 1.09 6.37L12 17l-5.72 3.01 1.09-6.37L2.74 9.13l6.4-.93L12 2.4Z"
        fill={color}
      />
    </svg>
  );
}
