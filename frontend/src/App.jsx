import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "./services/api.js";
import { formatCalendarDate, getRituContext, RITUS } from "./data/rituCalendar.js";
import seasonalContent, { SEASONAL_FUNCTIONS } from "./data/seasonalContent.js";
import { languages, messages } from "./i18n.js";
import RituChakraView from "./components/RituChakraView.jsx";
import "./App.css";

const STAGE_CONCEPTS = [[], ["Guna"], [], ["Dosha"], ["Agni", "Bala"], ["Ritucharya"], ["Ahara", "Vihara"], []];
const CHAT_STARTERS = {
  English: ["What is Ritucharya?", "What does Ritu Sandhi mean?", "How does RITU-AI use local weather?"],
  हिंदी: ["ऋतुचर्या क्या है?", "ऋतु संधि का क्या अर्थ है?", "RITU-AI स्थानीय मौसम का उपयोग कैसे करता है?"],
  Hinglish: ["Ritucharya kya hai?", "Ritu Sandhi ka kya matlab hai?", "RITU-AI local weather kaise use karta hai?"],
};
const STAGE_INDEX = ["Environmental context", "Guna interpretation", "Ritu context", "Classical Dosha dynamics", "Agni & Bala", "Ritucharya", "Ahara & Vihara", "Ritu Sandhi"];
const SCRAMBLE_CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzऋतुगुणआहारविहार";
const KNOWLEDGE_TYPE_LABELS = {
  English: { observed: "Observed fact", source: "Ayurvedic source knowledge", system: "System interpretation" },
  हिंदी: { observed: "मापा गया तथ्य", source: "आयुर्वेदिक स्रोत ज्ञान", system: "प्रणाली की व्याख्या" },
  Hinglish: { observed: "Observed fact", source: "Ayurvedic source knowledge", system: "System interpretation" },
};

const WISDOM_COPY = {
  English: {
    nav: "Ayurvedic wisdom",
    title: "Wisdom from Ayurveda",
    context: "A general principle on seasonal suitability",
    englishLabel: "Educational English rendering",
    hindiLabel: "Simple Hindi meaning · modern explanation",
    relevance: (ritu) => "For " + ritu + ", this verse offers a general principle about seasonally suitable diet and conduct. It does not give a specific regimen for this Ritu.",
    source: "Caraka Saṃhitā · Sūtrasthāna · Tasyāśitīya Adhyāya · 6.3",
    review: "Desk review: needs revision. Final expert approval is pending; this passage is shown for education, not as approved evidence.",
    status: "Pending final review",
    sourceLink: "View cited chapter",
    previous: "Previous passage",
    next: "Next passage",
    slide: (current, total) => `Passage ${current} of ${total}`,
  },
  हिंदी: {
    nav: "आयुर्वेदिक ज्ञान",
    title: "आयुर्वेद से ज्ञान",
    context: "ऋतु-अनुकूलता का एक सामान्य सिद्धांत",
    englishLabel: "अंग्रेज़ी शैक्षिक भावार्थ",
    hindiLabel: "सरल हिंदी अर्थ · आधुनिक व्याख्या",
    relevance: (ritu) => ritu + " के संदर्भ में यह श्लोक ऋतु-अनुकूल आहार और आचरण का सामान्य सिद्धांत बताता है। यह इस ऋतु के लिए कोई विशिष्ट दिनचर्या नहीं देता।",
    source: "चरक संहिता · सूत्रस्थान · तस्याशितीय अध्याय · ६.३",
    review: "डेस्क समीक्षा: संशोधन आवश्यक। विशेषज्ञ की अंतिम स्वीकृति लंबित है; यह पाठ शैक्षिक संदर्भ के लिए है, स्वीकृत साक्ष्य के रूप में नहीं।",
    status: "अंतिम समीक्षा लंबित",
    sourceLink: "उद्धृत अध्याय देखें",
    previous: "पिछला श्लोक",
    next: "अगला श्लोक",
    slide: (current, total) => `${total} में से ${current} श्लोक`,
  },
  Hinglish: {
    nav: "Ayurveda wisdom",
    title: "Wisdom from Ayurveda",
    context: "Seasonal suitability ka ek general principle",
    englishLabel: "Educational English rendering",
    hindiLabel: "Saral Hinglish arth · modern explanation",
    relevance: (ritu) => ritu + " ke liye yeh shloka ritu-anukool aahar aur aacharan ka general principle batata hai; ismein is Ritu ki specific dincharya nahi di gayi.",
    source: "Caraka Saṃhitā · Sūtrasthāna · Tasyāśitīya Adhyāya · 6.3",
    review: "Desk review: needs revision. Final expert approval is pending; this passage is shown for education, not as approved evidence.",
    status: "Pending final review",
    sourceLink: "View cited chapter",
    previous: "Previous passage",
    next: "Next passage",
    slide: (current, total) => `Passage ${current} of ${total}`,
  },
};
const WISDOM_PASSAGES = [
  {
    reference: "6.3",
    sanskrit: "तस्याशिताद्यादाहाराद्बलं वर्णश्च वर्धते।\nयस्यर्तुसात्म्यं विदितं चेष्टाहारव्यपाश्रयम्॥३॥",
    transliteration: "Tasyāśitādyād āhārād balaṃ varṇaś ca vardhate | yasyartusātmyaṃ viditaṃ ceṣṭāhāravyapāśrayam || 3 ||",
    english: "Strength and complexion are enhanced in a person who understands and follows seasonal suitability in relation to diet and conduct.",
    hindi: "जो व्यक्ति ऋतु के अनुकूल आहार और आचरण को समझता और अपनाता है, उसमें बल और वर्ण (रूप) की वृद्धि कही गई है।",
    relevance: (ritu) => `For ${ritu}, this verse offers a general principle about seasonally suitable diet and conduct. It does not give a specific regimen for this Ritu.`,
    sourceNote: "Desk review: needs revision. Final expert approval is pending; this passage is shown for education, not as approved evidence.",
    edition: "2020 New Edition · Translator/commentator: Nathani N. · DOI: 10.47468/CSNE.2020.e01.s01.008",
  },
  {
    reference: "6.4",
    sanskrit: "इह खलु संवत्सरं षडङ्गं ऋतुविभागेन विद्यात्। तत्रादित्यस्योदगयनमादानं च त्रीन् ऋतून् शिशिरादीन् ग्रीष्मान्तान् व्यवस्येत्। वर्षादीन् पुनर्हेमन्तान्तान् दक्षिणायनं विसर्गं च॥४॥",
    transliteration: "Iha khalu saṃvatsaraṃ ṣaḍaṅgaṃ ṛtuvibhāgena vidyāt; tatrādityasyodagayanam ādānaṃ ca trīn ṛtūñ śiśirādīn grīṣmāntān vyavasyet; varṣādīn punar hemantāntān dakṣiṇāyanaṃ visargaṃ ca.",
    english: "The year is understood in six seasonal divisions. Uttarāyaṇa, the northward solar course and Ādāna period, covers three seasons from Śiśira to Grīṣma; Dakṣiṇāyaṇa, the southward course and Visarga period, covers Varṣā through Hemanta.",
    hindi: "वर्ष को छह ऋतु-विभागों में समझाया गया है। उत्तरायण और आदान काल में शिशिर से ग्रीष्म तक तीन ऋतुएँ आती हैं; दक्षिणायन और विसर्ग काल में वर्षा से हेमन्त तक तीन ऋतुएँ आती हैं।",
    relevance: () => "This passage describes the classical six-part seasonal framework and its relation to the two halves of the year.",
    sourceNote: "Appendix passage in the supplied review form; source verification and approval in application records remain pending.",
  },
  {
    reference: "6.8",
    sanskrit: "भवति चात्र-आदावन्ते च दौर्बल्यं विसर्गादानयोर्नृणाम्।मध्ये मध्यबलं त्वन्ते श्रेष्ठमग्रे च निर्दिशेत्॥८॥",
    transliteration: "Bhavati cātra – Ādāv ante ca daurbalyaṃ visargādānayor nṛṇām; madhye madhya-balaṃ tv ante śreṣṭham agre ca nirdiśet.",
    english: "At the beginning of Visarga and at the end of Ādāna, human strength is described as diminished. In the middle it is moderate; at the end of Visarga and beginning of Ādāna it is described as strongest.",
    hindi: "विसर्ग काल के आरम्भ और आदान काल के अन्त में बल कम बताया गया है। इन कालों के मध्य में बल मध्यम और विसर्ग के अन्त तथा आदान के आरम्भ में श्रेष्ठ कहा गया है।",
    relevance: () => "The verse presents a broad seasonal pattern from the text; it is not an assessment of an individual's strength.",
    sourceNote: "Appendix passage in the supplied review form; source verification and approval in application records remain pending.",
  },
  {
    reference: "6.49",
    sanskrit: "इत्युक्तमृतुसात्म्यं यच्चेष्टाहारव्यपाश्रयम्। उपशेते यदौचित्यादोकःसात्म्यं तदुच्यते॥४९॥",
    transliteration: "Ity uktam ṛtusātmyaṃ yac ceṣṭāhāra-vyapāśrayam; upaśete yad aucityād okaḥsātmyaṃ tad ucyate.",
    english: "Seasonal adaptation has been explained in relation to diet and lifestyle. What becomes agreeable and beneficial through habitual, appropriate adaptation is called Okaḥsātmya.",
    hindi: "ऋतु-अनुकूलता आहार और आचरण से जुड़ी है। उचित अभ्यास से जो व्यक्ति को अनुकूल और हितकर हो जाए, उसे ओकःसात्म्य कहा गया है।",
    relevance: () => "This passage distinguishes seasonal adaptation from suitability developed through appropriate habitual practice.",
    sourceNote: "Appendix passage in the supplied review form; source verification and approval in application records remain pending.",
  },
];

