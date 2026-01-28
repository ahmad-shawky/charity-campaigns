const { useEffect, useMemo, useRef, useState } = React;
const CampaignLogic = window.CampaignLogic || {};
const { formatAmount, cloneCampaigns, calculateProgress, getRemaining, getProgressPercent } = CampaignLogic;

if (!formatAmount || !cloneCampaigns || !calculateProgress) {
  throw new Error("Campaign logic helpers failed to load.");
}

const TEXT = {
  en: {
    title: "Children Cancer Fund",
    subtitle: "",
    logoName: "HungerStation",
    logoTagline: "City Impact Partners",
    liveCounter: "Live Counter",
    spotlight: "Children Cancer Relief",
    raised: "Raised",
    target: "Goal",
    remaining: "Remaining",
    progress: "Progress",
    live: "Live",
    demo: "Demo",
    statusLive: "Live",
    statusConnecting: "Connecting",
    statusReconnecting: "Reconnecting",
    statusOffline: "Offline",
    statusDemo: "Demo Mode",
    updated: "Updated",
    campaigns: "Campaigns",
    sponsors: "Sponsors",
    loading: "Loading campaigns...",
    testBoost: "Test boost",
    boost: "Boost",
    next: "Next",
    currencyFallback: "SAR",
    impactLine: "Every donation powers treatment, hope, and brighter futures for children.",
  },
  ar: {
    title: "صندوق سرطان الأطفال",
    subtitle: "",
    logoName: "HungerStation",
    logoTagline: "شركاء أثر المدينة",
    liveCounter: "العداد المباشر",
    spotlight: "دعم سرطان الأطفال",
    raised: "تم جمعه",
    target: "الهدف",
    remaining: "المتبقي",
    progress: "نسبة الإنجاز",
    live: "مباشر",
    demo: "تجريبي",
    statusLive: "مباشر",
    statusConnecting: "جار الاتصال",
    statusReconnecting: "إعادة الاتصال",
    statusOffline: "غير متصل",
    statusDemo: "وضع تجريبي",
    updated: "آخر تحديث",
    campaigns: "الحملات",
    sponsors: "الرعاة",
    loading: "جاري تحميل الحملات...",
    testBoost: "زيادة تجريبية",
    boost: "إضافة",
    next: "التالي",
    currencyFallback: "ر.س",
    impactLine: "كل تبرع يمنح الأطفال العلاج والأمل ومستقبلًا أفضل.",
  },
};

const TYPE_CONFIG = {
  food: {
    color: "#f6c86b",
    label: { en: "Food Relief", ar: "إغاثة غذائية" },
  },
  medical: {
    color: "#7ae3c5",
    label: { en: "Medical Aid", ar: "مساعدة طبية" },
  },
  education: {
    color: "#8fa9ff",
    label: { en: "Education", ar: "التعليم" },
  },
  shelter: {
    color: "#ef6f63",
    label: { en: "Shelter", ar: "مأوى" },
  },
};

const DEFAULT_TYPE = {
  color: "#f6c86b",
  label: { en: "Campaign", ar: "حملة" },
};

const SPONSORS = [
  { id: "horizon", short: "HB", name: { en: "Horizon Bank", ar: "بنك هورايزن" } },
  { id: "elevate", short: "EL", name: { en: "Elevate Health", ar: "إليفيت هيلث" } },
  { id: "nova", short: "NS", name: { en: "Nova Schools", ar: "مدارس نوفا" } },
  { id: "luma", short: "LC", name: { en: "Luma Cares", ar: "لوما كيرز" } },
  { id: "bright", short: "BM", name: { en: "Bright Mobility", ar: "برايت موبيليتي" } },
];

const MOCK_CAMPAIGNS = [
  {
    id: "food-001",
    type: "medical",
    target: 900000,
    raised: 584200,
    currency: "SAR",
    name: { en: "Children Cancer Care", ar: "علاج سرطان الأطفال" },
  },
  {
    id: "medical-002",
    type: "medical",
    target: 800000,
    raised: 463250,
    currency: "SAR",
    name: { en: "Critical Care Fund", ar: "صندوق الرعاية الحرجة" },
  },
  {
    id: "education-003",
    type: "education",
    target: 300000,
    raised: 214700,
    currency: "SAR",
    name: { en: "Books & Bright Futures", ar: "كتب ومستقبل مشرق" },
  },
  {
    id: "shelter-004",
    type: "shelter",
    target: 450000,
    raised: 291000,
    currency: "SAR",
    name: { en: "Children Cancer Fund", ar: "صندوق سرطان الأطفال" },
  },
];

