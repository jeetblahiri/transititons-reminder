import {
  Body,
  Ecliptic,
  GeoVector,
  HelioVector,
  PairLongitude,
  SearchGlobalSolarEclipse,
  SearchLunarEclipse,
  type AstroTime,
} from "astronomy-engine";

export type TransitCategory = "station" | "eclipse" | "aspect" | "ingress";
export type AttentionLevel = "context" | "notice" | "pause";

export interface TransitEvent {
  id: string;
  category: TransitCategory;
  attention: AttentionLevel;
  title: string;
  shortTitle: string;
  exact: Date;
  windowStart: Date;
  windowEnd: Date;
  bodies: Body[];
  symbols: string[];
  geometry: string;
  astronomy: string;
  convention: string;
  reflection: string;
  accent: string;
}

export interface BodyPosition {
  body: Body;
  symbol: string;
  color: string;
  longitude: number;
  distanceAu: number;
  x: number;
  y: number;
}

export const CATEGORY_META: Record<
  TransitCategory,
  { label: string; color: string }
> = {
  station: { label: "Stations", color: "#e6613e" },
  eclipse: { label: "Eclipses", color: "#7857d6" },
  aspect: { label: "Hard aspects", color: "#176b66" },
  ingress: { label: "Sign changes", color: "#b07a21" },
};

export const PLANET_META: Partial<
  Record<Body, { symbol: string; color: string }>
> = {
  [Body.Sun]: { symbol: "☉", color: "#ef9d36" },
  [Body.Moon]: { symbol: "☾", color: "#8e91a1" },
  [Body.Mercury]: { symbol: "☿", color: "#e6613e" },
  [Body.Venus]: { symbol: "♀", color: "#c57b9e" },
  [Body.Earth]: { symbol: "⊕", color: "#2979a7" },
  [Body.Mars]: { symbol: "♂", color: "#d74b34" },
  [Body.Jupiter]: { symbol: "♃", color: "#b47b3a" },
  [Body.Saturn]: { symbol: "♄", color: "#8b713e" },
  [Body.Uranus]: { symbol: "♅", color: "#4199a7" },
  [Body.Neptune]: { symbol: "♆", color: "#496ec1" },
  [Body.Pluto]: { symbol: "♇", color: "#6d5969" },
};

export const ZODIAC = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
] as const;

export const ZODIAC_SYMBOLS = [
  "♈",
  "♉",
  "♊",
  "♋",
  "♌",
  "♍",
  "♎",
  "♏",
  "♐",
  "♑",
  "♒",
  "♓",
] as const;

const DAY_MS = 86_400_000;

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY_MS);
}

function normalize180(angle: number) {
  let value = ((angle + 180) % 360 + 360) % 360 - 180;
  if (value === -180) value = 180;
  return value;
}

function geocentricLongitude(body: Body, date: Date) {
  if (body === Body.Sun) {
    return Ecliptic(GeoVector(Body.Sun, date, true)).elon;
  }
  return Ecliptic(GeoVector(body, date, true)).elon;
}

function longitudeSpeed(body: Body, date: Date) {
  const halfWindow = 1 / 24;
  const before = geocentricLongitude(body, addDays(date, -halfWindow));
  const after = geocentricLongitude(body, addDays(date, halfWindow));
  return normalize180(after - before) / (halfWindow * 2);
}

function refineRoot(
  fn: (date: Date) => number,
  leftDate: Date,
  rightDate: Date,
) {
  let left = leftDate.getTime();
  let right = rightDate.getTime();
  let fLeft = fn(new Date(left));

  for (let index = 0; index < 42; index += 1) {
    const middle = (left + right) / 2;
    const fMiddle = fn(new Date(middle));
    if (Math.sign(fMiddle) === Math.sign(fLeft)) {
      left = middle;
      fLeft = fMiddle;
    } else {
      right = middle;
    }
  }

  return new Date((left + right) / 2);
}

function eventId(parts: string[], date: Date) {
  return `${parts.join("-").toLowerCase()}-${date.toISOString().slice(0, 10)}`;
}

function symbolFor(body: Body) {
  return PLANET_META[body]?.symbol ?? "•";
}

