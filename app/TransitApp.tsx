"use client";

import {
  Bell,
  BellRing,
  CalendarDays,
  ChevronRight,
  CircleAlert,
  Clock3,
  Download,
  ExternalLink,
  FlaskConical,
  Info,
  Orbit,
  Pause,
  Play,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { Body } from "astronomy-engine";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  calculateBodyPositions,
  calculateTransitEvents,
  CATEGORY_META,
  daysBetween,
  offsetDate,
  type TransitCategory,
  type TransitEvent,
  ZODIAC_SYMBOLS,
} from "./transits";

type ViewMode = "geo" | "helio";
type Filter = "all" | TransitCategory;

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

const SHORT_DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const PHASE_DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function formatDate(date: Date) {
  return DATE_FORMAT.format(date);
}

function formatShortDate(date: Date) {
  return SHORT_DATE_FORMAT.format(date);
}

function formatPhaseDate(date: Date) {
  return PHASE_DATE_FORMAT.format(date);
}

function localTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
}

function formatUtc(date: Date) {
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function formatDistance(from: Date, to: Date) {
  const hours = Math.max(0, (to.getTime() - from.getTime()) / 3_600_000);
  if (hours < 24) return `${Math.max(1, Math.round(hours))} hours`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? "day" : "days"}`;
  const months = Math.floor(days / 30.44);
  return `${months} ${months === 1 ? "month" : "months"}`;
}

function attentionLabel(event: TransitEvent) {
  if (event.attention === "pause") return "Pause cue";
  if (event.attention === "notice") return "Notice";
  return "Context";
}

type AwarenessPhase = "upcoming" | "applying" | "exact" | "separating" | "complete";

const AWARENESS_LABELS = [
  "Routine",
  "Observe",
  "Attentive",
  "Cautious",
  "Pause & verify",
] as const;

const MIND_INFLUENCE_LABELS = [
  "Minimal",
  "Background",
  "Moderate",
  "High",
  "Highest",
] as const;

function peakAwareness(event: TransitEvent) {
  if (event.attention === "pause") return 5;
  if (event.attention === "notice") return 4;
  return 3;
}

function awarenessAt(event: TransitEvent, now: Date) {
  const peak = peakAwareness(event);
  const exactBand = 12 * 60 * 60 * 1000;
  let phase: AwarenessPhase;
  let score: number;
  let detail: string;

  if (now < event.windowStart) {
    phase = "upcoming";
    score = 1;
    detail = `Window starts ${formatPhaseDate(event.windowStart)}.`;
  } else if (now < new Date(event.exact.getTime() - exactBand)) {
    phase = "applying";
    score = Math.max(2, peak - 1);
    detail = "Applying: the geometry is moving toward exact.";
  } else if (now <= new Date(event.exact.getTime() + exactBand)) {
    phase = "exact";
    score = peak;
    detail = "Exact zone: within 12 hours of the exact geometry.";
  } else if (now <= event.windowEnd) {
    phase = "separating";
    score = Math.max(2, peak - 2);
    detail = "Separating: the geometry has passed exact and is moving out of range.";
  } else {
    phase = "complete";
    score = 1;
    detail = "Window complete; return to routine awareness.";
  }

  return {
    phase,
    score,
    peak,
    label: AWARENESS_LABELS[score - 1],
    detail,
  };
}

function traditionalMindInfluence(event: TransitEvent) {
  const has = (body: Body) => event.bodies.includes(body);
  let score = 2;
  let basis = "Traditionally treated as background context rather than a direct cognition or impulse marker.";

  if (event.category === "eclipse") {
    score = event.title.toLowerCase().includes("lunar") ? 5 : 4;
    basis = event.title.toLowerCase().includes("lunar")
      ? "Traditional astrology strongly associates lunar eclipses with mood, culmination, and emotional reactivity."
      : "Traditional astrology treats solar eclipses as high-emphasis reset points, though not specifically neurological events.";
  } else if (event.category === "station") {
    if (has(Body.Mercury)) {
      score = 5;
      basis = "Mercury stations receive the strongest traditional emphasis for attention, communication, review, and mental pacing.";
    } else if (has(Body.Mars)) {
      score = 5;
      basis = "Mars stations are traditionally associated with impulse, frustration, drive, and reactive decision-making.";
    } else if (has(Body.Venus)) {
      score = 4;
      basis = "Venus stations are traditionally associated with emotional valuation, attachment, and relationship judgments.";
    } else if (has(Body.Uranus) || has(Body.Neptune)) {
      score = 4;
      basis = has(Body.Uranus)
        ? "Uranus stations are traditionally linked with disruption, restlessness, and abrupt shifts in attention."
        : "Neptune stations are traditionally linked with ambiguity, sensitivity, projection, and reduced clarity.";
    } else if (has(Body.Saturn) || has(Body.Pluto)) {
      score = 3;
      basis = has(Body.Saturn)
        ? "Saturn stations are traditionally associated with pressure, restraint, responsibility, and repetitive concern."
        : "Pluto stations are traditionally associated with fixation, control themes, and intensive review.";
    }
  } else if (event.category === "aspect") {
    if (has(Body.Mars) && has(Body.Pluto)) {
      score = 5;
      basis = "Mars–Pluto hard aspects receive the highest traditional emphasis for compulsion, conflict, and impulse control.";
    } else if (has(Body.Mars) && has(Body.Saturn)) {
      score = 4;
      basis = "Mars–Saturn hard aspects are traditionally associated with frustration, inhibition, and pressured reactions.";
    } else if (has(Body.Neptune) || has(Body.Uranus)) {
      score = 4;
      basis = has(Body.Neptune)
        ? "Hard Neptune aspects are traditionally associated with uncertainty, projection, and blurred judgment."
        : "Hard Uranus aspects are traditionally associated with restlessness, surprise, and rapid changes of mind.";
    } else {
      score = 3;
      basis = "This hard aspect has moderate traditional psychological emphasis but no measured causal effect.";
    }
  } else if (event.category === "ingress") {
    score = has(Body.Uranus) || has(Body.Neptune) ? 3 : 2;
    basis = "An ingress is traditionally read as a background change in theme, not a short-lived mental event.";
  }

  return {
    score,
    label: MIND_INFLUENCE_LABELS[score - 1],
    basis,
  };
}

function escapeIcs(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function toIcsTime(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function downloadCalendar(events: TransitEvent[], leadDays: number) {
  const stamp = toIcsTime(new Date());
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Transit Lab//Ephemeris Reminders//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Transit Lab — attention windows",
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      `UID:${event.id}@transit-lab.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toIcsTime(event.windowStart)}`,
      `DTEND:${toIcsTime(event.windowEnd)}`,
      `SUMMARY:${escapeIcs(`${event.title} — attention window`)}`,
      `DESCRIPTION:${escapeIcs(`${event.astronomy}\n\nStart: ${formatUtc(event.windowStart)}\nExact: ${formatUtc(event.exact)}\nEnd: ${formatUtc(event.windowEnd)}\nSuggested peak awareness: ${peakAwareness(event)}/5 (${AWARENESS_LABELS[peakAwareness(event) - 1]}).\nTraditional claimed mind influence: ${traditionalMindInfluence(event).score}/5 (${traditionalMindInfluence(event).label}).\n\nPlanning note: ${event.reflection}\n\nThe awareness index is a planning heuristic. The mind-influence rating ranks traditional astrological emphasis; it is not a measured neurological effect, probability, diagnosis, or scientific risk score. Astrological labels are conventions, not evidence of causal effects.`)}`,
      "BEGIN:VALARM",
      `TRIGGER:-P${leadDays}D`,
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcs(`${event.title} window starts in ${leadDays} day${leadDays === 1 ? "" : "s"}`)}`,
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ].join("\r\n");
  const blob = new Blob([body], { type: "text/calendar;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = "transit-lab-reminders.ics";
  anchor.click();
  URL.revokeObjectURL(href);
}

function readTrackedEvents() {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem("transit-lab:tracked") ?? "[]") as string[];
  } catch {
    return [];
  }
}

