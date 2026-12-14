import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "./services/api.js";
import { formatCalendarDate, getRituContext, RITUS } from "./data/rituCalendar.js";
import { languages, messages } from "./i18n.js";
import "./App.css";

const STAGE_CONCEPTS = [[], ["Guna"], [], ["Dosha"], ["Agni", "Bala"], ["Ritucharya"], ["Ahara", "Vihara"], []];
const CHAT_STARTERS = {
  English: ["What is Ritucharya?", "What does Ritu Sandhi mean?", "How does RITU-AI use local weather?"],
  हिंदी: ["ऋतुचर्या क्या है?", "ऋतु संधि का क्या अर्थ है?", "RITU-AI स्थानीय मौसम का उपयोग कैसे करता है?"],
  Hinglish: ["Ritucharya kya hai?", "Ritu Sandhi ka kya matlab hai?", "RITU-AI local weather kaise use karta hai?"],
};
const STAGE_INDEX = ["Environmental context", "Guna interpretation", "Ritu context", "Classical Dosha dynamics", "Agni & Bala", "Ritucharya", "Ahara & Vihara", "Ritu Sandhi"];
const numericValue = (value, suffix = "") => typeof value === "number" && Number.isFinite(value) ? `${value}${suffix}` : "Unavailable";
const localDateLocale = { English: "en-IN", हिंदी: "hi-IN", Hinglish: "en-IN" };
const safeLanguage = (value) => languages.includes(value) ? value : "English";

function approvedRecordsForStage(records, stage) {
  const wanted = STAGE_CONCEPTS[stage];
  if (!wanted.length) return [];
  return records.filter((record) => record.validation_status === "reviewed" && wanted.includes(record.concept));
}