function generateStations(start: Date, end: Date): TransitEvent[] {
  const events: TransitEvent[] = [];
  const bodies = [
    Body.Mercury,
    Body.Venus,
    Body.Mars,
    Body.Jupiter,
    Body.Saturn,
    Body.Uranus,
    Body.Neptune,
    Body.Pluto,
  ];

  for (const body of bodies) {
    let previousDate = addDays(start, -1);
    let previousSpeed = longitudeSpeed(body, previousDate);

    for (
      let cursor = addDays(previousDate, 0.5);
      cursor <= end;
      cursor = addDays(cursor, 0.5)
    ) {
      const speed = longitudeSpeed(body, cursor);
      if (Math.sign(previousSpeed) !== Math.sign(speed)) {
        const exact = refineRoot(
          (date) => longitudeSpeed(body, date),
          previousDate,
          cursor,
        );
        if (exact >= start && exact <= end) {
          const isRetrograde = previousSpeed > 0 && speed < 0;
          const isInnerPlanet = [Body.Mercury, Body.Venus, Body.Mars].includes(body);
          const padding = body === Body.Mercury ? 2 : isInnerPlanet ? 3 : 4;
          const direction = isRetrograde ? "retrograde" : "direct";
          events.push({
            id: eventId([body, direction], exact),
            category: "station",
            attention: body === Body.Mercury ? "notice" : isInnerPlanet ? "pause" : "context",
            title: `${body} stations ${direction}`,
            shortTitle: `${body} ${isRetrograde ? "Rx" : "direct"}`,
            exact,
            windowStart: addDays(exact, -padding),
            windowEnd: addDays(exact, padding),
            bodies: [body],
            symbols: [symbolFor(body)],
            geometry: `Apparent geocentric longitude speed = 0°/day`,
            astronomy: `${body}'s apparent motion against the ecliptic changes from ${isRetrograde ? "prograde to retrograde" : "retrograde to prograde"}.`,
            convention:
              "The surrounding planning window is a user cue, not a distinct astronomical event.",
            reflection: isRetrograde
              ? "Use the pause as a neutral prompt to reread consequential messages and delay avoidable snap decisions."
              : "Use the change of direction as a prompt to review what became clearer during the retrograde interval.",
            accent: CATEGORY_META.station.color,
          });
        }
      }
      previousDate = cursor;
      previousSpeed = speed;
    }
  }

  return events;
}

type AspectDefinition = {
  first: Body;
  second: Body;
  targets: number[];
  orb: number;
};

const ASPECTS: AspectDefinition[] = [
  { first: Body.Mars, second: Body.Saturn, targets: [0, 90, 180, 270], orb: 1.5 },
  { first: Body.Mars, second: Body.Pluto, targets: [0, 90, 180, 270], orb: 1.5 },
  { first: Body.Jupiter, second: Body.Saturn, targets: [0, 90, 180, 270], orb: 1 },
  { first: Body.Jupiter, second: Body.Neptune, targets: [0, 90, 180, 270], orb: 1 },
  { first: Body.Saturn, second: Body.Uranus, targets: [0, 90, 180, 270], orb: 1 },
  { first: Body.Saturn, second: Body.Neptune, targets: [0, 90, 180, 270], orb: 1 },
  { first: Body.Uranus, second: Body.Pluto, targets: [0, 90, 180, 270], orb: 1 },
];

function aspectName(target: number) {
  if (target === 0) return "conjunction";
  if (target === 180) return "opposition";
  return "square";
}

function aspectError(
  first: Body,
  second: Body,
  target: number,
  date: Date,
) {
  return normalize180(PairLongitude(first, second, date) - target);
}

function findOrbBoundary(
  definition: AspectDefinition,
  target: number,
  exact: Date,
  direction: -1 | 1,
) {
  const within = (date: Date) =>
    Math.abs(
      aspectError(definition.first, definition.second, target, date),
    ) - definition.orb;
  let near = exact;

  for (let days = 0.25; days <= 120; days += 0.25) {
    const far = addDays(exact, days * direction);
    if (within(far) >= 0) {
      const left = direction === -1 ? far : near;
      const right = direction === -1 ? near : far;
      return refineRoot(within, left, right);
    }
    near = far;
  }

  return addDays(exact, 120 * direction);
}