function readLeadDays() {
  if (typeof window === "undefined") return 3;
  return Number(localStorage.getItem("transit-lab:lead-days")) || 3;
}

function readNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

const subscribeToClient = () => () => undefined;

function GeometryCanvas({
  date,
  mode,
  selected,
}: {
  date: Date;
  mode: ViewMode;
  selected: TransitEvent | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const draw = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(bounds.width * ratio);
      canvas.height = Math.round(bounds.height * ratio);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.scale(ratio, ratio);

      const width = bounds.width;
      const height = bounds.height;
      const centerX = width / 2;
      const centerY = height / 2 + 8;
      const maxRadius = Math.min(width, height) * 0.39;
      const positions = calculateBodyPositions(date, mode);
      const plotted = new Map<string, { x: number; y: number }>();

      context.clearRect(0, 0, width, height);
      context.lineCap = "round";
      context.textAlign = "center";
      context.textBaseline = "middle";

      if (mode === "geo") {
        context.strokeStyle = "rgba(31, 42, 39, .13)";
        context.lineWidth = 1;
        context.beginPath();
        context.arc(centerX, centerY, maxRadius * 0.82, 0, Math.PI * 2);
        context.stroke();

        for (let index = 0; index < 12; index += 1) {
          const angle = (index * 30 * Math.PI) / 180;
          const inner = maxRadius * 0.72;
          const outer = maxRadius * 0.94;
          const x1 = centerX + Math.cos(angle) * inner;
          const y1 = centerY - Math.sin(angle) * inner;
          const x2 = centerX + Math.cos(angle) * outer;
          const y2 = centerY - Math.sin(angle) * outer;
          context.beginPath();
          context.moveTo(x1, y1);
          context.lineTo(x2, y2);
          context.stroke();
          context.fillStyle = "rgba(31, 42, 39, .56)";
          context.font = "15px Georgia, serif";
          context.fillText(
            ZODIAC_SYMBOLS[index],
            centerX + Math.cos(angle + Math.PI / 12) * maxRadius,
            centerY - Math.sin(angle + Math.PI / 12) * maxRadius,
          );
        }
      } else {
        const guideDistances = [0.4, 1, 5, 10, 20, 40];
        context.strokeStyle = "rgba(31, 42, 39, .10)";
        context.fillStyle = "rgba(31, 42, 39, .46)";
        context.font = "10px ui-monospace, monospace";
        for (const distance of guideDistances) {
          const radius =
            14 +
            (Math.log1p(distance) / Math.log1p(40)) * (maxRadius - 14);
          context.beginPath();
          context.arc(centerX, centerY, radius, 0, Math.PI * 2);
          context.stroke();
          context.textAlign = "left";
          context.fillText(`${distance} AU`, centerX + radius + 3, centerY - 4);
        }
        context.textAlign = "center";
      }

      for (let index = 0; index < positions.length; index += 1) {
        const position = positions[index];
        const angle = (position.longitude * Math.PI) / 180;
        const radius =
          mode === "geo"
            ? maxRadius * (0.78 + ((index % 3) - 1) * 0.035)
            : 14 +
              (Math.log1p(position.distanceAu) / Math.log1p(40)) *
                (maxRadius - 14);
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY - Math.sin(angle) * radius;
        plotted.set(position.body, { x, y });

        context.beginPath();
        context.fillStyle = position.color;
        context.arc(x, y, position.body === "Moon" ? 5 : 7, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = "rgba(255, 253, 246, .92)";
        context.lineWidth = 2;
        context.stroke();

        const labelRadius = radius + (index % 2 === 0 ? 17 : -17);
        context.fillStyle = "#202b28";
        context.font = "600 15px Georgia, serif";
        context.fillText(
          position.symbol,
          centerX + Math.cos(angle) * labelRadius,
          centerY - Math.sin(angle) * labelRadius,
        );
      }

      if (selected && selected.bodies.length === 2) {
        const first = plotted.get(selected.bodies[0]);
        const second = plotted.get(selected.bodies[1]);
        if (first && second) {
          context.save();
          context.strokeStyle = selected.accent;
          context.lineWidth = 2;
          context.setLineDash([5, 7]);
          context.beginPath();
          context.moveTo(first.x, first.y);
          context.lineTo(centerX, centerY);
          context.lineTo(second.x, second.y);
          context.stroke();
          context.restore();
        }
      }

      context.fillStyle = mode === "geo" ? "#2979a7" : "#ef9d36";
      context.beginPath();
      context.arc(centerX, centerY, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#fffdf6";
      context.font = "600 17px Georgia, serif";
      context.fillText(mode === "geo" ? "⊕" : "☉", centerX, centerY + 1);
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [date, mode, selected]);

  return (
    <canvas
      ref={canvasRef}
      className="geometry-canvas"
      aria-label={`${mode === "geo" ? "Geocentric tropical zodiac" : "Heliocentric Solar System"} positions for ${formatDate(date)}`}
    />
  );
}

function SidePanel({
  title,
  eyebrow,
  onClose,
  children,
}: {
  title: string;
  eyebrow: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="panel-backdrop" onMouseDown={onClose}>
      <aside
        className="side-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{eyebrow}</p>
            <h2>{title}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close panel">
            <X size={19} />
          </button>
        </div>
        <div className="panel-content">{children}</div>
      </aside>
    </div>
  );
}

function EventCard({
  event,
  now,
  isTracked,
  onTrack,
  onInspect,
}: {
  event: TransitEvent;
  now: Date;
  isTracked: boolean;
  onTrack: () => void;
  onInspect: () => void;
}) {
  const awareness = awarenessAt(event, now);
  const mindInfluence = traditionalMindInfluence(event);

  return (
    <article className="event-card" style={{ "--event-accent": event.accent } as React.CSSProperties}>
      <div className="event-card-topline">
        <span className="category-label">
          <i /> {CATEGORY_META[event.category].label}
        </span>
        <span className={`attention attention-${event.attention}`}>
          {attentionLabel(event)}
        </span>
      </div>
      <div className="event-symbols" aria-hidden="true">
        {event.symbols.join(" ")}
      </div>
      <h3>{event.title}</h3>
      <p className="event-date">Exact · {formatDate(event.exact)}</p>
      <div className="awareness-meter" aria-label={`Current awareness ${awareness.score} out of 5, ${awareness.label}`}>
        <div className="awareness-meter-heading">
          <span>Current awareness</span>
          <strong>{awareness.score}/5 · {awareness.label}</strong>
        </div>
        <div className="meter-bars" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((level) => (
            <i key={level} className={level <= awareness.score ? "filled" : ""} />
          ))}
        </div>
        <p><b>{awareness.phase}</b> · {awareness.detail}</p>
      </div>
      <div className="mind-meter" aria-label={`Traditional claimed mind influence ${mindInfluence.score} out of 5, ${mindInfluence.label}`}>
        <div className="awareness-meter-heading">
          <span>Claimed mind influence</span>
          <strong>{mindInfluence.score}/5 · {mindInfluence.label}</strong>
        </div>
        <div className="meter-bars mind-meter-bars" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((level) => (
            <i key={level} className={level <= mindInfluence.score ? "filled" : ""} />
          ))}
        </div>
        <p>{mindInfluence.basis}</p>
        <small>Traditional weighting only · no established causal effect on the human mind.</small>
      </div>
      <div className="phase-dates">
        <div className={awareness.phase === "applying" ? "active" : ""}>
          <span>Start</span>
          <strong>{formatPhaseDate(event.windowStart)}</strong>
          <small>Applying · {Math.max(2, awareness.peak - 1)}/5</small>
        </div>
        <div className={awareness.phase === "exact" ? "active" : ""}>
          <span>Exact</span>
          <strong>{formatPhaseDate(event.exact)}</strong>
          <small>±12 hours · {awareness.peak}/5</small>
        </div>
        <div className={awareness.phase === "separating" ? "active" : ""}>
          <span>End</span>
          <strong>{formatPhaseDate(event.windowEnd)}</strong>
          <small>Separating · {Math.max(2, awareness.peak - 2)}/5</small>
        </div>
      </div>
      <p className="phase-timezone">Times shown in {localTimeZone()} · start/end follow the stated planning window.</p>
      <p className="event-copy">{event.astronomy}</p>
      <div className="geometry-note">
        <Orbit size={15} />
        <span>{event.geometry}</span>
      </div>
      <p className="window-rule"><b>Window rule</b>{event.convention}</p>
      <div className="event-actions">
        <button className="text-button" onClick={onInspect}>
          View geometry <ChevronRight size={15} />
        </button>
        <button
          className={`track-button ${isTracked ? "is-tracked" : ""}`}
          onClick={onTrack}
          aria-pressed={isTracked}
        >
          {isTracked ? <BellRing size={16} /> : <Bell size={16} />}
          {isTracked ? "Tracked" : "Track"}
        </button>
      </div>
    </article>
  );
}