const cloneMockCampaigns = () => cloneCampaigns(MOCK_CAMPAIGNS);

function useAnimatedNumber(value, duration = 1100) {
  const [display, setDisplay] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    if (previous.current === value) {
      return;
    }

    const startValue = previous.current;
    const delta = value - startValue;
    const startTime = performance.now();
    let rafId;

    const easeOut = (t) => 1 - Math.pow(1 - t, 3);

    const tick = (now) => {
      const elapsed = Math.min((now - startTime) / duration, 1);
      const eased = easeOut(elapsed);
      const nextValue = Math.round(startValue + delta * eased);
      setDisplay(nextValue);
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        previous.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  return display;
}

function usePulseDelta(value, duration = 900) {
  const [pulse, setPulse] = useState(false);
  const [delta, setDelta] = useState(0);
  const previous = useRef(value);

  useEffect(() => {
    const prior = previous.current;
    if (value !== prior) {
      if (value > prior) {
        setPulse(true);
        setDelta(value - prior);
        const timeout = setTimeout(() => {
          setPulse(false);
          setDelta(0);
        }, duration);
        previous.current = value;
        return () => clearTimeout(timeout);
      }
      setDelta(0);
      previous.current = value;
    }
  }, [value, duration]);

  return { pulse, delta };
}

function HeroCampaign({ campaign, lang }) {
  if (!campaign) {
    return null;
  }

  const typeInfo = TYPE_CONFIG[campaign.type] || DEFAULT_TYPE;
  const animatedValue = useAnimatedNumber(campaign.raised);
  const progress = calculateProgress(campaign.raised, campaign.target);
  const remaining = getRemaining(campaign.raised, campaign.target);
  const progressPercent = getProgressPercent(campaign.raised, campaign.target);
  const { pulse, delta } = usePulseDelta(campaign.raised);

  return (
    <section className="hero" style={{ "--accent": typeInfo.color }}>
      <div className="hero-info">
        <div className="hero-tags">
          <span className="hero-tag">{TEXT[lang].spotlight}</span>
          <span className="type-pill">{typeInfo.label[lang] || campaign.type}</span>
        </div>
        <h2 className="hero-title">{campaign.name?.[lang] || campaign.name?.en || campaign.id}</h2>
        <p className="hero-copy">{TEXT[lang].impactLine}</p>
      </div>

      <div className="hero-counter-wrap">
        <div className={`hero-counter ${pulse ? "pulse" : ""}`}>
          <div className="progress-ring" style={{ "--progress": progress }}>
            <div className="counter-inner">
              <span className="counter-label">{TEXT[lang].raised}</span>
              <span className="counter-value">
                {formatAmount(animatedValue, lang, campaign.currency, TEXT[lang].currencyFallback)}
              </span>
              {delta > 0 && (
                <span className="counter-delta">
                  +{formatAmount(delta, lang, campaign.currency, TEXT[lang].currencyFallback)}
                </span>
              )}
              <span className="counter-progress">{progressPercent}%</span>
            </div>
          </div>
        </div>

        <div className="hero-progress">
          <div className="hero-progress-track">
            <div className="hero-progress-fill" style={{ width: `${progress * 100}%` }}></div>
            <div className="hero-progress-labels">
              <span className="hero-progress-raised">
                {formatAmount(campaign.raised, lang, campaign.currency, TEXT[lang].currencyFallback)}
              </span>
              <span className="hero-progress-remaining">
                {formatAmount(remaining, lang, campaign.currency, TEXT[lang].currencyFallback)}
              </span>
            </div>
          </div>
          <div className="hero-progress-percent">{progressPercent}%</div>
        </div>
      </div>
    </section>
  );
}

function CampaignStrip({ campaigns, lang, featuredIndex, onSelect, selectable }) {
  return (
    <section className="campaign-strip">
      {campaigns.map((campaign, index) => {
        const typeInfo = TYPE_CONFIG[campaign.type] || DEFAULT_TYPE;
        const progress = calculateProgress(campaign.raised, campaign.target);
        const progressPercent = getProgressPercent(campaign.raised, campaign.target);
        return (
          <button
            key={campaign.id}
            className={`strip-card ${index === featuredIndex ? "active" : ""}`}
            onClick={() => onSelect(index)}
            style={{ "--accent": typeInfo.color }}
            disabled={!selectable}
          >
            <div className="strip-header">
              <span className="strip-type">{typeInfo.label[lang] || campaign.type}</span>
              <span className="strip-progress">{progressPercent}%</span>
            </div>
            <h3 className="strip-title">{campaign.name?.[lang] || campaign.name?.en || campaign.id}</h3>
            <div className="strip-values">
              <span className="strip-raised">
                {formatAmount(campaign.raised, lang, campaign.currency, TEXT[lang].currencyFallback)}
              </span>
              <span className="strip-target">
                / {formatAmount(campaign.target, lang, campaign.currency, TEXT[lang].currencyFallback)}
              </span>
            </div>
            <div className="strip-bar">
              <span style={{ width: `${progress * 100}%` }}></span>
            </div>
          </button>
        );
      })}
    </section>
  );
}

function DemoDock({ lang, boostAmount, onBoostAmountChange, onBoost, onNext }) {
  return (
    <div className="demo-dock">
      <span className="demo-label">{TEXT[lang].testBoost}</span>
      <div className="demo-row">
        <input
          type="number"
          min="100"
          value={boostAmount}
          onChange={(event) => onBoostAmountChange(event.target.value)}
        />
        <button onClick={onBoost}>{TEXT[lang].boost}</button>
      </div>
      <button className="demo-secondary" onClick={onNext}>
        {TEXT[lang].next}
      </button>
    </div>
  );
}

function App() {
  const config = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const langParam = params.get("lang");
    return {
      preferMock: params.get("demo") === "1" || params.get("mock") === "1",
      showControls: params.get("controls") === "1" || params.get("demo") === "1",
      autoBoost: params.get("auto") === "1",
      langLock: langParam === "ar" || langParam === "en" ? langParam : null,
    };
  }, []);

  const [lang, setLang] = useState(config.langLock || "en");
  const [useMock, setUseMock] = useState(config.preferMock);
  const [campaigns, setCampaigns] = useState(config.preferMock ? cloneMockCampaigns() : []);
  const [status, setStatus] = useState(config.preferMock ? "demo" : "connecting");
  const [lastUpdate, setLastUpdate] = useState(null);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [boostAmount, setBoostAmount] = useState(2500);

  const controlsEnabled = useMock || config.showControls;
  const allowLangToggle = !config.langLock && controlsEnabled;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => {
    if (campaigns.length && featuredIndex >= campaigns.length) {
      setFeaturedIndex(0);
    }
  }, [campaigns.length, featuredIndex]);

  useEffect(() => {
    return undefined;
  }, []);

  const loadCampaigns = async () => {
    const response = await fetch("/api/campaigns");
    if (!response.ok) {
      throw new Error("Failed to load campaigns");
    }
    const payload = await response.json();
    return payload.data || [];
  };

  useEffect(() => {
    if (useMock) {
      setCampaigns(cloneMockCampaigns());
      setStatus("demo");
      setLastUpdate(new Date());
      return;
    }

    let eventSource;
    let pollTimer;
    let active = true;

    const startPolling = () => {
      if (pollTimer) return;
      pollTimer = setInterval(() => {
        loadCampaigns()
          .then((data) => {
            setCampaigns(data);
            setLastUpdate(new Date());
            setStatus("live");
          })
          .catch(() => undefined);
      }, 6000);
    };

    const connect = () => {
      eventSource = new EventSource("/api/stream");
      eventSource.onopen = () => setStatus("live");
      eventSource.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === "campaigns") {
            setCampaigns(message.payload || []);
            setLastUpdate(new Date());
            setStatus("live");
          }
        } catch (error) {
          // ignore malformed events
        }
      };
      eventSource.onerror = () => {
        setStatus("reconnecting");
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
        startPolling();
        if (active) {
          setTimeout(connect, 5000);
        }
      };
    };

    loadCampaigns()
      .then((data) => {
        setCampaigns(data);
        setLastUpdate(new Date());
        setStatus("live");
      })
      .catch(() => {
        setCampaigns(cloneMockCampaigns());
        setStatus("offline");
        setUseMock(true);
      });

    connect();

    return () => {
      active = false;
      if (eventSource) {
        eventSource.close();
      }
      if (pollTimer) {
        clearInterval(pollTimer);
      }
    };
  }, [useMock]);

  useEffect(() => {
    if (!useMock || !config.autoBoost || campaigns.length === 0) {
      return;
    }
    const timer = setInterval(() => {
      const targetIndex = Math.floor(Math.random() * campaigns.length);
      const amount = Math.floor(800 + Math.random() * 5000);
      setCampaigns((prev) =>
        prev.map((campaign, index) =>
          index === targetIndex ? { ...campaign, raised: campaign.raised + amount } : campaign
        )
      );
      setLastUpdate(new Date());
    }, 4500);
    return () => clearInterval(timer);
  }, [useMock, config.autoBoost, campaigns.length]);

  const updateLocalCampaign = (id, amount) => {
    setCampaigns((prev) =>
      prev.map((campaign) =>
        campaign.id === id ? { ...campaign, raised: Math.max(campaign.raised + amount, 0) } : campaign
      )
    );
    setLastUpdate(new Date());
  };

  const handleBoost = async () => {
    const target = campaigns[featuredIndex];
    if (!target) return;
    const amount = Number(boostAmount) || 0;
    if (amount <= 0) return;

    if (useMock) {
      updateLocalCampaign(target.id, amount);
      return;
    }

    await fetch(`/api/campaigns/${target.id}/increment`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount }),
    });
  };

  const handleNext = () => {
    if (!campaigns.length) return;
    setFeaturedIndex((prev) => (prev + 1) % campaigns.length);
  };

  const statusLabel =
    status === "live"
      ? TEXT[lang].statusLive
      : status === "reconnecting"
        ? TEXT[lang].statusReconnecting
        : status === "offline"
          ? TEXT[lang].statusOffline
          : status === "demo"
            ? TEXT[lang].statusDemo
            : TEXT[lang].statusConnecting;

  const statusClass =
    status === "live" ? "" : status === "reconnecting" ? "warning" : status === "offline" ? "offline" : "warning";

  const featured = campaigns[featuredIndex];

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">
            <img className="logo-image" src="/assets/hungerstation-logo.svg" alt="HungerStation" />
            <div className="logo-text">
              <span className="logo-name">{TEXT[lang].logoName}</span>
              <span className="logo-tagline">{TEXT[lang].logoTagline}</span>
            </div>
          </div>
          <span className="brand-kicker">{TEXT[lang].liveCounter}</span>
        </div>
        <div className="topbar-actions">
          <div className="topbar-meta">
            <div className="live-pill">
              <span className={`live-dot ${statusClass}`}></span>
              <span>{statusLabel}</span>
              {lastUpdate && (
                <span className="live-time">
                  {TEXT[lang].updated} {lastUpdate.toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-US")}
                </span>
              )}
            </div>
            {allowLangToggle && (
              <div className="lang-toggle" role="group" aria-label="Language toggle">
                <button className={lang === "en" ? "active" : ""} onClick={() => setLang("en")}>
                  EN
                </button>
                <button className={lang === "ar" ? "active" : ""} onClick={() => setLang("ar")}>
                  العربية
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {featured ? (
        <HeroCampaign campaign={featured} lang={lang} />
      ) : (
        <div className="loading">{TEXT[lang].loading}</div>
      )}

      {campaigns.length > 0 && (
        <div className="strip-wrapper">
          <div className="strip-title-row">
            <span className="strip-heading">{TEXT[lang].campaigns}</span>
          </div>
          <CampaignStrip
            campaigns={campaigns}
            lang={lang}
            featuredIndex={featuredIndex}
            onSelect={(index) => setFeaturedIndex(index)}
            selectable={controlsEnabled}
          />
        </div>
      )}

      <footer className="screen-footer">
        <div className="footer-left">
          <span>{TEXT[lang].live}</span>
          <span className="divider"></span>
          <span>{TEXT[lang].spotlight}</span>
        </div>
        <div className="sponsor-line">
          <span className="sponsor-label">{TEXT[lang].sponsors}</span>
          <div className="sponsor-track">
            {SPONSORS.map((sponsor) => (
              <div key={sponsor.id} className="sponsor-badge">
                <span className="sponsor-mark">{sponsor.short}</span>
                <span className="sponsor-name">{sponsor.name?.[lang] || sponsor.name?.en}</span>
              </div>
            ))}
          </div>
        </div>
      </footer>

      {controlsEnabled && (
        <DemoDock
          lang={lang}
          boostAmount={boostAmount}
          onBoostAmountChange={setBoostAmount}
          onBoost={handleBoost}
          onNext={handleNext}
        />
      )}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
