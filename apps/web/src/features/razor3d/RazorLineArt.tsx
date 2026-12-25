/**
 * The razor as a gold line drawing: the same outline as the 3D model (razor-geometry.ts,
 * scaled ×55 around the pivot). Shown where WebGL can't run and while the 3D loads.
 */
export function RazorLineArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="razor-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffdb65" />
          <stop offset="1" stopColor="#f7aa1c" />
        </linearGradient>
      </defs>
      <g transform="rotate(-22 200 200)" stroke="url(#razor-gold)" strokeWidth="1.2">
        {/* handle */}
        <path
          d="M216.5 189 L35 183.5 Q9.7 183.5 9.7 200 Q9.7 217.6 35 217.6 L216.5 212.1 Q230.8 200 216.5 189 Z"
          strokeOpacity="0.7"
        />
        <path d="M40 200 H190" strokeOpacity="0.35" strokeDasharray="2 5" />
        <circle cx="26.75" cy="200" r="2.6" fill="url(#razor-gold)" stroke="none" />
        {/* blade, half open on the pivot */}
        <g transform="rotate(-38 200 200)">
          <path d="M223.1 186.8 L360.6 186.8 L368.3 189 L368.3 226.4 Q367.75 230.8 361.7 230.8 Q307.25 234.1 256.1 227.5 C240.7 225.85 230.8 214.3 224.2 206.6 L205.5 205.5 L168.1 203.85 Q150.5 203.3 148.85 213.2 Q147.75 218.15 152.7 216.5 Q156 193.4 168.1 192.85 L212.1 191.75 Q218.7 188.45 223.1 186.8 Z" />
          <path d="M256.1 227.8 Q307.25 234.4 361.7 231.1" stroke="#ffdb65" strokeWidth="2" />
          {/* hollow-grind line */}
          <path d="M262 222 Q310 226 364 223" strokeOpacity="0.4" />
        </g>
        <circle cx="200" cy="200" r="3.4" fill="url(#razor-gold)" stroke="none" />
      </g>
    </svg>
  );
}
