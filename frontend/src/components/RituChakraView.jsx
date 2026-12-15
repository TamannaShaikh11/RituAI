import { Component, lazy, Suspense, useEffect, useState } from "react";

const LazyRituChakra = lazy(() => import("./RituChakra.jsx"));
const TINTS = ["#9eb6bd", "#a7b992", "#c6a367", "#729c8f", "#c49a63", "#b77e6d"];

function detectWebGL() {
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!context) return false;
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

class SceneErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function StaticChakra({ activeIndex, activeTint }) {
  return (
    <div className="chakra-static" style={{ "--chakra-turn": `${-activeIndex * 60}deg`, "--chakra-active": activeTint }}>
      <i className="chakra-static-orbit chakra-static-orbit-a" />
      <i className="chakra-static-orbit chakra-static-orbit-b" />
      <i className="chakra-static-wheel" />
      <i className="chakra-static-hub" />
    </div>
  );
}

function gaugeFill(value, key) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  const ranges = { temperature_c: [-10, 50], humidity_percent: [0, 100], precipitation_mm: [0, 30], wind_speed_kmh: [0, 80] };
  const [min, max] = ranges[key] || [0, 100];
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

function WeatherInstrument({ environmentData, metrics, dateLocale, t }) {
  if (!environmentData?.environment) return null;
  const formatTime = (value) => value ? new Date(value).toLocaleString(dateLocale) : t("unavailable");

  return (
    <section className="weather-instrument" aria-label={t("observedFacts")}>
      <div className="weather-instrument-heading">
        <span>{t("observedFacts")}</span>
        <span className="instrument-live"><i />{t("provider")} · {environmentData.provider || t("unavailable")}</span>
      </div>
      <div className="weather-instrument-values">
        {metrics.map((metric) => (
          <div className="weather-instrument-value" key={metric.key}>
            <svg className="instrument-gauge" viewBox="0 0 40 40" aria-hidden="true">
              <circle className="instrument-track" cx="20" cy="20" r="15" />
              <circle className="instrument-progress" cx="20" cy="20" r="15" strokeDasharray={`${gaugeFill(environmentData.environment[metric.key], metric.key) * 94.25} 94.25`} />
              <path className="instrument-ticks" d="M20 1.5v4 M38.5 20h-4 M20 38.5v-4 M1.5 20h4" />
              <circle className="instrument-pivot" cx="20" cy="20" r="1.6" />
            </svg>
            <span className="instrument-reading"><span className="instrument-label">{metric.title}</span><strong>{metric.amount}</strong></span>
          </div>
        ))}
      </div>
      <div className="weather-instrument-meta">
        <span>{t("observedAt")} · {formatTime(environmentData.observed_at)}</span>
        <span>Retrieved · {formatTime(environmentData.retrieved_at)}</span>
      </div>
    </section>
  );
}

export default function RituChakraView({ ritus, activeRitu, pointerRef, weather, environmentData, metrics, dateLocale, t }) {
  const activeIndex = Math.max(0, ritus.findIndex((ritu) => ritu.name === activeRitu));
  const activeTint = TINTS[activeIndex] || TINTS[0];
  const [device, setDevice] = useState(null);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mobileQuery = window.matchMedia("(max-width: 760px), (pointer: coarse)");
    const update = () => {
      const cores = navigator.hardwareConcurrency || 0;
      const memory = navigator.deviceMemory || 0;
      setDevice({
        webgl: detectWebGL(),
        reducedMotion: motionQuery.matches,
        mobile: mobileQuery.matches,
        lowPower: (cores > 0 && cores <= 4) || (memory > 0 && memory <= 4),
      });
    };
    const listen = (query) => query.addEventListener?.("change", update);
    const unlisten = (query) => query.removeEventListener?.("change", update);
    listen(motionQuery);
    listen(mobileQuery);
    update();
    return () => {
      unlisten(motionQuery);
      unlisten(mobileQuery);
    };
  }, []);

  const useStatic = !device || !device.webgl || device.reducedMotion || device.lowPower;
  const particleCount = device?.mobile ? 12 : 40;
  const fallback = <StaticChakra activeIndex={activeIndex} activeTint={activeTint} />;

  return (
    <div className="chakra-shell">
      <div className="chakra-stage" aria-hidden="true">
        {useStatic ? fallback : (
          <SceneErrorBoundary fallback={fallback}>
            <Suspense fallback={fallback}>
              <LazyRituChakra activeIndex={activeIndex} pointerRef={pointerRef} particleCount={particleCount} weather={weather} />
            </Suspense>
          </SceneErrorBoundary>
        )}
        <div className="chakra-labels">
          {ritus.map((ritu, index) => {
            const angle = -Math.PI / 2 + (index - activeIndex) * (Math.PI / 3);
            return (
              <span
                className={`chakra-label ${index === activeIndex ? "is-current" : ""}`}
                key={ritu.name}
                style={{
                  "--label-x": `${Math.cos(angle) * 37}%`,
                  "--label-y": `${Math.sin(angle) * 37}%`,
                  "--season-tint": TINTS[index],
                }}
              >
                {ritu.name}
              </span>
            );
          })}
        </div>
        <span className="chakra-center-mark">ऋ</span>
      </div>
      <WeatherInstrument environmentData={environmentData} metrics={metrics} dateLocale={dateLocale} t={t} />
    </div>
  );
}