function MethodContent() {
  return (
    <>
      <div className="method-callout">
        <FlaskConical size={20} />
        <div>
          <strong>Measured geometry, interpreted convention</strong>
          <p>
            Transit Lab calculates where bodies appear. It does not infer that
            those positions affect cognition, mood, luck, or personal events.
          </p>
        </div>
      </div>

      <div className="method-block">
        <span>01</span>
        <div>
          <h3>Position model</h3>
          <p>
            Apparent geocentric and heliocentric positions come from Astronomy
            Engine 2.1.19, which uses VSOP87/NOVAS-derived models and reports
            validation within one arcminute for supported calculations.
          </p>
        </div>
      </div>
      <div className="method-block">
        <span>02</span>
        <div>
          <h3>Transit definitions</h3>
          <p>
            Stations are zero-crossings of apparent longitude speed. Aspects are
            exact 0°, 90°, or 180° separations in geocentric ecliptic longitude.
            Tropical signs are twelve equal 30° sectors anchored at the March
            equinox.
          </p>
        </div>
      </div>
      <div className="method-block">
        <span>03</span>
        <div>
          <h3>What “attention” means</h3>
          <p>
            The index is a planning heuristic, not a risk probability. Context
            events peak at 3/5, notice events at 4/5, and pause cues at 5/5.
            Applying is one level below peak, the ±12-hour exact zone uses the
            peak, separating is two levels below peak, and outside a window is 1/5.
          </p>
        </div>
      </div>
      <div className="method-block">
        <span>04</span>
        <div>
          <h3>Claimed mind-influence rating</h3>
          <p>
            This fixed 1–5 score ranks emphasis within traditional psychological
            astrology: Mercury and Mars stations, lunar eclipses, and Mars–Pluto
            hard aspects receive the highest ratings; slower background changes
            receive lower ratings. It is not a neurological measurement, diagnosis,
            or claim of demonstrated causation.
          </p>
        </div>
      </div>
      <div className="method-block">
        <span>05</span>
        <div>
          <h3>Where a transit starts and ends</h3>
          <p>
            “Start” is entry into the stated orb or planning window. “Applying”
            runs toward the exact instant; “separating” runs away from it; “end”
            is exit from that window. For stations and eclipses, the surrounding
            window is explicitly a chosen planning convention.
          </p>
        </div>
      </div>

      <div className="source-list">
        <h3>Primary references</h3>
        <a href="https://ssd.jpl.nasa.gov/horizons/manual.html" target="_blank" rel="noreferrer">
          JPL Horizons ephemeris manual <ExternalLink size={14} />
        </a>
        <a href="https://github.com/cosinekitty/astronomy" target="_blank" rel="noreferrer">
          Astronomy Engine validation and source <ExternalLink size={14} />
        </a>
        <a href="https://spaceplace.nasa.gov/constellations/en/" target="_blank" rel="noreferrer">
          NASA: astronomy, astrology, and evidence <ExternalLink size={14} />
        </a>
        <a href="https://www.nature.com/articles/318419a0" target="_blank" rel="noreferrer">
          Nature: double-blind test of astrological claims <ExternalLink size={14} />
        </a>
      </div>
    </>
  );
}