function generateAspects(start: Date, end: Date): TransitEvent[] {
  const events: TransitEvent[] = [];

  for (const definition of ASPECTS) {
    for (const target of definition.targets) {
      let previousDate = addDays(start, -1);
      let previousError = aspectError(
        definition.first,
        definition.second,
        target,
        previousDate,
      );

      for (
        let cursor = addDays(previousDate, 1);
        cursor <= end;
        cursor = addDays(cursor, 1)
      ) {
        const error = aspectError(
          definition.first,
          definition.second,
          target,
          cursor,
        );
        const isCrossing =
          Math.sign(previousError) !== Math.sign(error) &&
          Math.abs(previousError - error) < 45;

        if (isCrossing) {
          const exact = refineRoot(
            (date) =>
              aspectError(
                definition.first,
                definition.second,
                target,
                date,
              ),
            previousDate,
            cursor,
          );
          if (exact >= start && exact <= end) {
            const name = aspectName(target);
            const isMars = definition.first === Body.Mars;
            events.push({
              id: eventId(
                [definition.first, definition.second, name, String(target)],
                exact,
              ),
              category: "aspect",
              attention: isMars ? "notice" : "pause",
              title: `${definition.first} ${name} ${definition.second}`,
              shortTitle: `${definition.first}–${definition.second}`,
              exact,
              windowStart: findOrbBoundary(definition, target, exact, -1),
              windowEnd: findOrbBoundary(definition, target, exact, 1),
              bodies: [definition.first, definition.second],
              symbols: [
                symbolFor(definition.first),
                symbolFor(definition.second),
              ],
              geometry: `${name === "square" ? "90" : target}° geocentric ecliptic separation; planning window ±${definition.orb}°`,
              astronomy: `From Earth, the projected ecliptic longitudes of ${definition.first} and ${definition.second} reach an exact ${name}.`,
              convention:
                "Calling this a “hard” aspect and assigning an orb are astrological conventions; the angle itself is measurable.",
              reflection:
                "Treat this as a pre-committed check-in: slow down, look for competing constraints, and separate urgency from importance.",
              accent: CATEGORY_META.aspect.color,
            });
          }
        }

        previousDate = cursor;
        previousError = error;
      }
    }
  }

  return events;
}

