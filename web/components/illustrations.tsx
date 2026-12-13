// Friendly brand illustrations built from simple shapes.

export function CircleIllustration({ className }: { className?: string }) {
  const seats = [0, 1, 2, 3, 4, 5];
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden>
      <ellipse cx="80" cy="108" rx="56" ry="6" fill="#06382A" opacity="0.08" />
      <circle cx="80" cy="58" r="40" fill="none" stroke="#A8E0C4" strokeWidth="6" strokeDasharray="4 8" strokeLinecap="round" />
      {seats.map((i) => {
        const a = (i / seats.length) * Math.PI * 2 - Math.PI / 2;
        const x = 80 + Math.cos(a) * 40;
        const y = 58 + Math.sin(a) * 40;
        const colors = ["#0E7C5A", "#2F9BD6", "#F5B83D", "#6FC9A0", "#084C38", "#C6F36B"];
        return <circle key={i} cx={x} cy={y} r="9" fill={colors[i]} stroke="#fff" strokeWidth="3" />;
      })}
      <circle cx="80" cy="58" r="18" fill="#F5B83D" />
      <circle cx="80" cy="58" r="12" fill="none" stroke="#fff" strokeWidth="2.5" opacity="0.8" />
      <text x="80" y="63" textAnchor="middle" fontSize="13" fontWeight="700" fill="#06382A">$</text>
    </svg>
  );
}

export function VaultIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden>
      <ellipse cx="80" cy="110" rx="50" ry="6" fill="#06382A" opacity="0.08" />
      <rect x="38" y="30" width="84" height="74" rx="16" fill="#0E7C5A" />
      <rect x="46" y="38" width="68" height="58" rx="10" fill="#0A6449" />
      <circle cx="80" cy="67" r="17" fill="#ECF8F2" />
      <circle cx="80" cy="67" r="17" fill="none" stroke="#C6F36B" strokeWidth="4" strokeDasharray="70 200" strokeLinecap="round" transform="rotate(-90 80 67)" />
      <rect x="77" y="58" width="6" height="12" rx="3" fill="#0E7C5A" />
      <circle cx="80" cy="73" r="4" fill="#0E7C5A" />
      <circle cx="120" cy="26" r="12" fill="#F5B83D" />
      <circle cx="134" cy="40" r="8" fill="#F5B83D" opacity="0.7" />
      <path d="M28 40 l6 -6 m0 6 l-6 -6" stroke="#6FC9A0" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function SproutIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden>
      <ellipse cx="80" cy="108" rx="54" ry="6" fill="#06382A" opacity="0.08" />
      <rect x="50" y="86" width="60" height="10" rx="5" fill="#F5B83D" />
      <rect x="54" y="74" width="52" height="10" rx="5" fill="#F5B83D" opacity="0.85" />
      <rect x="58" y="62" width="44" height="10" rx="5" fill="#F5B83D" opacity="0.7" />
      <path d="M80 62 C80 44 80 36 80 28" stroke="#0E7C5A" strokeWidth="4" strokeLinecap="round" />
      <path d="M80 42 C66 42 58 34 56 22 C70 22 78 30 80 42Z" fill="#6FC9A0" />
      <path d="M80 36 C92 36 102 28 104 16 C90 16 82 24 80 36Z" fill="#0E7C5A" />
      <circle cx="122" cy="40" r="4" fill="#C6F36B" />
      <circle cx="36" cy="54" r="3" fill="#C6F36B" />
    </svg>
  );
}