export default function TransitApp() {
  const isClient = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const now = useMemo(() => (isClient ? new Date() : null), [isClient]);
  const [viewDay, setViewDay] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>("geo");
  const [isPlaying, setIsPlaying] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<TransitEvent | null>(null);
  const [tracked, setTracked] = useState<string[]>(readTrackedEvents);
  const [leadDays, setLeadDays] = useState(readLeadDays);
  const [methodOpen, setMethodOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<string>(
    readNotificationPermission,
  );

  const events = useMemo(() => {
    if (!now) return [];
    const horizon = offsetDate(now, 365);
    return calculateTransitEvents(offsetDate(now, -120), 485).filter(
      (event) => event.windowEnd >= now && event.exact <= horizon,
    );
  }, [now]);
  const nextEvent = events[0] ?? null;
  const viewDate = now ? offsetDate(now, viewDay) : new Date();
  const filteredEvents = events.filter(
    (event) => filter === "all" || event.category === filter,
  );
  const visibleEvents = showAll ? filteredEvents : filteredEvents.slice(0, 9);
  const trackedEvents = events.filter((event) => tracked.includes(event.id));
  const nextAwareness = nextEvent && now ? awarenessAt(nextEvent, now) : null;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setViewDay((day) => (day >= 365 ? 0 : day + 1));
    }, 450);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  useEffect(() => {
    if (!now || notificationPermission !== "granted" || trackedEvents.length === 0) return;
    const check = () => {
      const notified: string[] = JSON.parse(
        localStorage.getItem("transit-lab:notified") ?? "[]",
      );
      for (const event of trackedEvents) {
        const reminderTime = offsetDate(event.windowStart, -leadDays);
        if (
          new Date() >= reminderTime &&
          new Date() < event.windowEnd &&
          !notified.includes(event.id)
        ) {
          new Notification(event.title, {
            body: `${attentionLabel(event)} · window starts ${formatDate(event.windowStart)} · exact ${formatDate(event.exact)}`,
            tag: event.id,
          });
          notified.push(event.id);
        }
      }
      localStorage.setItem("transit-lab:notified", JSON.stringify(notified));
    };
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, [leadDays, notificationPermission, now, trackedEvents]);

  const toggleTrack = useCallback((eventId: string) => {
    setTracked((current) => {
      const next = current.includes(eventId)
        ? current.filter((id) => id !== eventId)
        : [...current, eventId];
      localStorage.setItem("transit-lab:tracked", JSON.stringify(next));
      return next;
    });
  }, []);

  const inspectEvent = useCallback(
    (event: TransitEvent) => {
      if (!now) return;
      setSelected(event);
      setViewDay(Math.max(0, Math.min(365, Math.round(daysBetween(now, event.exact)))));
      document.getElementById("geometry")?.scrollIntoView({ behavior: "smooth", block: "center" });
    },
    [now],
  );

  const requestNotifications = async () => {
    if (!("Notification" in window)) return;
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
  };

  const updateLeadDays = (value: number) => {
    setLeadDays(value);
    localStorage.setItem("transit-lab:lead-days", String(value));
  };

  const togglePlayback = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setIsPlaying((value) => !value);
  };

  if (!now) {
    return (
      <main className="app-loading">
        <div className="loading-orbit"><i /><span>☉</span></div>
        <p>Calculating the next 365 days of sky geometry…</p>
      </main>
    );
  }

  const months = Array.from({ length: 13 }, (_, index) => {
    const date = offsetDate(now, index * (365 / 12));
    return { label: date.toLocaleDateString(undefined, { month: "short" }), left: (index / 12) * 100 };
  });

  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Transit Lab home">
          <span className="brand-mark"><Orbit size={20} /></span>
          <span>TRANSIT <b>/</b> LAB</span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="#upcoming">Upcoming</a>
          <button onClick={() => setMethodOpen(true)}>Method</button>
        </nav>
        <button className="header-settings" onClick={() => setSettingsOpen(true)}>
          <Settings size={17} />
          <span>Settings</span>
          {tracked.length > 0 && <i>{tracked.length}</i>}
        </button>
      </header>

      <main id="top">
        <section className="hero-section">
          <div className="hero-copy">
            <p className="eyebrow"><span /> Measured sky · self-chosen pause</p>
            <h1>Celestial timing,<br />without the certainty.</h1>
            <p className="hero-intro">
              There are no objectively “bad” transits. This instrument maps the
              real geometry behind the dates astrologers often call difficult—then
              lets you use them as optional prompts to slow down.
            </p>

            {nextEvent && (
              <div className="next-event-summary">
                <div className="next-event-symbol" style={{ color: nextEvent.accent }}>
                  {nextEvent.symbols.join("")}
                </div>
                <div>
                  <p>
                    {nextAwareness?.phase === "upcoming"
                      ? `Next window · starts in ${formatDistance(now, nextEvent.windowStart)}`
                      : `Active now · ${nextAwareness?.phase} · ${nextAwareness?.score}/5`}
                  </p>
                  <h2>{nextEvent.title}</h2>
                  <span>
                    Start {formatPhaseDate(nextEvent.windowStart)} · Exact {formatPhaseDate(nextEvent.exact)} · End {formatPhaseDate(nextEvent.windowEnd)}
                  </span>
                </div>
                <button onClick={() => inspectEvent(nextEvent)} aria-label={`View ${nextEvent.title}`}>
                  <ChevronRight size={19} />
                </button>
              </div>
            )}

            <div className="hero-actions">
              <button className="primary-button" onClick={() => downloadCalendar(events, leadDays)}>
                <Download size={17} /> Export one-year calendar
              </button>
              <button className="secondary-button" onClick={() => setMethodOpen(true)}>
                <Info size={17} /> Read the method
              </button>
            </div>
            <p className="privacy-note"><ShieldCheck size={14} /> No account. Your tracked events stay on this device.</p>
          </div>

          <div className="geometry-panel" id="geometry">
            <div className="geometry-header">
              <div>
                <p className="eyebrow">Live ephemeris</p>
                <h2>{formatShortDate(viewDate)}</h2>
              </div>
              <div className="view-toggle" aria-label="Geometry reference frame">
                <button className={viewMode === "geo" ? "active" : ""} onClick={() => setViewMode("geo")}>
                  Earth view
                </button>
                <button className={viewMode === "helio" ? "active" : ""} onClick={() => setViewMode("helio")}>
                  Sun view
                </button>
              </div>
            </div>

            <GeometryCanvas date={viewDate} mode={viewMode} selected={selected} />

            <div className="time-controls">
              <button className="play-button" onClick={togglePlayback} aria-label={isPlaying ? "Pause animation" : "Play animation"}>
                {isPlaying ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <span>Today</span>
              <input
                type="range"
                min="0"
                max="365"
                value={viewDay}
                onChange={(event) => {
                  setIsPlaying(false);
                  setViewDay(Number(event.target.value));
                  setSelected(null);
                }}
                aria-label="Date in the next 365 days"
              />
              <span>+1 year</span>
            </div>

            <div className="model-note">
              <span><i className="exact-dot" /> Longitudes exact to the ephemeris model</span>
              <span><i className="scaled-dot" /> {viewMode === "geo" ? "Radial spacing is schematic" : "Distances use a logarithmic scale"}</span>
            </div>

            {selected && (
              <div className="selected-geometry">
                <span style={{ color: selected.accent }}>{selected.symbols.join(" ")}</span>
                <div>
                  <strong>{selected.title}</strong>
                  <p>{selected.geometry} · {formatUtc(selected.exact)}</p>
                </div>
                <button onClick={() => setSelected(null)} aria-label="Clear selected event"><X size={15} /></button>
              </div>
            )}
          </div>
        </section>

        <section className="timeline-section" id="upcoming">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Next 365 days</p>
              <h2>Your attention timeline</h2>
            </div>
            <div className="filter-row" aria-label="Filter events">
              {(["all", "station", "eclipse", "aspect", "ingress"] as Filter[]).map((item) => (
                <button key={item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>
                  {item === "all" ? "All" : CATEGORY_META[item].label}
                </button>
              ))}
            </div>
          </div>

          <div className="transit-primer">
            <div className="transit-definition">
              <p className="eyebrow">What a transit means here</p>
              <h3>A timed geometric relationship—not a forecast.</h3>
              <p>
                A transit window starts when a defined angle, orb, or planning
                threshold is entered; reaches an exact instant; then separates
                until that same window ends. The index tells you how strongly to
                apply your own pause-and-check routine, not how likely anything is
                to happen.
              </p>
              <div className="meter-distinction">
                <span><b>Awareness index</b> changes with the current phase.</span>
                <span><b>Claimed mind influence</b> is a fixed traditional ranking.</span>
              </div>
            </div>
            <div className="phase-flow" aria-label="Awareness index by transit phase">
              <div><span>Outside</span><strong>1/5</strong><small>Routine</small></div>
              <i>→</i>
              <div><span>Applying</span><strong>2–4/5</strong><small>Start → exact</small></div>
              <i>→</i>
              <div className="phase-flow-peak"><span>Exact zone</span><strong>3–5/5</strong><small>±12 hours</small></div>
              <i>→</i>
              <div><span>Separating</span><strong>2–3/5</strong><small>Exact → end</small></div>
              <i>→</i>
              <div><span>Complete</span><strong>1/5</strong><small>Routine</small></div>
            </div>
          </div>

          <div className="timeline-map" aria-label="One-year transit overview">
            <div className="month-row">
              {months.map((month, index) => (
                <span key={`${month.label}-${index}`} style={{ left: `${month.left}%` }}>{month.label}</span>
              ))}
            </div>
            <div className="timeline-axis" />
            {filteredEvents.map((event, index) => {
              const left = Math.max(0, Math.min(100, (daysBetween(now, event.exact) / 365) * 100));
              return (
                <button
                  key={event.id}
                  className="timeline-event"
                  style={{
                    left: `${left}%`,
                    top: `${43 + (index % 3) * 18}px`,
                    "--event-accent": event.accent,
                  } as React.CSSProperties}
                  title={`${event.title}: ${formatDate(event.exact)}`}
                  onClick={() => inspectEvent(event)}
                  aria-label={`${event.title}, ${formatDate(event.exact)}`}
                >
                  <i />
                </button>
              );
            })}
          </div>

          <div className="timeline-key">
            <span><i className="context-key" /> Context</span>
            <span><i className="notice-key" /> Notice</span>
            <span><i className="pause-key" /> Pause cue</span>
            <b>{filteredEvents.length} calculated events</b>
          </div>

          <div className="event-grid">
            {visibleEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                now={now}
                isTracked={tracked.includes(event.id)}
                onTrack={() => toggleTrack(event.id)}
                onInspect={() => inspectEvent(event)}
              />
            ))}
          </div>

          {filteredEvents.length > 9 && (
            <button className="show-more" onClick={() => setShowAll((value) => !value)}>
              {showAll ? "Show fewer events" : `Show all ${filteredEvents.length} events`}
              <ChevronRight size={16} className={showAll ? "rotated" : ""} />
            </button>
          )}
        </section>

        <section className="boundary-section">
          <div className="boundary-heading">
            <p className="eyebrow">The honest boundary</p>
            <h2>One sky. Three different kinds of claim.</h2>
            <p>Keeping them separate is the whole point of this instrument.</p>
          </div>
          <div className="boundary-grid">
            <article>
              <span className="boundary-number">01</span>
              <FlaskConical size={22} />
              <h3>Measurable</h3>
              <p>Position, apparent direction, angular separation, station time, and eclipse geometry.</p>
              <b>Computed</b>
            </article>
            <article>
              <span className="boundary-number">02</span>
              <Sparkles size={22} />
              <h3>Conventional</h3>
              <p>Signs, “hard” aspects, orbs, and labels such as favorable or difficult.</p>
              <b>Shown, not endorsed</b>
            </article>
            <article>
              <span className="boundary-number">03</span>
              <CircleAlert size={22} />
              <h3>Behavioral</h3>
              <p>Using a date as a prompt to check assumptions, reread, rest, or defer a choice.</p>
              <b>Your decision</b>
            </article>
          </div>
        </section>

        <section className="reminder-banner">
          <div className="banner-icon"><CalendarDays size={25} /></div>
          <div>
            <p className="eyebrow">Reliable reminders</p>
            <h2>Put the prompts where decisions happen.</h2>
            <p>
              Calendar alerts work even when this static site is closed. Browser alerts only work while the page is open.
            </p>
          </div>
          <button className="primary-button" onClick={() => downloadCalendar(trackedEvents.length ? trackedEvents : events, leadDays)}>
            <Download size={17} />
            {trackedEvents.length ? `Export ${trackedEvents.length} tracked` : "Export all"}
          </button>
        </section>
      </main>

      <footer>
        <div className="brand footer-brand">
          <span className="brand-mark"><Orbit size={18} /></span>
          <span>TRANSIT <b>/</b> LAB</span>
        </div>
        <p>Ephemeris instrument, not horoscope. Built for curiosity and deliberate pauses.</p>
        <button onClick={() => setMethodOpen(true)}>Calculation notes</button>
      </footer>

      {methodOpen && (
        <SidePanel title="How the instrument works" eyebrow="Method & evidence" onClose={() => setMethodOpen(false)}>
          <MethodContent />
        </SidePanel>
      )}

      {settingsOpen && (
        <SidePanel title="Reminder settings" eyebrow="Device-local" onClose={() => setSettingsOpen(false)}>
          <div className="settings-summary">
            <div><BellRing size={20} /><span><strong>{tracked.length}</strong> tracked events</span></div>
            <div><Clock3 size={20} /><span><strong>{leadDays} days</strong> notice</span></div>
          </div>

          <label className="field-label" htmlFor="lead-days">Calendar alert lead time</label>
          <select id="lead-days" value={leadDays} onChange={(event) => updateLeadDays(Number(event.target.value))}>
            <option value="1">1 day before</option>
            <option value="3">3 days before</option>
            <option value="7">7 days before</option>
            <option value="14">14 days before</option>
          </select>

          <div className="setting-card">
            <div>
              <h3>Browser alerts</h3>
              <p>Useful only while this page is open. Calendar export is the dependable option.</p>
            </div>
            <button
              onClick={requestNotifications}
              disabled={notificationPermission === "granted" || notificationPermission === "unsupported"}
            >
              {notificationPermission === "granted" ? "Enabled" : notificationPermission === "unsupported" ? "Unavailable" : "Enable"}
            </button>
          </div>

          <button className="panel-primary" onClick={() => downloadCalendar(trackedEvents.length ? trackedEvents : events, leadDays)}>
            <Download size={17} />
            {trackedEvents.length ? `Export ${trackedEvents.length} tracked events` : "Export all events"}
          </button>

          <div className="privacy-card">
            <ShieldCheck size={19} />
            <div>
              <h3>Private by construction</h3>
              <p>Selections are stored only in this browser. Nothing is uploaded and no birth data is collected.</p>
            </div>
          </div>
        </SidePanel>
      )}
    </div>
  );
}