function eclipseLabel(kind: string) {
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

function generateEclipses(start: Date, end: Date): TransitEvent[] {
  const events: TransitEvent[] = [];

  let solar = SearchGlobalSolarEclipse(start);
  while (solar.peak.date <= end) {
    const exact = solar.peak.date;
    events.push({
      id: eventId(["solar", solar.kind, "eclipse"], exact),
      category: "eclipse",
      attention: "pause",
      title: `${eclipseLabel(solar.kind)} solar eclipse`,
      shortTitle: "Solar eclipse",
      exact,
      windowStart: addDays(exact, -1),
      windowEnd: addDays(exact, 1),
      bodies: [Body.Sun, Body.Moon],
      symbols: [symbolFor(Body.Sun), symbolFor(Body.Moon)],
      geometry: `Sun–Moon alignment at ${exact.toISOString().slice(11, 16)} UTC`,
      astronomy:
        "The Moon's shadow intersects Earth. Visibility and eclipse magnitude depend on geographic location.",
      convention:
        "The ±1 day planning window is a reflection convention; the eclipse peak is the exact astronomical event.",
      reflection:
        "Use the calendar marker for observation or a low-stakes review. It is not a forecast of personal outcomes.",
      accent: CATEGORY_META.eclipse.color,
    });
    solar = SearchGlobalSolarEclipse(addDays(exact, 10));
  }

  let lunar = SearchLunarEclipse(start);
  while (lunar.peak.date <= end) {
    const exact = lunar.peak.date;
    const halfDurationDays = lunar.sd_penum / (24 * 60);
    events.push({
      id: eventId(["lunar", lunar.kind, "eclipse"], exact),
      category: "eclipse",
      attention: lunar.kind === "penumbral" ? "notice" : "pause",
      title: `${eclipseLabel(lunar.kind)} lunar eclipse`,
      shortTitle: "Lunar eclipse",
      exact,
      windowStart: addDays(exact, -Math.max(1, halfDurationDays)),
      windowEnd: addDays(exact, Math.max(1, halfDurationDays)),
      bodies: [Body.Moon, Body.Sun],
      symbols: [symbolFor(Body.Moon), symbolFor(Body.Sun)],
      geometry: `Earth–Moon–Sun alignment; ${Math.round(lunar.sd_penum * 2)} min penumbral duration`,
      astronomy: `The Moon passes through Earth's ${lunar.kind === "penumbral" ? "penumbra" : "shadow"}; peak obscuration ${Math.round(lunar.obscuration * 100)}%.`,
      convention:
        "The extended planning window is a reflection convention; the physical eclipse duration is given separately.",
      reflection:
        "A useful prompt for journaling or observation, without treating the event as a cause of mood or behavior.",
      accent: CATEGORY_META.eclipse.color,
    });
    lunar = SearchLunarEclipse(addDays(exact, 10));
  }

  return events;
}

function generateIngresses(start: Date, end: Date): TransitEvent[] {
  const events: TransitEvent[] = [];
  const bodies = [
    Body.Jupiter,
    Body.Saturn,
    Body.Uranus,
    Body.Neptune,
    Body.Pluto,
  ];

  for (const body of bodies) {
    for (let signIndex = 0; signIndex < 12; signIndex += 1) {
      const target = signIndex * 30;
      let previousDate = addDays(start, -1);
      let previousError = normalize180(
        geocentricLongitude(body, previousDate) - target,
      );

      for (
        let cursor = addDays(previousDate, 1);
        cursor <= end;
        cursor = addDays(cursor, 1)
      ) {
        const error = normalize180(geocentricLongitude(body, cursor) - target);
        const crossing =
          Math.sign(previousError) !== Math.sign(error) &&
          Math.abs(previousError - error) < 20;
        if (crossing) {
          const exact = refineRoot(
            (date) => normalize180(geocentricLongitude(body, date) - target),
            previousDate,
            cursor,
          );
          if (exact >= start && exact <= end) {
            const retrograde = longitudeSpeed(body, exact) < 0;
            const signName = ZODIAC[signIndex];
            events.push({
              id: eventId([body, "ingress", signName, retrograde ? "return" : "enter"], exact),
              category: "ingress",
              attention: "context",
              title: `${body} ${retrograde ? "returns to" : "enters"} ${signName}`,
              shortTitle: `${body} → ${signName}`,
              exact,
              windowStart: addDays(exact, -1),
              windowEnd: addDays(exact, 1),
              bodies: [body],
              symbols: [symbolFor(body), ZODIAC_SYMBOLS[signIndex]],
              geometry: `Apparent tropical longitude crosses ${target}°`,
              astronomy: `${body}'s geocentric ecliptic longitude crosses the equal 30° tropical-zodiac boundary for ${signName}.`,
              convention:
                "Tropical signs are equal coordinate sectors anchored to the March equinox, not the unequal astronomical constellations.",
              reflection:
                "Use sign changes as context markers only; no causal effect on personal events is implied.",
              accent: CATEGORY_META.ingress.color,
            });
          }
        }
        previousDate = cursor;
        previousError = error;
      }
    }
  }

  return events;
}

export function calculateTransitEvents(startInput: Date, days = 365) {
  const start = new Date(startInput);
  const end = addDays(start, days);
  return [
    ...generateStations(start, end),
    ...generateAspects(start, end),
    ...generateEclipses(start, end),
    ...generateIngresses(start, end),
  ]
    .filter((event) => event.exact >= start && event.exact <= end)
    .sort((a, b) => a.exact.getTime() - b.exact.getTime());
}

const HELIO_BODIES = [
  Body.Mercury,
  Body.Venus,
  Body.Earth,
  Body.Mars,
  Body.Jupiter,
  Body.Saturn,
  Body.Uranus,
  Body.Neptune,
  Body.Pluto,
];

const GEO_BODIES = [
  Body.Sun,
  Body.Moon,
  Body.Mercury,
  Body.Venus,
  Body.Mars,
  Body.Jupiter,
  Body.Saturn,
  Body.Uranus,
  Body.Neptune,
  Body.Pluto,
];

export function calculateBodyPositions(date: Date, mode: "geo" | "helio") {
  const bodies = mode === "helio" ? HELIO_BODIES : GEO_BODIES;
  return bodies.map((body) => {
    const vector =
      mode === "helio"
        ? HelioVector(body, date)
        : GeoVector(body, date, true);
    const ecliptic = Ecliptic(vector);
    const distanceAu = Math.hypot(vector.x, vector.y, vector.z);
    return {
      body,
      symbol: symbolFor(body),
      color: PLANET_META[body]?.color ?? "#666",
      longitude: ecliptic.elon,
      distanceAu,
      x: ecliptic.vec.x,
      y: ecliptic.vec.y,
    } satisfies BodyPosition;
  });
}

export function astroTimeToDate(time: AstroTime) {
  return time.date;
}

export function daysBetween(first: Date, second: Date) {
  return (second.getTime() - first.getTime()) / DAY_MS;
}

export function offsetDate(date: Date, days: number) {
  return addDays(date, days);
}