function EvidenceRecords({ records, loading, error, t }) {
  const reviewed = records.filter((record) => record.validation_status === "reviewed");
  const excluded = records.length - reviewed.length;
  return <div className="records">
    <div className="records-head"><span className="section-kicker">{t("sourceStatus")}</span><span className="evidence-tag">{reviewed.length ? t("backendReviewed") : t("unavailable")}</span></div>
    {loading ? <p className="record-empty" role="status">{t("checkingEvidence")}</p>
      : error ? <p className="record-empty" role="alert">{error}</p>
        : reviewed.length ? reviewed.map((record) => <article className="record" key={record.id}>
          <div><span className="record-label">{t("backendReviewed")} · {record.concept || t("unavailable")}</span><h4>{record.concept || t("seasonalContext")}</h4><p>{record.content}</p>
            {record.interpretation_notes && <small className="record-note">{record.interpretation_notes}</small>}
          </div>
          {record.source && <details><summary>{t("recordSource")}</summary><div className="source-details">
            {record.source.text && <p><b>Source</b> · {record.source.text}</p>}
            {record.source.section && <p><b>Section</b> · {record.source.section}</p>}
            {record.source.verse && <p><b>Verse</b> · {record.source.verse}</p>}
            {record.source.edition_or_translation && <p><b>Edition / translation</b> · {record.source.edition_or_translation}</p>}
            {record.source.translator && <p><b>Translator</b> · {record.source.translator}</p>}
            {record.source.publisher && <p><b>Publisher</b> · {record.source.publisher}</p>}
            {record.source.source_url && /^https?:\/\//i.test(record.source.source_url) && <p><a href={record.source.source_url} target="_blank" rel="noreferrer">{record.source.source_url}</a></p>}
          </div></details>}
        </article>)
          : <p className="record-empty">{t("noEvidence")}{excluded > 0 ? ` ${excluded} unreviewed record(s) hidden.` : ""}</p>}
  </div>;
}

function ChatEvidence({ evidence, t }) {
  if (!Array.isArray(evidence) || evidence.length === 0) return <small className="chat-evidence-empty">{t("noEvidence")}</small>;
  const safe = evidence.filter((item) => item && item.evidence_status === "approved" && item.expert_approval === true);
  if (!safe.length) return <small className="chat-evidence-empty">{t("noEvidence")}</small>;
  return <div className="chat-evidence">{safe.map((item, index) => <details key={item.evidence_id || index}><summary>{item.source_name || item.evidence_id || t("recordSource")}</summary><p>{[item.section, item.chapter, item.verse, item.edition, item.translator].filter(Boolean).join(" · ")}</p>{item.source_url && /^https?:\/\//i.test(item.source_url) && <a href={item.source_url} target="_blank" rel="noreferrer">{item.source_url}</a>}</details>)}</div>;
}

export default function App() {
  const [language, setLanguage] = useState(() => {
    try { return safeLanguage(localStorage.getItem("ritu-language") || "English"); } catch { return "English"; }
  });
  const [selectedRitu, setSelectedRitu] = useState("");
  const [environmentData, setEnvironmentData] = useState(null);
  const [environmentError, setEnvironmentError] = useState("");
  const [environmentLoading, setEnvironmentLoading] = useState(false);
  const [locationStatus, setLocationStatus] = useState("locationNotDetected");
  const [coordinates, setCoordinates] = useState(null);
  const [seasonalData, setSeasonalData] = useState(null);
  const [seasonalError, setSeasonalError] = useState("");
  const [knowledgeData, setKnowledgeData] = useState([]);
  const [knowledgeError, setKnowledgeError] = useState("");
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);
  const [healthStatus, setHealthStatus] = useState("checking");
  const [healthError, setHealthError] = useState("");
  const [stage, setStage] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [lastChatQuestion, setLastChatQuestion] = useState("");
  const knowledgeRequest = useRef(0);
  const chatLock = useRef(false);
  const chatEndRef = useRef(null);
  const heroRef = useRef(null);

  const t = (key) => messages[language][key] ?? messages.English[key] ?? key;
  const dateLocale = localDateLocale[language] || "en-IN";
  const calendar = useMemo(() => getRituContext(), []);
  const currentRitu = calendar.current;
  const activeRitu = RITUS.find((item) => item.name === selectedRitu) || currentRitu;
  const activeName = activeRitu.name;
  const weather = environmentData?.environment || {};
  const weatherMood = typeof weather.precipitation_mm === "number" ? (weather.precipitation_mm > 0 ? "rainy" : "clear") : "unknown";
  const metrics = [
    { icon: "◉", title: language === "हिंदी" ? "तापमान" : language === "Hinglish" ? "Temperature" : "Temperature", amount: numericValue(weather.temperature_c, "°C"), key: "temperature_c" },
    { icon: "⌁", title: language === "हिंदी" ? "सापेक्ष आर्द्रता" : "Relative humidity", amount: numericValue(weather.humidity_percent, "%"), key: "humidity_percent" },
    { icon: "⌖", title: language === "हिंदी" ? "वर्षा" : language === "Hinglish" ? "Rainfall" : "Precipitation", amount: numericValue(weather.precipitation_mm, " mm"), key: "precipitation_mm" },
    { icon: "↗", title: language === "हिंदी" ? "हवा की गति" : "Wind speed", amount: numericValue(weather.wind_speed_kmh, " km/h"), key: "wind_speed_kmh" },
  ];
  const stageRecords = approvedRecordsForStage(knowledgeData, stage);

  useEffect(() => {
    try { localStorage.setItem("ritu-language", language); } catch { /* Language still works for this session. */ }
  }, [language]);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return undefined;
    document.body.classList.add("has-reveal");
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); }
    }), { threshold: 0.12, rootMargin: "0px 0px -35px 0px" });
    document.querySelectorAll(".reveal").forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let frame = 0;
    const updateParallax = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (heroRef.current) heroRef.current.style.setProperty("--hero-shift", `${Math.min(window.scrollY * 0.12, 76)}px`);
      });
    };
    window.addEventListener("scroll", updateParallax, { passive: true });
    return () => { window.removeEventListener("scroll", updateParallax); cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [chatMessages, chatLoading]);

  async function checkHealth() {
    setHealthStatus("checking"); setHealthError("");
    try { const result = await api.health(); setHealthStatus(result.status === "ok" ? "connected" : "unavailable"); }
    catch (error) { setHealthStatus("unavailable"); setHealthError(error.message); }
  }

  async function fetchSeasonalData() {
    try {
      const result = await api.seasonal(new Date().getMonth() + 1);
      setSeasonalData(result); setSeasonalError("");
    } catch (error) { setSeasonalError(error.message); }
  }

  async function fetchKnowledge(ritu) {
    const requestId = ++knowledgeRequest.current;
    setKnowledgeLoading(true); setKnowledgeError("");
    try {
      const result = await api.seasonalKnowledge(ritu);
      if (requestId === knowledgeRequest.current) setKnowledgeData(Array.isArray(result.results) ? result.results : []);
    } catch (error) {
      if (requestId === knowledgeRequest.current) { setKnowledgeData([]); setKnowledgeError(error.message); }
    } finally { if (requestId === knowledgeRequest.current) setKnowledgeLoading(false); }
  }

  useEffect(() => {
    queueMicrotask(() => { checkHealth(); fetchSeasonalData(); });
  }, []);
  useEffect(() => { queueMicrotask(() => fetchKnowledge(activeName)); }, [activeName]);

  async function fetchEnvironment(latitude, longitude) {
    setEnvironmentLoading(true); setEnvironmentError("");
    try {
      const result = await api.environment(latitude, longitude);
      setEnvironmentData(result); setLocationStatus("locationDetected");
    } catch (error) { setEnvironmentError(error.message); }
    finally { setEnvironmentLoading(false); }
  }

  function detectLocation() {
    if (!navigator.geolocation) { setLocationStatus("geolocationUnsupported"); return; }
    setLocationStatus("requestingLocation"); setEnvironmentError("");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const point = { latitude: coords.latitude, longitude: coords.longitude };
      setCoordinates(point); void fetchEnvironment(point.latitude, point.longitude);
    }, (error) => {
      const key = error.code === error.PERMISSION_DENIED ? "permissionDenied" : error.code === error.TIMEOUT ? "locationTimeout" : "locationUnavailable";
      setLocationStatus(key);
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }

  async function refreshWeather() {
    if (coordinates) await fetchEnvironment(coordinates.latitude, coordinates.longitude);
    else detectLocation();
  }

  async function sendChat(rawQuestion, { retry = false } = {}) {
    const question = rawQuestion.trim();
    if (!question) { setChatError(t("chatEmpty")); return; }
    if (chatLock.current) return;
    chatLock.current = true; setChatLoading(true); setChatError(""); setLastChatQuestion(question);
    if (!retry) setChatMessages((items) => [...items, { id: crypto.randomUUID(), role: "user", text: question }]);
    const languageInstruction = language === "हिंदी" ? `कृपया हिंदी में उत्तर दें। प्रश्न: ${question}` : language === "Hinglish" ? `Please answer in Hinglish (Hindi written in Latin script). Question: ${question}` : question;
    try {
      const result = await api.chat({ question: languageInstruction, ritu: activeName, environment: environmentData?.environment || null });
      if (typeof result.answer !== "string" || !result.answer.trim()) throw new ApiError("The chat service returned no answer.", 502);
      setChatMessages((items) => [...items, { id: crypto.randomUUID(), role: "assistant", text: result.answer, evidence: result.evidence, safety: result.safety_restriction }]);
      setChatInput("");
    } catch (error) { setChatError(error.status === 503 || error.status === 502 || error.status === 504 ? t("chatFailed") : error.message); }
    finally { chatLock.current = false; setChatLoading(false); }
  }

  function submitChat(event) {
    event.preventDefault();
    void sendChat(chatInput);
  }

  const seasonName = (item) => language === "हिंदी" ? `${item.sanskrit} · ${item.name}` : item.name;
  const startDates = (item) => item.dates;

  return <main className={`site theme-${activeRitu.tone} weather-${weatherMood}`}>
    <div className="ambient" aria-hidden="true"><i/><i/><i/><i/><i/></div>
    <nav className="nav"><a className="brand" href="#home" aria-label="RITU-AI home"><span className="brand-mark">ऋ</span><span><b>RITU<span className="brand-dash">—</span>AI</b><small>SEASONAL INTELLIGENCE</small></span></a>
      <button className="menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
      <div className={`nav-links ${menuOpen ? "open" : ""}`}>
        {[t("navSeason"), t("navWeather"), t("navKnowledge"), t("navAbout")].map((item, i) => <a key={i} href={["#ritus", "#weather", "#knowledge", "#about"][i]} onClick={() => setMenuOpen(false)}>{item}</a>)}
        <label className="language"><span className="sr-only">Language</span><select value={language} onChange={(event) => setLanguage(safeLanguage(event.target.value))}>{languages.map((item) => <option key={item}>{item}</option>)}</select></label>
        <button className={`connection-pill connection-${healthStatus}`} onClick={checkHealth} aria-live="polite" title={healthError || t("connection")}>{t("connection")}: {healthStatus === "connected" ? "✓" : healthStatus === "checking" ? "…" : "!"}</button>
      </div>
    </nav>

    <section className="hero" id="home" ref={heroRef}><img key={activeRitu.name} className="hero-photo" src={activeRitu.image} alt="" aria-hidden="true" fetchPriority="high" onError={(event) => { event.currentTarget.style.display = "none"; }}/><div className="hero-copy"><span className="eyebrow"><span className="eyebrow-dot"/> WEATHER · WISDOM · WELLBEING</span><h1>{t("hero")}</h1><p className="hero-lede">{t("heroDesc")}</p><div className="hero-actions"><button className="button button-light" onClick={detectLocation}>{t("detect")} <span>↗</span></button><a className="text-link" href="#ritus">{t("exploreRitus")} <span>↓</span></a></div><p className="hero-disclaimer">{t("educationalDisclaimer")}</p></div>
      <div className="hero-caption"><span>{seasonalError ? t("seasonalUnavailable") : "PROJECT RITU"}</span><b>{seasonName(currentRitu)}</b><small>{startDates(currentRitu)}</small><span className="caption-divider"/><small>{seasonalData?.status === "prototype_data_pending_source_validation" ? "Calendar · mid-month configured" : t("seasonalPreview")}</small></div>
      <a className="scroll-cue" href="#ritus" aria-label={t("exploreRitus")}><span/>{t("exploreRitus")}</a>
    </section>

    <section className="intro-band"><span className="section-kicker">{t("lens")}</span><p>{t("lensLine1")} <em>{t("hereNow")}</em><br/>{t("lensLine2")} <em>{t("timeNature")}</em></p><span className="intro-mark">✳</span></section>

    <section className="section ritu-section" id="ritus"><div className="section-head reveal"><div><span className="section-kicker">{t("exploreCycle")}</span><h2>{t("sixRhythms")}</h2><p className="section-sub">{t("selectRituHelp")}</p></div><span className="calendar-tag">{t("calendarLabel")}</span></div>
      <div className="ritu-grid">{RITUS.map((ritu, index) => <button key={ritu.name} className={`ritu-card reveal ${activeName === ritu.name ? "selected" : ""}`} onClick={() => setSelectedRitu(ritu.name)} aria-pressed={activeName === ritu.name} style={{ "--reveal-delay": `${index * 70}ms` }}><img src={ritu.image} alt={ritu.alt} loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }}/><span className="ritu-index">0{index + 1} / 06</span><span className="ritu-card-bottom"><span className="ritu-name">{seasonName(ritu)}</span><span className="ritu-sanskrit">{language === "हिंदी" ? "" : ritu.sanskrit}</span><span className="ritu-date">{startDates(ritu)}</span><span className="ritu-arrow">↗</span></span></button>)}</div>
      <div className="selected-season"><div className="selected-symbol">{activeRitu.name.slice(0, 1)}</div><div><span className="section-kicker">{t("selectedSeason")}</span><h3>{seasonName(activeRitu)} <span>{language === "हिंदी" ? "" : activeRitu.sanskrit}</span></h3><p>{startDates(activeRitu)} · {t("calendarNote")}</p></div><button className="quiet-button" onClick={() => setSelectedRitu("")} disabled={!selectedRitu}>{t("returnCurrent")} ↗</button></div>
      <p className="fine-print">{t("calendarNote")} {seasonalData?.status === "prototype_data_pending_source_validation" && seasonalData.ritu !== currentRitu.name ? `Backend month prototype reports ${seasonalData.ritu}; it is pending validation and is not used for the configured mid-month calculation.` : ""}</p>
    </section>

    <section className="editorial-section reveal" aria-label={t("closerLook")}><div className="editorial-copy"><span className="section-kicker">{t("closerLook")}</span><h2>{t("natureDetails")}</h2><p>{t("botanicalIntro")}</p></div><figure className="editorial-photo herbs-photo"><img src="/assets/images/botanical-rosemary.webp" alt="Close-up of rosemary leaves growing on a garden stem" loading="lazy"/><figcaption><span>{t("botanicalDetail")}</span><b>{t("leavesRain")}</b></figcaption></figure><figure className="editorial-photo spices-photo"><img src="/assets/images/indian-spices.webp" alt="Indian spices arranged in small bowls" loading="lazy"/><figcaption><span>{t("ingredientStudy")}</span><b>{t("colourOrigin")}</b></figcaption></figure></section>

    <section className="weather-section" id="weather"><div className="weather-inner"><div className="section-head light-head"><div><span className="section-kicker">{t("envSection")}</span><h2>{t("grounded")}<br/><em>{t("hereNow")}</em></h2><p className="section-sub">{t("liveConditions")}</p></div><div className="weather-controls"><div className="location-label"><span className="live-dot"/> {t(locationStatus)}</div><div className="weather-actions"><button className="button button-gold" onClick={detectLocation} disabled={environmentLoading}>{t("detect")} <span>↗</span></button><button className="quiet-button weather-refresh" onClick={refreshWeather} disabled={environmentLoading}>{environmentLoading ? t("checkingEvidence") : t("refresh")}</button></div>{coordinates && <small>{coordinates.latitude.toFixed(4)}, {coordinates.longitude.toFixed(4)}</small>}</div></div>
      {environmentError && <div className="notice error-notice" role="alert">{environmentError}<button className="inline-retry" onClick={refreshWeather}>{t("refresh")}</button></div>}
      {!environmentData && !environmentLoading && !environmentError && <div className="empty-weather"><span>⌖</span><div><b>{t("locationRequired")}</b><p>{t("currentEnvUnavailable")}</p></div><button onClick={detectLocation}>{t("detect")} ↗</button></div>}
      {environmentLoading && <div className="weather-grid skeleton-grid" role="status" aria-label={t("checkingEvidence")}>{metrics.map((metric) => <div className="metric-skeleton" key={metric.key}><i/><i/><i/></div>)}</div>}
      {environmentData && <><div className={`weather-grid weather-grid-${weatherMood}`}>{metrics.map((metric) => <article className="metric" key={metric.key}><span className="metric-icon">{metric.icon}</span><span className="metric-name">{metric.title}</span><strong>{metric.amount}</strong><small>{t("observation")}</small></article>)}</div><div className="data-line"><span>{t("observedFacts")}</span><span>{t("provider")} · {environmentData.provider || t("unavailable")}</span><span>{t("observedAt")} · {environmentData.observed_at ? new Date(environmentData.observed_at).toLocaleString(dateLocale) : t("unavailable")}</span><span>Retrieved · {environmentData.retrieved_at ? new Date(environmentData.retrieved_at).toLocaleString(dateLocale) : t("unavailable")}</span></div><div className="data-line"><span>Location</span><span>{environmentData.location?.latitude?.toFixed?.(4) ?? coordinates?.latitude.toFixed(4)}, {environmentData.location?.longitude?.toFixed?.(4) ?? coordinates?.longitude.toFixed(4)}</span><span>Ritu · {seasonName(currentRitu)}</span></div><div className="notice baseline-notice"><span>↗</span><p><b>{t("historicalRef")}</b><br/>{t("noBaseline")}</p></div></>}
    </div></section>

    <section className="section alignment-section"><div className="section-head"><div><span className="section-kicker">{t("envSeason")}</span><h2>{t("twoContexts")}</h2><p className="section-sub">{t("compareHelp")}</p></div></div><div className="comparison"><div className="comparison-side"><span className="comparison-icon">◉</span><span className="comparison-label">{t("observedFacts")}</span><h3>{environmentData ? t("localWeather") : t("awaitingLocation")}</h3><p>{environmentData ? `${environmentData.provider || t("unavailable")} · ${environmentData.observed_at || t("unavailable")}` : t("detectForReadings")}</p><div className="mini-values">{metrics.map((metric) => <span key={metric.key}><b>{metric.amount}</b>{metric.title}</span>)}</div></div><div className="comparison-center"><span>↔</span><small>{t("comparisonUnavailable")}</small></div><div className="comparison-side season-side"><span className="comparison-icon">✳</span><span className="comparison-label">{t("seasonalContext")}</span><h3>{seasonName(currentRitu)}</h3><p>{startDates(currentRitu)}</p><div className="season-data"><span><b>Calendar</b>{t("midMonthLabel") || "Mid-month boundaries"}</span></div></div></div><div className="comparison-result"><span className="result-mark">i</span><div><b>{t("comparisonUnavailable")}</b><p>{t("comparisonMissing")}</p></div><span className="not-health">{t("notHealth")}</span></div></section>

    <section className="knowledge-section" id="knowledge"><div className="knowledge-inner"><div className="section-head light-head"><div><span className="section-kicker">{t("knowledgeSection")}</span><h2>{t("knowledgeTitle")}<br/><em>{t("sourcesView")}</em></h2><p className="section-sub">{t("frameworkIntro")}</p></div><span className="knowledge-orbit">ऋ</span></div><div className="framework"><div className="framework-list" role="tablist" aria-label={t("knowledgeSection")}>{messages[language].frameworkStages.map((name, index) => <button role="tab" aria-selected={stage === index} className={stage === index ? "active" : ""} onClick={() => setStage(index)} key={STAGE_INDEX[index]}><span>0{index + 1}</span>{name}<span className="stage-arrow">↗</span></button>)}</div><div className="framework-detail" role="tabpanel" aria-live="polite"><span className="section-kicker">{t("stage")} 0{stage + 1} / 08</span><h3>{messages[language].frameworkStages[stage]}</h3><p>{messages[language].stageDescriptions[stage]} {stage === 2 ? `${t("selectedSeason")}: ${seasonName(currentRitu)}.` : ""}</p>
      {stage === 0 && <div className="stage-data"><div className="stage-data-head"><b>{environmentData ? t("observedFacts") : t("currentEnvUnavailable")}</b>{environmentData && <button className="quiet-button" onClick={refreshWeather} disabled={environmentLoading}>{t("refresh")}</button>}</div><div className="mini-values stage-values">{metrics.map((metric) => <span key={metric.key}><b>{metric.amount}</b>{metric.title}</span>)}</div>{environmentData && <small>{t("provider")}: {environmentData.provider || t("unavailable")} · {t("observedAt")}: {environmentData.observed_at || t("unavailable")}</small>}</div>}
      {stage === 2 && <div className="stage-data"><b>{seasonName(currentRitu)}</b><p>{startDates(currentRitu)} · {t("transitionDate")}: {formatCalendarDate(calendar.upcomingTransition, dateLocale)}</p>{seasonalData?.status === "prototype_data_pending_source_validation" && <small>Backend prototype mapping: {seasonalData.ritu} · {seasonalData.status}. The configured midpoint calendar is used for current Ritu calculation.</small>}{seasonalError && <small>{t("seasonalUnavailable")}: {seasonalError}</small>}</div>}
      {stage === 7 && <div className="stage-data"><b>{calendar.sandhi ? t("sandhiActive") : t("sandhiInactive")}</b><p>{t("previousRitu")}: {seasonName(calendar.sandhi?.previous || currentRitu)} · {t("upcomingRitu")}: {seasonName(calendar.sandhi?.upcoming || calendar.upcoming)}</p>{calendar.sandhi && <small>{t("transitionDate")}: {formatCalendarDate(calendar.sandhi.date, dateLocale)} · {t("dayOfWindow")}: {calendar.sandhi.dayNumber}/14</small>}</div>}
      <div className="source-state"><span>◈</span><div><b>{knowledgeLoading ? t("checkingEvidence") : stageRecords.length ? t("backendReviewed") : t("noApprovedEvidence")}</b><small>{knowledgeError || (stageRecords.length ? `${stageRecords.length} reviewed record(s) for ${activeName}.` : t("noEvidence"))}</small></div></div>
      </div></div>
      <EvidenceRecords records={stageRecords} loading={knowledgeLoading} error={knowledgeError ? `${t("evidenceError")} ${knowledgeError}` : ""} t={t}/>
    </div></section>

    <section className="section sandhi-section"><div className="sandhi-symbol">◌</div><div><span className="section-kicker">{t("sandhiSection")}</span><h2>{t("betweenSeasons")}<br/>{t("andNext")}</h2><p>{t("sandhiRule")}</p><span className="sandhi-status">{calendar.sandhi ? t("sandhiActive") : t("sandhiInactive")}</span><div className="sandhi-detail"><p>{t("previousRitu")}: <b>{seasonName(calendar.sandhi?.previous || currentRitu)}</b></p><p>{t("upcomingRitu")}: <b>{seasonName(calendar.sandhi?.upcoming || calendar.upcoming)}</b></p><p>{t("transitionDate")}: <b>{formatCalendarDate(calendar.sandhi?.date || calendar.upcomingTransition, dateLocale)}</b></p>{calendar.sandhi ? <p>{t("dayOfWindow")}: <b>{calendar.sandhi.dayNumber}/14</b></p> : <p>{calendar.daysUntilNextTransition} {t("daysToTransition")}</p>}<small>{formatCalendarDate(calendar.sandhi?.startsAt || new Date(calendar.upcomingTransition.getFullYear(), calendar.upcomingTransition.getMonth(), calendar.upcomingTransition.getDate() - 7), dateLocale)} — {formatCalendarDate(calendar.sandhi?.endsAtExclusive || new Date(calendar.upcomingTransition.getFullYear(), calendar.upcomingTransition.getMonth(), calendar.upcomingTransition.getDate() + 6), dateLocale)}</small></div></div><div className="timeline"><span>{t("previousRitu")}</span><i/><b>7 days</b><i className="timeline-active"/><b>7 days</b><i/><span>{t("upcomingRitu")}</span></div></section>

    <section className="section assistant-section"><div className="assistant-copy"><span className="section-kicker">06 — {t("chatSection")}</span><h2>{t("chatTitle")}<br/><em>{t("carefulAnswers")}</em></h2><p>{t("chatIntro")}</p><span className="assistant-pill">{healthStatus === "connected" ? "FASTAPI · /CHAT" : t("chatBackendDown")}</span></div><div className="chat-preview"><div className="chat-photo"><img src="/assets/images/botanical-rosemary.webp" alt="" loading="lazy"/><span>AYURPARAM · EDUCATIONAL ASSISTANT</span></div><div className="chat-head"><span className="chat-avatar">ऋ</span><span><b>AyurParam</b><small>{t("chatSection")}</small></span><button className="chat-clear" onClick={() => { setChatMessages([]); setChatError(""); setLastChatQuestion(""); }}>{t("clearChat")}</button></div><div className="chat-body" aria-live="polite">{chatMessages.length === 0 && <><span className="chat-note">EDUCATIONAL QUESTIONS</span>{CHAT_STARTERS[language].map((starter) => <button className="chat-starter" key={starter} onClick={() => void sendChat(starter)} disabled={chatLoading}>{starter}</button>)}</>}{chatMessages.map((message) => (
        <article className={`chat-message ${message.role}`} key={message.id}>
          <span>{message.role === "user" ? (language === "हिंदी" ? "आप" : "You") : "AyurParam"}</span>
          <p>{message.text}</p>
          {message.role === "assistant" ? <ChatEvidence evidence={message.evidence} t={t} /> : null}
          {message.role === "assistant" && message.safety ? <small className="chat-safety-result">{message.safety}</small> : null}
        </article>
      ))}{chatLoading && <div className="chat-typing" role="status">{t("sending")}</div>}{chatError && <div className="chat-error" role="alert">{chatError}{lastChatQuestion && <button className="inline-retry" onClick={() => void sendChat(lastChatQuestion, { retry: true })} disabled={chatLoading}>{t("refresh")}</button>}</div>}<div ref={chatEndRef}/></div><form className="chat-form" onSubmit={submitChat}><textarea
        value={chatInput}
        onChange={(event) => setChatInput(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submitChat(event);
          }
        }}
        placeholder={t("chatPlaceholder")}
        aria-label={t("chatPlaceholder")}
        rows={2}
        maxLength={2000}
      /><button disabled={chatLoading} aria-label={t("send")} type="submit">{chatLoading ? "…" : "↑"}</button></form><p className="chat-safety">{t("chatSafety")}</p></div><p className="safety-note">{t("chatSafety")}</p></section>

    <section className="about-section" id="about"><div className="about-top"><div><span className="section-kicker">{t("about")}</span><h2>{t("natureContext")}<br/><em>{t("evidenceGuide")}</em></h2></div><p>{t("aboutCopy")}</p></div><div className="flow" aria-label={t("aboutCopy")}><span>{t("localWeather")}</span><i>→</i><span>{t("seasonal")}</span><i>→</i><span>{t("approvedSources")}</span><i>→</i><span>{t("explain")}</span><i>→</i><span>{t("safety")}</span></div><div className="responsibility"><span>{t("ruleEngine")} <b>{t("selects")}</b></span><span>{t("rag")} <b>{t("retrieves")}</b></span><span>{t("ai")} <b>{t("explains")}</b></span><span>{t("safetyValidates")} <b>{t("validates")}</b></span></div></section>
    <footer className="footer"><a className="brand" href="#home"><span className="brand-mark">ऋ</span><span><b>RITU<span className="brand-dash">—</span>AI</b><small>SEASONAL INTELLIGENCE</small></span></a><div className="footer-disclaimer">{t("footerDisclaimer")}<br/><a href="/assets/images/SOURCES.md">{t("photoCredits")} ↗</a></div><span className="footer-credit">Weather × seasonal knowledge</span></footer>
  </main>;
}
