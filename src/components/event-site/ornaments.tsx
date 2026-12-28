import type { Ornament } from "@/lib/site-templates";

/** Divisor de seção: linha fina com detalhe central (casamento/15 anos) ou ondinha (festas infantis). */
export function Divider({ ornament, className = "" }: { ornament: Ornament; className?: string }) {
  if (ornament === "confetti" || ornament === "clouds")
    return (
      <svg viewBox="0 0 120 12" className={`mx-auto h-3 w-28 ${className}`} aria-hidden fill="none">
        <path d="M2 6c8-8 12 8 20 0s12 8 20 0 12 8 20 0 12 8 20 0 12 8 20 0 12 8 16 0" stroke="var(--pg-accent)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  if (ornament === "none") return <span className={`mx-auto block h-1 w-12 rounded-full bg-[var(--pg-accent)] ${className}`} aria-hidden />;
  return (
    <svg viewBox="0 0 200 16" className={`mx-auto h-4 w-48 ${className}`} aria-hidden fill="none">
      <path d="M8 8h72M120 8h72" stroke="currentColor" strokeOpacity=".45" strokeWidth="1" />
      {ornament === "sparkles" ? (
        <path d="M100 1l2.2 4.8L107 8l-4.8 2.2L100 15l-2.2-4.8L93 8l4.8-2.2z" fill="var(--pg-accent)" />
      ) : (
        <>
          <path d="M100 2l6 6-6 6-6-6z" stroke="var(--pg-accent)" strokeWidth="1.2" />
          <circle cx="86" cy="8" r="1.6" fill="var(--pg-accent)" />
          <circle cx="114" cy="8" r="1.6" fill="var(--pg-accent)" />
        </>
      )}
    </svg>
  );
}

// posições fixas (renderização igual no servidor e no navegador)
const CONFETTI: [number, number, number, number, "c" | "s" | "t" | "w"][] = [
  [6, 12, 14, 0, "c"], [16, 70, 10, 20, "s"], [28, 22, 12, 45, "t"], [44, 82, 9, 0, "c"], [58, 10, 16, 15, "w"], [70, 64, 11, 30, "s"],
  [84, 18, 13, 0, "c"], [92, 76, 15, -20, "t"], [36, 52, 8, 0, "c"], [78, 42, 9, 60, "s"], [10, 44, 10, -30, "w"], [52, 34, 7, 0, "c"],
];

/** Fundo decorativo da abertura (confetes, brilhos ou nuvens), sempre atrás do conteúdo e ignorado por leitores de tela. */
export function HeroDecor({ ornament }: { ornament: Ornament }) {
  if (ornament === "confetti")
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {CONFETTI.map(([x, y, size, rot, kind], i) => {
          const color = i % 3 === 0 ? "var(--pg-accent)" : i % 3 === 1 ? "var(--pg-accent2)" : "#FFC23D";
          const style = { left: `${x}%`, top: `${y}%`, width: size * 1.6, height: size * 1.6, transform: `rotate(${rot}deg)`, opacity: 0.85 };
          return (
            <svg key={i} viewBox="0 0 20 20" className="absolute" style={style}>
              {kind === "c" && <circle cx="10" cy="10" r="8" fill={color} />}
              {kind === "s" && <rect x="3" y="3" width="14" height="14" rx="3" fill={color} />}
              {kind === "t" && <path d="M10 2l8 15H2z" fill={color} />}
              {kind === "w" && <path d="M1 12c3-6 6 6 9 0s6 6 9 0" stroke={color} strokeWidth="3" fill="none" strokeLinecap="round" />}
            </svg>
          );
        })}
      </div>
    );
  if (ornament === "sparkles")
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {CONFETTI.slice(0, 9).map(([x, y, size], i) => (
          <svg key={i} viewBox="0 0 20 20" className="absolute" style={{ left: `${x}%`, top: `${y}%`, width: size * 1.3, height: size * 1.3, opacity: 0.7 }}>
            <path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z" fill={i % 2 ? "#FFFFFF" : "var(--pg-accent2)"} />
          </svg>
        ))}
      </div>
    );
  if (ornament === "clouds")
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {[[4, 14, 140], [62, 6, 180], [78, 62, 150], [18, 72, 120]].map(([x, y, w], i) => (
          <svg key={i} viewBox="0 0 120 60" className="absolute" style={{ left: `${x}%`, top: `${y}%`, width: w, opacity: 0.9 }}>
            <path d="M24 52h70a22 22 0 0 0 2-44 30 30 0 0 0-56 8A18 18 0 0 0 24 52z" fill={i % 2 ? "#FFFFFF" : "var(--pg-accent2)"} />
          </svg>
        ))}
      </div>
    );
  return null;
}

/** Ondinha entre a abertura e o conteúdo (modelos divertidos). */
export function Wave({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 1440 60" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-8 w-full sm:h-12" aria-hidden>
      <path d="M0 30c120 30 240 30 360 0s240-30 360 0 240 30 360 0 240-30 360 0v30H0z" fill={color} />
    </svg>
  );
}