const numericValue = (value, suffix = "") => typeof value === "number" && Number.isFinite(value) ? `${value}${suffix}` : "Unavailable";
const localDateLocale = { English: "en-IN", हिंदी: "hi-IN", Hinglish: "en-IN" };
const safeLanguage = (value) => languages.includes(value) ? value : "English";

function approvedRecordsForStage(records, stage) {
  const wanted = STAGE_CONCEPTS[stage];
  if (!wanted.length) return [];
  return records.filter((record) => record.validation_status === "reviewed" && wanted.includes(record.concept));
}

function KnowledgeRecordCard({ record, index, t, sourceType }) {
  const [sourceOpen, setSourceOpen] = useState(false);
  const source = record.source || {};
  const sourceId = `knowledge-source-${record.id || index}`;
  const citationFields = [
    ["Source", source.text || t("recordUnavailable")],
    ["Section", source.section || t("recordUnavailable")],
    ["Verse", source.verse || t("recordUnavailable")],
    ["Edition / translation", source.edition_or_translation || t("recordUnavailable")],
    ...(source.translator ? [["Translator", source.translator]] : []),
    ...(source.publisher ? [["Publisher", source.publisher]] : []),
  ];
  return <article className={`record knowledge-card knowledge-enter ${sourceOpen ? "source-open" : ""}`} data-knowledge-index={index} style={{ "--knowledge-stagger": `${Math.min(index * 60, 240)}ms` }}>
    <div className="knowledge-card-copy">
      <div className="knowledge-card-topline"><span className="record-label">{t("backendReviewed")} · {record.concept || t("unavailable")}</span><span className="knowledge-type-badge">{sourceType}</span></div>
      <h4 className="knowledge-card-title knowledge-scramble" aria-label={record.concept || t("seasonalContext")} data-text={record.concept || t("seasonalContext")}><span aria-hidden="true">{record.concept || t("seasonalContext")}</span></h4>
      <p>{record.content}</p>
      {record.interpretation_notes && <small className="record-note">{record.interpretation_notes}</small>}
      <p className="knowledge-citation-line"><b>Source record</b> · {citationFields.map(([label, value]) => `${label}: ${value}`).join(" · ")}</p>
      {source.source_url && /^https?:\/\//i.test(source.source_url) && <p className="knowledge-citation-url"><a href={source.source_url} target="_blank" rel="noreferrer">{source.source_url}</a></p>}
      <div className="knowledge-source-actions">
        <button className="knowledge-source-toggle knowledge-magnetic" type="button" aria-label={t("recordSource")} aria-expanded={sourceOpen} aria-controls={sourceId} onClick={() => setSourceOpen((open) => !open)}>
          {t("recordSource")} <span aria-hidden="true">⌕</span>
        </button>
              {record.source && <details className="knowledge-source-details" id={sourceId}><summary>{t("recordSource")}</summary><div className="source-details">
          {record.source.text && <p><b>Source</b> · {record.source.text}</p>}
          {record.source.section && <p><b>Section</b> · {record.source.section}</p>}
          {record.source.verse && <p><b>Verse</b> · {record.source.verse}</p>}
          {record.source.edition_or_translation && <p><b>Edition / translation</b> · {record.source.edition_or_translation}</p>}
          {record.source.translator && <p><b>Translator</b> · {record.source.translator}</p>}
          {record.source.publisher && <p><b>Publisher</b> · {record.source.publisher}</p>}
          {record.source.source_url && /^https?:\/\//i.test(record.source.source_url) && <p><a href={record.source.source_url} target="_blank" rel="noreferrer">{record.source.source_url}</a></p>}
        </div></details>}
      </div>
    </div>
    <div className="knowledge-card-xray" aria-hidden="true">
      <span className="knowledge-xray-kicker">{t("recordSource")}</span>
      <div className="knowledge-xray-grid">{citationFields.map(([label, value]) => <p key={label}><b>{label}</b><span>{value}</span></p>)}{source.translator && <p><b>Translator</b><span>{source.translator}</span></p>}{source.publisher && <p><b>Publisher</b><span>{source.publisher}</span></p>}{source.source_url && /^https?:\/\//i.test(source.source_url) && <p><b>Source URL</b><span>{source.source_url}</span></p>}</div>
    </div>
  </article>;
}

function EvidenceRecords({ records, loading, error, t, sourceType }) {
  const reviewed = records.filter((record) => record.validation_status === "reviewed");
  const excluded = records.length - reviewed.length;
  return <div className="records knowledge-enter">
    <div className="records-head"><span className="section-kicker">{t("sourceStatus")}</span><span className="evidence-tag">{reviewed.length ? t("backendReviewed") : t("unavailable")}</span></div>
    {loading ? <p className="record-empty" role="status">{t("checkingEvidence")}</p>
      : error ? <p className="record-empty" role="alert">{error}</p>
        : reviewed.length ? reviewed.map((record, index) => <KnowledgeRecordCard record={record} index={index} t={t} sourceType={sourceType} key={record.id || `${record.concept || "record"}-${index}`} />)
          : <p className="record-empty">{t("noEvidence")}{excluded > 0 ? ` ${excluded} unreviewed record(s) hidden.` : ""}</p>}
  </div>;
}

function ChatEvidence({ evidence, t }) {
  if (!Array.isArray(evidence) || evidence.length === 0) return <small className="chat-evidence-empty">{t("noEvidence")}</small>;
  const safe = evidence.filter((item) => item && item.evidence_status === "approved" && item.expert_approval === true);
  if (!safe.length) return <small className="chat-evidence-empty">{t("noEvidence")}</small>;
  return <div className="chat-evidence">{safe.map((item, index) => <details key={item.evidence_id || index}><summary>{item.source_name || item.evidence_id || t("recordSource")}</summary><p>{[item.section, item.chapter, item.verse, item.edition, item.translator].filter(Boolean).join(" · ")}</p>{item.source_url && /^https?:\/\//i.test(item.source_url) && <a href={item.source_url} target="_blank" rel="noreferrer">{item.source_url}</a>}</details>)}</div>;
}

function EngravedDivider() {
  return <div className="engraved-divider" aria-hidden="true">
    <svg viewBox="0 0 144 28" focusable="false">
      <path d="M4 14h43M97 14h43M47 14c10 0 13-9 25-9s15 9 25 9M47 14c10 0 13 9 25 9s15-9 25-9" />
      <path d="M65 14c-8-6-8-10-2-10 5 0 8 5 9 10m7 0c8-6 8-10 2-10-5 0-8 5-9 10M65 14c-8 6-8 10-2 10 5 0 8-5 9-10m7 0c8 6 8 10 2 10-5 0-8-5-9-10" />
      <circle cx="72" cy="14" r="2" />
    </svg>
  </div>;
}

export default function App() {
  const [navCondensed, setNavCondensed] = useState(() => window.scrollY > 40);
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
  const [stage, setStage] = useState(0);
  const [wisdomIndex, setWisdomIndex] = useState(0);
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
  const heroPointerRef = useRef({ x: 0, y: 0 });
  const mainRef = useRef(null);
  const knowledgeSectionRef = useRef(null);
  const wisdomTrackRef = useRef(null);

  const t = (key) => messages[language][key] ?? messages.English[key] ?? key;
  const wisdomCopy = WISDOM_COPY[language] || WISDOM_COPY.English;
  const wisdomPassage = WISDOM_PASSAGES[wisdomIndex];
  const dateLocale = localDateLocale[language] || "en-IN";
  const calendar = useMemo(() => getRituContext(), []);
  const currentRitu = calendar.current;
  const activeRitu = RITUS.find((item) => item.name === selectedRitu) || currentRitu;
  const activeName = activeRitu.name;
  const seasonalStage = seasonalContent[activeName]?.[SEASONAL_FUNCTIONS[stage]?.key];
  const weather = environmentData?.environment || {};
  const weatherMood = typeof weather.precipitation_mm === "number" ? (weather.precipitation_mm > 0 ? "rainy" : "clear") : "unknown";
  const metrics = [
    { icon: "◉", title: language === "हिंदी" ? "तापमान" : language === "Hinglish" ? "Temperature" : "Temperature", amount: numericValue(weather.temperature_c, "°C"), key: "temperature_c" },
    { icon: "⌁", title: language === "हिंदी" ? "सापेक्ष आर्द्रता" : "Relative humidity", amount: numericValue(weather.humidity_percent, "%"), key: "humidity_percent" },
    { icon: "⌖", title: language === "हिंदी" ? "वर्षा" : language === "Hinglish" ? "Rainfall" : "Precipitation", amount: numericValue(weather.precipitation_mm, " mm"), key: "precipitation_mm" },
    { icon: "↗", title: language === "हिंदी" ? "हवा की गति" : "Wind speed", amount: numericValue(weather.wind_speed_kmh, " km/h"), key: "wind_speed_kmh" },
  ];
  const stageRecords = approvedRecordsForStage(knowledgeData, stage);

  const selectWisdomPassage = (index) => {
    const nextIndex = Math.max(0, Math.min(WISDOM_PASSAGES.length - 1, index));
    setWisdomIndex(nextIndex);
    wisdomTrackRef.current?.scrollTo({ left: nextIndex * wisdomTrackRef.current.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const syncWisdomPassage = (event) => {
    const track = event.currentTarget;
    const nextIndex = Math.max(0, Math.min(WISDOM_PASSAGES.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
    setWisdomIndex((current) => current === nextIndex ? current : nextIndex);
  };

  useEffect(() => {
    const update = () => setNavCondensed(window.scrollY > 40);
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem("ritu-intro-seen") !== "1") {
        window.sessionStorage.setItem("ritu-intro-seen", "1");
        mainRef.current?.classList.add("intro-once");
      }
    } catch { /* The page remains interactive when session storage is unavailable. */ }
  }, []);

  useEffect(() => {
    const section = knowledgeSectionRef.current;
    if (!section) return undefined;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const noHover = window.matchMedia("(hover: none)");
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;
    let pointerTarget = null;
    let magneticTarget = null;
    let pointerActive = false;
    const scrambles = new Map();
    const cards = () => section.querySelectorAll(".knowledge-card");
    const setDisplayedText = (node, value) => {
      const text = node.firstElementChild || node;
      text.textContent = value;
    };
    const scheduleFrame = () => { if (!frame) frame = requestAnimationFrame(animateFrame); };
    function animateFrame(now) {
      frame = 0;
      cards().forEach((card) => {
        if (!pointerActive) { card.classList.remove("is-lens-active", "has-spotlight"); return; }
        const bounds = card.getBoundingClientRect();
        const x = pointerX - bounds.left;
        const y = pointerY - bounds.top;
        const nx = Math.max(-1, Math.min(1, x / Math.max(bounds.width, 1) - 0.5));
        const ny = Math.max(-1, Math.min(1, y / Math.max(bounds.height, 1) - 0.5));
        card.style.setProperty("--mx", `${x}px`);
        card.style.setProperty("--my", `${y}px`);
        card.style.setProperty("--rx", `${-ny * 6}deg`);
        card.style.setProperty("--ry", `${nx * 6}deg`);
        card.classList.toggle("is-lens-active", card === pointerTarget);
        card.classList.add("has-spotlight");
      });
      if (magneticTarget) {
        const bounds = magneticTarget.getBoundingClientRect();
        const dx = pointerX - (bounds.left + bounds.width / 2);
        const dy = pointerY - (bounds.top + bounds.height / 2);
        const distance = Math.hypot(dx, dy);
        const strength = distance > 0 && distance < 80 ? Math.min(8, (80 - distance) / 10) / distance : 0;
        magneticTarget.style.setProperty("--mag-x", `${dx * strength}px`);
        magneticTarget.style.setProperty("--mag-y", `${dy * strength}px`);
      }
      scrambles.forEach((entry, node) => {
        const progress = Math.min(1, (now - entry.started) / 600);
        const resolved = Math.floor(progress * entry.characters.length);
        const display = entry.characters.map((character, index) => {
          if (index < resolved || /\s|[.,:;!?·—–]/u.test(character)) return character;
          const offset = (Math.floor(now / 37) + index * 11) % SCRAMBLE_CHARACTERS.length;
          return SCRAMBLE_CHARACTERS[offset];
        }).join("");
        setDisplayedText(node, display);
        if (progress >= 1) { setDisplayedText(node, entry.original); scrambles.delete(node); }
      });
      if (scrambles.size) scheduleFrame();
    }
    const clearPointer = () => {
      pointerActive = false;
      pointerTarget = null;
      if (magneticTarget) {
        magneticTarget.style.setProperty("--mag-x", "0px");
        magneticTarget.style.setProperty("--mag-y", "0px");
      }
      magneticTarget = null;
      cards().forEach((card) => card.classList.remove("is-lens-active", "has-spotlight"));
    };
    const handlePointerMove = (event) => {
      if (reducedMotion.matches || noHover.matches || event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
      event.stopPropagation();
      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerTarget = event.target.closest(".knowledge-card");
      pointerActive = true;
      const nextMagnetic = event.target.closest(".knowledge-magnetic");
      if (magneticTarget && magneticTarget !== nextMagnetic) {
        magneticTarget.style.setProperty("--mag-x", "0px");
        magneticTarget.style.setProperty("--mag-y", "0px");
      }
      magneticTarget = nextMagnetic;
      scheduleFrame();
    };
    const findScramble = (target) => target instanceof Element ? target.closest("[data-text]") || target.querySelector("[data-text]") : null;
    const startScramble = (event) => {
      if (reducedMotion.matches || (event.type.startsWith("pointer") && noHover.matches)) return;
      const heading = event.target instanceof Element ? event.target.closest(".knowledge-title") : null;
      const nodes = heading && !event.target.closest("[data-text]") ? heading.querySelectorAll("[data-text]") : [findScramble(event.target)];
      let started = false;
      nodes.forEach((node) => {
        if (!node || scrambles.has(node)) return;
        const original = node.dataset.text || "";
        if (!original) return;
        scrambles.set(node, { original, characters: Array.from(original), started: performance.now() });
        started = true;
      });
      if (!started) return;
      scheduleFrame();
    };
    const stopScramble = (event) => {
      const heading = event.target instanceof Element ? event.target.closest(".knowledge-title") : null;
      if (heading && !(event.relatedTarget instanceof Node && heading.contains(event.relatedTarget))) {
        heading.querySelectorAll("[data-text]").forEach((node) => {
          const entry = scrambles.get(node);
          if (entry) { setDisplayedText(node, entry.original); scrambles.delete(node); }
        });
        return;
      }
      const node = findScramble(event.target);
      if (!node || (event.relatedTarget instanceof Node && node.contains(event.relatedTarget))) return;
      const entry = scrambles.get(node);
      if (entry) { setDisplayedText(node, entry.original); scrambles.delete(node); }
    };
    if (!reducedMotion.matches) {
      section.addEventListener("pointermove", handlePointerMove, { passive: true });
      section.addEventListener("pointerleave", clearPointer);
      if (!noHover.matches) {
        section.addEventListener("pointerover", startScramble);
        section.addEventListener("pointerout", stopScramble);
      }
    }
    section.addEventListener("focusin", startScramble);
    section.addEventListener("focusout", stopScramble);
    return () => {
      section.removeEventListener("pointermove", handlePointerMove);
      section.removeEventListener("pointerleave", clearPointer);
      section.removeEventListener("pointerover", startScramble);
      section.removeEventListener("pointerout", stopScramble);
      section.removeEventListener("focusin", startScramble);
      section.removeEventListener("focusout", stopScramble);
      scrambles.forEach((entry, node) => setDisplayedText(node, entry.original));
      scrambles.clear();
      cancelAnimationFrame(frame);
      clearPointer();
    };
  }, []);

  useEffect(() => {
    const section = knowledgeSectionRef.current;
    if (!section) return undefined;
    const targets = () => section.querySelectorAll(".knowledge-enter:not(.is-entered)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !("IntersectionObserver" in window)) {
      section.querySelectorAll(".knowledge-enter").forEach((target) => target.classList.add("is-entered"));
      return undefined;
    }
    section.classList.add("knowledge-observing");
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add("is-entered"); observer.unobserve(entry.target); }
    }), { threshold: 0.08, rootMargin: "0px 0px -24px 0px" });
    const observe = () => targets().forEach((target) => observer.observe(target));
    observe();
    const records = section.querySelector(".records");
    const mutationObserver = records ? new MutationObserver(observe) : null;
    mutationObserver?.observe(records, { childList: true, subtree: true });
    return () => { observer.disconnect(); mutationObserver?.disconnect(); section.classList.remove("knowledge-observing"); };
  }, []);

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
    try { await api.health(); }
    catch { /* Weather and chat display actionable errors when their requests are used. */ }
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

  function trackHeroPointer(event) {
    if (event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    heroPointerRef.current.x = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width - 0.5) * 2));
    heroPointerRef.current.y = Math.max(-1, Math.min(1, ((event.clientY - bounds.top) / bounds.height - 0.5) * 2));
  }

  function resetHeroPointer() {
    heroPointerRef.current.x = 0;
    heroPointerRef.current.y = 0;
  }

  function trackDepthPointer(event) {
    if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
    if (event.target.closest(".knowledge-section")) return;
    const card = event.target.closest(".comparison-side, .metric, .stage-data, .record, .records, .source-state, .chat-preview, .sandhi-detail, .selected-season, .ritu-card");
    if (!card) return;
    const bounds = card.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    card.style.setProperty("--pointer-x", `${x * 100}%`);
    card.style.setProperty("--pointer-y", `${y * 100}%`);
    card.style.setProperty("--tilt-x", `${(0.5 - y) * 8}deg`);
    card.style.setProperty("--tilt-y", `${(x - 0.5) * 8}deg`);
  }

  const seasonName = (item) => language === "हिंदी" ? `${item.sanskrit} · ${item.name}` : item.name;
  const startDates = (item) => item.dates;

  return <main ref={mainRef} className={`site theme-${activeRitu.tone} weather-${weatherMood}`} onPointerMove={trackDepthPointer}>
    <div className="ambient" aria-hidden="true"><i/><i/><i/><i/><i/></div>
    <nav className={`nav${navCondensed ? " is-condensed" : ""}`}><a className="brand" href="#home" aria-label="RITU-AI home"><span className="brand-mark">ऋ</span><span><b>RITU<span className="brand-dash">—</span>AI</b><small>SEASONAL INTELLIGENCE</small></span></a>
      <button className="menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
      <div className={`nav-links ${menuOpen ? "open" : ""}`}>
        {[[t("navSeason"), "#ritus"], [t("navWeather"), "#weather"], [t("navKnowledge"), "#knowledge"], [wisdomCopy.nav, "#wisdom"], [t("navAbout"), "#about"]].map(([item, href]) => <a key={href} href={href} onClick={() => setMenuOpen(false)}>{item}</a>)}
        <label className="language"><span className="sr-only">Language</span><select value={language} onChange={(event) => setLanguage(safeLanguage(event.target.value))}>{languages.map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
    </nav>

    <section className="hero" id="home" ref={heroRef} onPointerMove={trackHeroPointer} onPointerLeave={resetHeroPointer}><img key={currentRitu.name} className="hero-photo" src={currentRitu.image} alt="" aria-hidden="true" fetchPriority="high" onError={(event) => { event.currentTarget.style.display = "none"; }}/><div className="hero-copy"><span className="eyebrow"><span className="eyebrow-dot"/> WEATHER · WISDOM · WELLBEING</span><h1>{t("hero")}</h1><p className="hero-lede">{t("heroDesc")}</p><div className="hero-actions"><button className="button button-light" onClick={detectLocation}>{t("detect")} <span>↗</span></button><a className="text-link" href="#ritus">{t("exploreRitus")} <span>↓</span></a></div><p className="hero-disclaimer">{t("educationalDisclaimer")}</p></div>
      <div className="hero-artwork"><RituChakraView ritus={RITUS} activeRitu={currentRitu.name} pointerRef={heroPointerRef} weather={environmentData?.environment || null} environmentData={environmentData} metrics={metrics} dateLocale={dateLocale} t={t}/><div className="hero-caption"><span>{seasonalError ? t("seasonalUnavailable") : "PROJECT RITU"}</span><b>{seasonName(currentRitu)}</b><small>{startDates(currentRitu)}</small><span className="caption-divider"/><small>{seasonalData?.status === "prototype_data_pending_source_validation" ? "Calendar · mid-month configured" : t("seasonalPreview")}</small></div></div>
      <a className="scroll-cue" href="#ritus" aria-label={t("exploreRitus")}><span/>{t("exploreRitus")}</a>
    </section>

    <section className="section ritu-section" id="ritus"><div className="section-head reveal"><div><span className="section-kicker">{t("exploreCycle")}</span><h2>{t("sixRhythms")}</h2><p className="section-sub">{t("selectRituHelp")}</p></div><span className="calendar-tag">{t("calendarLabel")}</span></div>
      <div className="ritu-grid">{RITUS.map((ritu, index) => <button key={ritu.name} className={`ritu-card ${activeName === ritu.name ? "selected" : ""}`} onClick={() => setSelectedRitu(ritu.name)} aria-pressed={activeName === ritu.name}><img src={ritu.image} alt={ritu.alt} loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }}/><span className="ritu-index">0{index + 1} / 06</span><span className="ritu-card-bottom"><span className="ritu-name">{seasonName(ritu)}</span><span className="ritu-sanskrit">{language === "हिंदी" ? "" : ritu.sanskrit}</span><span className="ritu-date">{startDates(ritu)}</span><span className="ritu-arrow">↗</span></span></button>)}</div>
      <div className="selected-season"><div className="selected-symbol">{activeRitu.name.slice(0, 1)}</div><div><span className="section-kicker">{t("selectedSeason")}</span><h3>{seasonName(activeRitu)} <span>{language === "हिंदी" ? "" : activeRitu.sanskrit}</span></h3><p>{startDates(activeRitu)} · {t("calendarNote")}</p></div><button className="quiet-button" onClick={() => setSelectedRitu("")} disabled={!selectedRitu}>{t("returnCurrent")} ↗</button></div>
      <p className="fine-print">{t("calendarNote")} {seasonalData?.status === "prototype_data_pending_source_validation" && seasonalData.ritu !== currentRitu.name ? `Backend month prototype reports ${seasonalData.ritu}; it is pending validation and is not used for the configured mid-month calculation.` : ""}</p>
    </section>

    <section className="weather-section" id="weather"><div className="weather-inner"><div className="section-head light-head"><div><span className="section-kicker">{t("envSection")}</span><h2>{t("grounded")}<br/><em>{t("hereNow")}</em></h2><p className="section-sub">{t("liveConditions")}</p></div><div className="weather-controls"><div className="location-label"><span className="live-dot"/> {t(locationStatus)}</div><div className="weather-actions"><button className="button button-gold" onClick={detectLocation} disabled={environmentLoading}>{t("detect")} <span>↗</span></button><button className="quiet-button weather-refresh" onClick={refreshWeather} disabled={environmentLoading}>{environmentLoading ? t("checkingEvidence") : t("refresh")}</button></div>{coordinates && <small>{coordinates.latitude.toFixed(4)}, {coordinates.longitude.toFixed(4)}</small>}</div></div>
      {environmentError && <div className="notice error-notice" role="alert">{environmentError}<button className="inline-retry" onClick={refreshWeather}>{t("refresh")}</button></div>}
      {!environmentData && !environmentLoading && !environmentError && <div className="empty-weather"><span>⌖</span><div><b>{t("locationRequired")}</b><p>{t("currentEnvUnavailable")}</p></div><button onClick={detectLocation}>{t("detect")} ↗</button></div>}
      {environmentLoading && <div className="weather-grid skeleton-grid" role="status" aria-label={t("checkingEvidence")}>{metrics.map((metric) => <div className="metric-skeleton" key={metric.key}><i/><i/><i/></div>)}</div>}
      {environmentData && <><div className={`weather-grid weather-grid-${weatherMood}`}>{metrics.map((metric) => <article className="metric" key={metric.key}><span className="metric-icon">{metric.icon}</span><span className="metric-name">{metric.title}</span><strong>{metric.amount}</strong><small>{t("observation")}</small></article>)}</div><div className="data-line"><span>{t("observedFacts")}</span><span>{t("provider")} · {environmentData.provider || t("unavailable")}</span><span>{t("observedAt")} · {environmentData.observed_at ? new Date(environmentData.observed_at).toLocaleString(dateLocale) : t("unavailable")}</span><span>Retrieved · {environmentData.retrieved_at ? new Date(environmentData.retrieved_at).toLocaleString(dateLocale) : t("unavailable")}</span></div><div className="data-line"><span>Location</span><span>{environmentData.location?.latitude?.toFixed?.(4) ?? coordinates?.latitude.toFixed(4)}, {environmentData.location?.longitude?.toFixed?.(4) ?? coordinates?.longitude.toFixed(4)}</span><span>Ritu · {seasonName(currentRitu)}</span></div><div className="notice baseline-notice"><span>↗</span><p><b>{t("historicalRef")}</b><br/>{t("noBaseline")}</p></div></>}
    </div></section>

    <section className={`knowledge-section knowledge-theme-${activeRitu.tone}`} id="knowledge" ref={knowledgeSectionRef}>
      <div className="knowledge-atmosphere" aria-hidden="true"><div className="knowledge-mandala"/><i/><i/><i/><i/><i/><i/></div>
      <div className="knowledge-inner">
        <div className="section-head light-head knowledge-heading reveal">
          <div><span className="section-kicker">{t("knowledgeSection")}</span>
            <h2 className="knowledge-title" aria-label={`${t("knowledgeTitle")} ${t("sourcesView")}`}>
              <span className="knowledge-scramble" aria-hidden="true" data-text={t("knowledgeTitle")}><span>{t("knowledgeTitle")}</span></span><br/>
              <em className="knowledge-scramble" aria-hidden="true" data-text={t("sourcesView")}><span>{t("sourcesView")}</span></em>
            </h2>
            <p className="section-sub">{t("frameworkIntro")}</p>
          </div><span className="knowledge-orbit">ऋ</span>
        </div>
          <div className="knowledge-season-panel knowledge-enter">
          <span className="knowledge-season-kicker">{t("selectedSeason")}</span>
          <svg className="knowledge-filter-defs" aria-hidden="true" focusable="false"><defs><filter id="ritu-knowledge-goo"><feGaussianBlur in="SourceGraphic" stdDeviation="8" result="soft"/><feColorMatrix in="soft" mode="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 18 -7" result="goo"/><feComposite in="SourceGraphic" in2="goo" operator="atop"/></filter></defs></svg>
          <div className="knowledge-season-selector" style={{ "--season-offset": `calc(${Math.max(0, RITUS.findIndex((ritu) => ritu.name === activeName)) * 100}% + ${Math.max(0, RITUS.findIndex((ritu) => ritu.name === activeName)) * 4}px)` }}>
            <span className="knowledge-season-blob" aria-hidden="true"/>
            <div className="knowledge-season-tabs" role="group" aria-label={t("exploreRitus")}>
              {RITUS.map((ritu) => <button type="button" className={`knowledge-season-tab knowledge-magnetic ${activeName === ritu.name ? "is-active" : ""}`} key={ritu.name} aria-label={`${seasonName(ritu)} · ${ritu.sanskrit}`} aria-pressed={activeName === ritu.name} onClick={() => setSelectedRitu(ritu.name)}>
                <span className="knowledge-season-name knowledge-scramble" aria-hidden="true" data-text={language === "हिंदी" ? ritu.sanskrit : ritu.name}><span>{language === "हिंदी" ? ritu.sanskrit : ritu.name}</span></span>
                <span className="knowledge-season-sanskrit knowledge-scramble" aria-hidden="true" lang="sa" data-text={ritu.sanskrit}><span>{ritu.sanskrit}</span></span>
              </button>)}
            </div>
          </div>
        </div>
        <div className="framework knowledge-enter"><div className="framework-list" role="tablist" aria-label={t("knowledgeSection")}>{messages[language].frameworkStages.map((name, index) => <button role="tab" aria-selected={stage === index} aria-controls="knowledge-stage-panel" tabIndex={stage === index ? 0 : -1} className={stage === index ? "active" : ""} onClick={() => setStage(index)} onKeyDown={(event) => { let next = null; if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % messages[language].frameworkStages.length; if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index - 1 + messages[language].frameworkStages.length) % messages[language].frameworkStages.length; if (event.key === "Home") next = 0; if (event.key === "End") next = messages[language].frameworkStages.length - 1; if (next !== null) { event.preventDefault(); setStage(next); event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus(); } }} key={STAGE_INDEX[index]}><span>0{index + 1}</span>{name}<span className="stage-arrow">↗</span></button>)}</div><div className="framework-detail" id="knowledge-stage-panel" role="tabpanel" aria-live="polite"><span className="section-kicker">{t("stage")} 0{stage + 1} / 08</span><span className="knowledge-type-badge knowledge-stage-type">{t("seasonalEducation")}</span><h3>{messages[language].frameworkStages[stage]}</h3><p>{messages[language].stageDescriptions[stage]} {stage === 2 ? `${t("selectedSeason")}: ${seasonName(activeRitu)}.` : ""}</p>
      <div className="seasonal-stage-copy" aria-label={`${seasonName(activeRitu)} · ${messages[language].frameworkStages[stage]}`}>
        {seasonalStage?.paragraphs?.map((paragraph, index) => <p className="seasonal-stage-paragraph" key={`${activeName}-${stage}-${index}`}>{paragraph}</p>)}
        {seasonalStage?.source && <div className="seasonal-stage-source"><span>{t("textualReference")}</span><a href={seasonalStage.source.url} target="_blank" rel="noreferrer">{seasonalStage.source.title} · {seasonalStage.source.reference}</a></div>}
        <p className="seasonal-stage-disclaimer">{t("educationDisclaimer")}</p>
      </div>
      {stage === 2 && <div className="stage-data"><b>{seasonName(activeRitu)}</b><p>{startDates(activeRitu)} · {t("calendarNote")}</p>{seasonalData?.status === "prototype_data_pending_source_validation" && <small>Backend prototype mapping: {seasonalData.ritu} · {seasonalData.status}. The configured midpoint calendar is used for current Ritu calculation.</small>}{seasonalError && <small>{t("seasonalUnavailable")}: {seasonalError}</small>}</div>}
      {stage === 7 && <div className="stage-data"><b>{calendar.sandhi ? t("sandhiActive") : t("sandhiInactive")}</b><p>{t("previousRitu")}: {seasonName(calendar.sandhi?.previous || currentRitu)} · {t("upcomingRitu")}: {seasonName(calendar.sandhi?.upcoming || calendar.upcoming)}</p>{calendar.sandhi && <small>{t("transitionDate")}: {formatCalendarDate(calendar.sandhi.date, dateLocale)} · {t("dayOfWindow")}: {calendar.sandhi.dayNumber}/14</small>}</div>}
      </div></div>
      {(knowledgeLoading || knowledgeError || stageRecords.length > 0) && <EvidenceRecords records={stageRecords} loading={knowledgeLoading} error={knowledgeError ? `${t("evidenceError")} ${knowledgeError}` : ""} t={t} sourceType={KNOWLEDGE_TYPE_LABELS[language].source}/>}
    </div></section>

    <EngravedDivider />
    <section className="section sandhi-section"><div className="sandhi-symbol">◌</div><div><span className="section-kicker">{t("sandhiSection")}</span><h2>{t("betweenSeasons")}<br/>{t("andNext")}</h2><p>{t("sandhiRule")}</p><span className="sandhi-status">{calendar.sandhi ? t("sandhiActive") : t("sandhiInactive")}</span><div className="sandhi-detail"><p>{t("previousRitu")}: <b>{seasonName(calendar.sandhi?.previous || currentRitu)}</b></p><p>{t("upcomingRitu")}: <b>{seasonName(calendar.sandhi?.upcoming || calendar.upcoming)}</b></p><p>{t("transitionDate")}: <b>{formatCalendarDate(calendar.sandhi?.date || calendar.upcomingTransition, dateLocale)}</b></p>{calendar.sandhi ? <p>{t("dayOfWindow")}: <b>{calendar.sandhi.dayNumber}/14</b></p> : <p>{calendar.daysUntilNextTransition} {t("daysToTransition")}</p>}<small>{formatCalendarDate(calendar.sandhi?.startsAt || new Date(calendar.upcomingTransition.getFullYear(), calendar.upcomingTransition.getMonth(), calendar.upcomingTransition.getDate() - 7), dateLocale)} — {formatCalendarDate(calendar.sandhi?.endsAtExclusive || new Date(calendar.upcomingTransition.getFullYear(), calendar.upcomingTransition.getMonth(), calendar.upcomingTransition.getDate() + 6), dateLocale)}</small></div></div><div className="timeline"><span>{t("previousRitu")}</span><i/><b>7 days</b><i className="timeline-active"/><b>7 days</b><i/><span>{t("upcomingRitu")}</span></div></section>

    <section className="wisdom-section" id="wisdom" aria-labelledby="wisdom-title">
      <div className="wisdom-inner">
        <div className="wisdom-heading">
          <span className="section-kicker">{wisdomCopy.context}</span>
          <h2 id="wisdom-title">{wisdomCopy.title}</h2>
        </div>
        <div className="wisdom-controls" aria-label={language === "हिंदी" ? "श्लोक नेविगेशन" : "Verse navigation"}>
          <button type="button" className="wisdom-slide-button" onClick={() => selectWisdomPassage(wisdomIndex - 1)} disabled={wisdomIndex === 0} aria-label={wisdomCopy.previous}>← <span>{wisdomCopy.previous}</span></button>
          <span className="wisdom-slide-count" aria-live="polite" aria-atomic="true">{wisdomCopy.slide(wisdomIndex + 1, WISDOM_PASSAGES.length)}</span>
          <button type="button" className="wisdom-slide-button" onClick={() => selectWisdomPassage(wisdomIndex + 1)} disabled={wisdomIndex === WISDOM_PASSAGES.length - 1} aria-label={wisdomCopy.next}><span>{wisdomCopy.next}</span> →</button>
        </div>
        <div className="wisdom-track" ref={wisdomTrackRef} onScroll={syncWisdomPassage} tabIndex={0} aria-label={language === "हिंदी" ? "आयुर्वेद के श्लोक, क्षैतिज रूप से स्क्रॉल करें" : "Ayurvedic verses, scroll horizontally"}>
          {WISDOM_PASSAGES.map((passage, index) => <article className="wisdom-card" key={passage.reference} aria-label={wisdomCopy.slide(index + 1, WISDOM_PASSAGES.length)}>
            <span className="wisdom-label">{language === "हिंदी" ? "मूल संस्कृत · मूल पाठ" : language === "Hinglish" ? "Mool Sanskrit · original text" : "Original Sanskrit"}</span>
            <blockquote lang="sa" className="wisdom-sanskrit">{passage.sanskrit}</blockquote>
            <p className="wisdom-transliteration" lang="sa-Latn">{passage.transliteration}</p>
            <div className="wisdom-meanings">
              <div><span className="wisdom-label">{wisdomCopy.englishLabel}</span><p>{passage.english}</p></div>
              <div><span className="wisdom-label">{wisdomCopy.hindiLabel}</span><p lang={language === "Hinglish" ? "hi-Latn" : "hi"}>{language === "Hinglish" ? "Yeh mool shloka ka saral Hindi bhavarth hai; yeh alag se pramanit classical translation nahi hai." : passage.hindi}</p></div>
            </div>
            <p className="wisdom-relevance">{passage.relevance(seasonName(activeRitu))}</p>
            <div className="wisdom-source">
              <div><span className="wisdom-review-status">{wisdomCopy.status}</span><p>Caraka Saṃhitā · Sūtrasthāna · Tasyāśitīya Adhyāya · {passage.reference}</p><small>{passage.sourceNote}</small><small>2020 New Edition · Translator/commentator: Nathani N. · DOI: 10.47468/CSNE.2020.e01.s01.008</small></div>
              <a href="https://www.carakasamhitaonline.com/index.php?title=Tasyashitiya_adhyaya" target="_blank" rel="noreferrer">{wisdomCopy.sourceLink} ↗</a>
            </div>
          </article>)}
        </div>
        <p className="wisdom-translation-note">English renderings are explanatory, not verbatim translations. These verses are educational material; the supplied review form states that approval must still be explicitly recorded in RITU-AI's evidence records.</p>
      </div>
    </section>

    <section className="section assistant-section"><div className="assistant-copy"><span className="section-kicker">06 — {t("chatSection")}</span><h2>{t("chatTitle")}<br/><em>{t("carefulAnswers")}</em></h2><p>{t("chatIntro")}</p></div><div className="chat-preview"><div className="chat-photo"><img src="/assets/images/botanical-rosemary.webp" alt="" loading="lazy"/><span>AYURPARAM · EDUCATIONAL ASSISTANT</span></div><div className="chat-head"><span className="chat-avatar">ऋ</span><span><b>AyurParam</b><small>{t("chatSection")}</small></span><button className="chat-clear" onClick={() => { setChatMessages([]); setChatError(""); setLastChatQuestion(""); }}>{t("clearChat")}</button></div><div className="chat-body" aria-live="polite">{chatMessages.length === 0 && <><span className="chat-note">EDUCATIONAL QUESTIONS</span>{CHAT_STARTERS[language].map((starter) => <button className="chat-starter" key={starter} onClick={() => void sendChat(starter)} disabled={chatLoading}>{starter}</button>)}</>}{chatMessages.map((message) => (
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
        rows={4}
        maxLength={2000}
      /><button disabled={chatLoading} aria-label={t("send")} type="submit">{chatLoading ? "…" : "↑"}</button></form></div><p className="safety-note">{t("chatSafety")}</p></section>

    <section className="about-section" id="about"><div className="about-top"><div><span className="section-kicker">{t("about")}</span><h2>{t("natureContext")}<br/><em>{t("evidenceGuide")}</em></h2></div><p>{t("aboutCopy")}</p></div><div className="flow" aria-label={t("aboutCopy")}><span>{t("localWeather")}</span><i>→</i><span>{t("seasonal")}</span><i>→</i><span>{t("approvedSources")}</span><i>→</i><span>{t("explain")}</span><i>→</i><span>{t("safety")}</span></div></section>
    <footer className="footer"><a className="brand" href="#home"><span className="brand-mark">ऋ</span><span><b>RITU<span className="brand-dash">—</span>AI</b><small>SEASONAL INTELLIGENCE</small></span></a><div className="footer-disclaimer">{t("footerDisclaimer")}<br/><a href="/assets/images/SOURCES.md">{t("photoCredits")} ↗</a></div><span className="footer-credit">Weather × seasonal knowledge</span></footer>
  </main>;
}
