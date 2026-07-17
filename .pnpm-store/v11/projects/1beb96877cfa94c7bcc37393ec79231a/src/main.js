import "./styles.css";

const API_URL = window.location.port === "5050" ? "/analyze/text" : "http://127.0.0.1:5050/analyze/text";

const categories = [
  ["all", "All"],
  ["data_sharing", "Sharing"],
  ["data_retention", "Retention"],
  ["data_location", "Location"],
  ["tracking_consent", "Tracking"],
  ["breach_notification", "Breaches"],
  ["user_rights", "Rights"],
  ["liability_arbitration", "Liability"],
];

const sampleText = `We may share your personal information with advertising partners and analytics providers to personalize content and measure campaign performance. We retain account data for as long as your account remains active and may keep backup copies for up to 24 months after deletion. Your information may be transferred to and processed in countries outside your residence. We use cookies and similar technologies for behavioral profiling, and some opt-outs require browser-specific settings. If a security incident affects your personal data, we will notify you when legally required. You may request access, correction, export, or deletion of your personal information through account settings. Any dispute must be resolved through binding arbitration, and you waive the right to participate in class actions.`;

const state = {
  view: 'home',
  analysis: null,
  activeCategory: "all",
  isLoading: false,
  darkMode: localStorage.theme === "dark" || (!("theme" in localStorage) && window.matchMedia("(prefers-color-scheme: dark)").matches),
};

const app = document.querySelector("#app");

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function countWords(value) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function formatCategory(category = "uncategorized") {
  return category.replaceAll("_", " ");
}

function riskCounts(clauses = []) {
  return clauses.reduce(
    (counts, clause) => {
      const risk = clause.risk_level || "low";
      counts[risk] = (counts[risk] || 0) + 1;
      return counts;
    },
    { high: 0, medium: 0, low: 0 }
  );
}

function riskClass(risk) {
  const styles = {
    high: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200",
    medium: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-200",
    low: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-200",
    muted: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  };
  return styles[risk] || styles.muted;
}

function leftBorderClass(risk) {
  return {
    high: "border-l-red-500",
    medium: "border-l-amber-500",
    low: "border-l-emerald-500",
  }[risk] || "border-l-slate-300 dark:border-l-slate-700";
}

function applyTheme() {
  document.documentElement.classList.toggle("dark", state.darkMode);
  localStorage.theme = state.darkMode ? "dark" : "light";
}

function renderShell() {
  app.innerHTML = `
    <main class="min-h-screen overflow-hidden bg-slate-100 text-slate-950 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <div class="pointer-events-none fixed inset-0 spatial-bg"></div>
      
      <!-- HOME VIEW -->
      <div id="homeView" class="relative mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center px-4 py-12 text-center transition-all duration-500">
        <div class="mb-8 flex justify-center">
            <div class="brand-cube scale-150">
              <span>PP</span>
            </div>
        </div>
        <h1 class="mb-6 text-5xl font-black tracking-tight text-slate-950 dark:text-white sm:text-7xl">
          Stop blindly agreeing to <span class="bg-gradient-to-r from-cyan-500 to-emerald-500 bg-clip-text text-transparent">Terms of Service</span>.
        </h1>
        <p class="mx-auto mb-10 max-w-2xl text-lg leading-relaxed text-slate-600 dark:text-slate-400 sm:text-xl">
          Companies hide data mining, restrictive arbitration clauses, and aggressive privacy practices in dense legal text. PolicyPilot extracts policies from URLs, PDFs, or raw text and uses AI to instantly highlight critical privacy and security risks.
        </p>
        <div class="flex gap-4">
          <button id="launchAppBtn" class="inline-flex h-14 items-center justify-center rounded-xl bg-slate-950 px-8 text-base font-black text-white shadow-depth transition hover:-translate-y-1 hover:shadow-2xl dark:bg-cyan-300 dark:text-slate-950">
            Start Analyzing
          </button>
        </div>
      </div>

      <!-- ANALYZER VIEW -->
      <div id="analyzerView" class="relative mx-auto hidden min-h-screen max-w-[1540px] flex-col px-4 py-4 transition-all duration-500 sm:px-6 lg:px-8">
        <header class="z-10 mb-5 flex items-center justify-between gap-4 rounded-xl border border-white/50 bg-white/60 px-4 py-3 shadow-spatial backdrop-blur-xl dark:border-slate-700/50 dark:bg-slate-900/40">
          <div class="flex min-w-0 items-center gap-3">
            <div id="homeLink" class="brand-cube cursor-pointer transition hover:scale-105">
              <span>PP</span>
            </div>
            <div class="min-w-0">
              <p class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Clause intelligence platform</p>
              <h1 class="truncate text-xl font-black tracking-tight text-slate-800 dark:text-slate-100">PolicyPilot</h1>
            </div>
          </div>

          <div class="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-black text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 md:flex">
            <span class="rounded-md bg-white px-3 py-2 shadow-sm dark:bg-slate-900">Security clauses</span>
            <span class="px-3 py-2">Privacy risk</span>
            <span class="px-3 py-2">Summary</span>
          </div>

          <button id="themeToggle" class="inline-flex h-11 items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 text-sm font-black text-slate-800 shadow-sm transition hover:-translate-y-0.5 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
            <span id="themeLabel">Dark</span>
            <span id="themeKnob" class="grid h-7 w-7 place-items-center rounded-md bg-slate-950 text-xs text-white dark:bg-cyan-300 dark:text-slate-950">D</span>
          </button>
        </header>

        <section class="grid flex-1 gap-5 lg:grid-cols-[440px_minmax(0,1fr)]">
          <aside class="spatial-stack">
            <div class="spatial-card relative z-10 flex h-full flex-col p-5">
              <div class="mb-5 flex items-start justify-between gap-4">
                <div>
                  <p class="text-xs font-black uppercase text-slate-500 dark:text-slate-400">New review</p>
                  <h2 class="mt-1 text-2xl font-black text-slate-950 dark:text-white">Analyze a policy</h2>
                </div>
                <div class="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-black text-cyan-800 dark:border-cyan-900/60 dark:bg-cyan-950/60 dark:text-cyan-200">Live API</div>
              </div>

              <label class="grid gap-2">
                <span class="text-sm font-black text-slate-800 dark:text-slate-200">Website or service name</span>
                <input id="siteName" class="product-input" placeholder="Example: softonic" autocomplete="off" />
              </label>

              <label class="mt-4 grid gap-2">
                <span class="text-sm font-black text-slate-800 dark:text-slate-200">Fetch from URL</span>
                <div class="flex gap-2">
                  <input id="termsUrl" class="product-input flex-1" placeholder="https://..." autocomplete="off" />
                  <button id="fetchUrlButton" class="tool-button px-4 text-slate-900 dark:text-slate-100">Fetch</button>
                </div>
              </label>

              <label class="mt-4 grid flex-1 gap-2">
                <div class="flex items-center justify-between gap-3">
                  <span class="text-sm font-black text-slate-800 dark:text-slate-200">Terms or privacy policy</span>
                  <span id="wordCount" class="rounded-md bg-slate-100 px-2 py-1 text-xs font-black text-slate-500 dark:bg-slate-950 dark:text-slate-400">0 words</span>
                </div>
                <textarea id="termsText" class="product-textarea scrollbar-soft" placeholder="Paste terms, privacy policy, or security text here..."></textarea>
              </label>

              <div class="mt-4 grid grid-cols-3 gap-2">
                <label for="fileInput" class="tool-button cursor-pointer text-center">Import file</label>
                <input id="fileInput" class="hidden" type="file" accept=".txt,text/plain,.pdf,application/pdf" />
                <button id="sampleButton" class="tool-button">Sample</button>
                <button id="clearButton" class="tool-button">Clear</button>
              </div>

              <button id="analyzeButton" class="mt-4 inline-flex h-13 items-center justify-center gap-3 rounded-xl bg-slate-950 px-5 text-sm font-black text-white shadow-depth transition hover:-translate-y-1 disabled:cursor-wait disabled:opacity-70 dark:bg-cyan-300 dark:text-slate-950">
                <span id="analyzePulse" class="h-2.5 w-2.5 rounded-full bg-emerald-300"></span>
                <span id="analyzeLabel">Analyze terms</span>
              </button>
              <p id="statusText" class="mt-3 min-h-5 text-sm text-slate-500 dark:text-slate-400"></p>
            </div>
          </aside>

          <section class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
            <div class="spatial-card overflow-hidden">
              <div class="relative border-b border-slate-200 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <div class="absolute right-6 top-6 hidden h-28 w-28 rounded-full border border-cyan-200 bg-cyan-100/60 blur-2xl dark:border-cyan-700 dark:bg-cyan-500/20 md:block"></div>
                <div class="relative flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p class="text-xs font-black uppercase text-cyan-700 dark:text-cyan-300">Risk workspace</p>
                    <h2 id="resultsTitle" class="mt-1 text-3xl font-black tracking-normal text-slate-950 dark:text-white">Awaiting document</h2>
                    <p id="resultsSubtitle" class="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Paste a policy to generate a clause map, user-friendly summary, and risk posture.</p>
                  </div>
                  <span id="overallRisk" class="rounded-xl border px-4 py-2 text-sm font-black capitalize ${riskClass("muted")}">Waiting</span>
                </div>
              </div>

              <div class="grid gap-4 border-b border-slate-200 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-950/50 lg:grid-cols-[1.2fr_0.8fr]">
                <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <p class="text-sm font-black text-slate-800 dark:text-slate-200">Executive summary</p>
                  <p id="summaryText" class="mt-3 text-sm leading-7 text-slate-700 dark:text-slate-300">No review has been run yet. The summary will translate dense legal language into plain security and privacy implications.</p>
                </section>

                <section class="grid grid-cols-3 gap-3">
                  <div class="metric-card">
                    <span class="text-red-600 dark:text-red-300">High</span>
                    <strong id="highCount">0</strong>
                  </div>
                  <div class="metric-card">
                    <span class="text-amber-600 dark:text-amber-300">Medium</span>
                    <strong id="mediumCount">0</strong>
                  </div>
                  <div class="metric-card">
                    <span class="text-emerald-600 dark:text-emerald-300">Low</span>
                    <strong id="lowCount">0</strong>
                  </div>
                </section>
              </div>

              <div id="categoryTabs" class="scrollbar-soft flex gap-2 overflow-x-auto border-b border-slate-200 p-4 dark:border-slate-800"></div>
              <div id="clauseList" class="scrollbar-soft grid max-h-[520px] gap-4 overflow-auto p-5"></div>
            </div>

            <aside class="grid content-start gap-5">
              <section class="spatial-card p-5">
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <p class="text-xs font-black uppercase text-slate-500 dark:text-slate-400">Posture</p>
                    <h3 class="mt-1 text-lg font-black text-slate-950 dark:text-white">Risk terrain</h3>
                  </div>
                  <div id="terrainBadge" class="rounded-lg border px-3 py-2 text-xs font-black ${riskClass("muted")}">Idle</div>
                </div>
                <div class="mt-5 grid gap-4" id="riskBars"></div>
              </section>

              <section class="spatial-card p-5">
                <p class="text-xs font-black uppercase text-slate-500 dark:text-slate-400">Coverage</p>
                <h3 class="mt-1 text-lg font-black text-slate-950 dark:text-white">Review modules</h3>
                <div class="mt-4 grid gap-2 text-sm font-bold text-slate-600 dark:text-slate-400">
                  <div class="module-row"><span></span>Data sharing</div>
                  <div class="module-row"><span></span>Retention and deletion</div>
                  <div class="module-row"><span></span>Cross-border processing</div>
                  <div class="module-row"><span></span>Tracking and consent</div>
                  <div class="module-row"><span></span>Breach notices</div>
                  <div class="module-row"><span></span>User rights</div>
                  <div class="module-row"><span></span>Liability and arbitration</div>
                </div>
              </section>
            </aside>
          </section>
        </section>
      </div>
    </main>
  `;
}

function renderCategories() {
  const categoryTabs = document.querySelector("#categoryTabs");
  categoryTabs.innerHTML = categories
    .map(([id, label]) => {
      const active = state.activeCategory === id;
      return `
        <button data-category="${id}" class="categoryButton h-10 shrink-0 rounded-lg border px-4 text-sm font-black transition ${
          active
            ? "border-slate-950 bg-slate-950 text-white shadow-depth dark:border-cyan-300 dark:bg-cyan-300 dark:text-slate-950"
            : "border-slate-200 bg-white text-slate-600 hover:-translate-y-0.5 hover:border-cyan-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
        }">${label}</button>
      `;
    })
    .join("");

  document.querySelectorAll(".categoryButton").forEach((button) => {
    button.addEventListener("click", () => {
      state.activeCategory = button.dataset.category;
      renderDynamic();
    });
  });
}

function renderRiskBars() {
  const clauses = state.analysis?.clauses || [];
  const counts = riskCounts(clauses);
  const items = [
    ["High", counts.high, "bg-red-500"],
    ["Medium", counts.medium, "bg-amber-500"],
    ["Low", counts.low, "bg-emerald-500"],
  ];

  document.querySelector("#riskBars").innerHTML = items
    .map(([label, value, color]) => {
      const width = clauses.length ? Math.max(8, (value / clauses.length) * 100) : 0;
      return `
        <div>
          <div class="mb-2 flex justify-between text-sm font-black text-slate-700 dark:text-slate-300">
            <span>${label}</span>
            <span>${value}</span>
          </div>
          <div class="h-3 rounded-full bg-slate-200 p-0.5 dark:bg-slate-800">
            <div class="h-2 rounded-full ${color}" style="width:${width}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderClauses() {
  const clauseList = document.querySelector("#clauseList");

  if (!state.analysis) {
    clauseList.innerHTML = `
      <div class="grid min-h-[360px] place-items-center rounded-xl border border-dashed border-slate-300 bg-white/70 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
        <div>
          <div class="mx-auto grid h-16 w-16 place-items-center rounded-xl border border-cyan-200 bg-cyan-50 text-xl font-black text-cyan-800 shadow-depth dark:border-cyan-900 dark:bg-cyan-950 dark:text-cyan-200">AI</div>
          <h3 class="mt-5 text-xl font-black text-slate-950 dark:text-white">No document analyzed yet</h3>
          <p class="mt-2 max-w-md text-sm leading-6 text-slate-600 dark:text-slate-400">The workspace will populate with extracted clauses, explanations, and filterable privacy risk signals.</p>
        </div>
      </div>
    `;
    return;
  }

  const clauses = state.analysis.clauses || [];
  const filtered = state.activeCategory === "all" ? clauses : clauses.filter((clause) => clause.category === state.activeCategory);

  if (!filtered.length) {
    clauseList.innerHTML = `
      <div class="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 class="text-lg font-black">No clauses in this module</h3>
        <p class="mt-2 text-sm text-slate-600 dark:text-slate-400">Switch modules to inspect the rest of the review.</p>
      </div>
    `;
    return;
  }

  clauseList.innerHTML = filtered
    .map((clause) => {
      const risk = clause.risk_level || "low";
      return `
        <article class="group rounded-xl border border-l-4 border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-depth dark:border-slate-800 dark:bg-slate-900 ${leftBorderClass(risk)}">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p class="text-xs font-black uppercase text-slate-500 dark:text-slate-400">Detected clause</p>
              <h3 class="mt-1 text-lg font-black capitalize text-slate-950 dark:text-white">${escapeHtml(formatCategory(clause.category))}</h3>
            </div>
            <span class="rounded-lg border px-3 py-1.5 text-sm font-black capitalize ${riskClass(risk)}">${escapeHtml(risk)} risk</span>
          </div>
          <blockquote class="mt-4 rounded-xl bg-slate-100 p-4 text-sm leading-6 text-slate-700 dark:bg-slate-950 dark:text-slate-300">${escapeHtml(clause.original_text || "No original text returned.")}</blockquote>
          <p class="mt-4 text-sm leading-6 text-slate-700 dark:text-slate-300">${escapeHtml(clause.explanation || "No explanation returned.")}</p>
        </article>
      `;
    })
    .join("");
}

function setStatus(message, type = "normal") {
  const status = document.querySelector("#statusText");
  status.textContent = message;
  status.className = `mt-3 min-h-5 text-sm ${type === "error" ? "text-red-600 dark:text-red-300" : "text-slate-500 dark:text-slate-400"}`;
}

function updateWordCount() {
  const termsText = document.querySelector("#termsText");
  const words = countWords(termsText.value);
  document.querySelector("#wordCount").textContent = `${words.toLocaleString()} ${words === 1 ? "word" : "words"}`;
}

function renderDynamic() {
  applyTheme();

  const homeView = document.querySelector("#homeView");
  const analyzerView = document.querySelector("#analyzerView");
  
  if (state.view === "home") {
    homeView.classList.remove("hidden");
    homeView.classList.add("flex");
    analyzerView.classList.add("hidden");
    analyzerView.classList.remove("flex");
  } else {
    homeView.classList.add("hidden");
    homeView.classList.remove("flex");
    analyzerView.classList.remove("hidden");
    analyzerView.classList.add("flex");
  }

  const siteName = document.querySelector("#siteName")?.value.trim() || "Terms document";
  const clauses = state.analysis?.clauses || [];
  const counts = riskCounts(clauses);
  const risk = state.analysis?.overall_risk || "muted";

  document.querySelector("#themeLabel").textContent = state.darkMode ? "Light" : "Dark";
  document.querySelector("#themeKnob").textContent = state.darkMode ? "L" : "D";
  document.querySelector("#resultsTitle").textContent = state.analysis ? `${siteName} review` : "Awaiting document";
  document.querySelector("#resultsSubtitle").textContent = state.analysis
    ? `${clauses.length} privacy and security clause${clauses.length === 1 ? "" : "s"} detected across the review modules.`
    : "Paste a policy to generate a clause map, user-friendly summary, and risk posture.";
  document.querySelector("#summaryText").textContent =
    state.analysis?.summary || "No review has been run yet. The summary will translate dense legal language into plain security and privacy implications.";
  document.querySelector("#highCount").textContent = counts.high;
  document.querySelector("#mediumCount").textContent = counts.medium;
  document.querySelector("#lowCount").textContent = counts.low;

  const overallRisk = document.querySelector("#overallRisk");
  overallRisk.className = `rounded-xl border px-4 py-2 text-sm font-black capitalize ${riskClass(risk)}`;
  overallRisk.textContent = risk === "muted" ? "Waiting" : `${risk} risk`;

  const terrainBadge = document.querySelector("#terrainBadge");
  terrainBadge.className = `rounded-lg border px-3 py-2 text-xs font-black capitalize ${riskClass(risk)}`;
  terrainBadge.textContent = risk === "muted" ? "Idle" : risk;

  document.querySelector("#analyzeButton").disabled = state.isLoading;
  document.querySelector("#analyzeLabel").textContent = state.isLoading ? "Analyzing..." : "Analyze terms";
  document.querySelector("#analyzePulse").className = `h-2.5 w-2.5 rounded-full ${state.isLoading ? "animate-pulse bg-amber-300" : "bg-emerald-300"}`;

  renderCategories();
  renderRiskBars();
  renderClauses();
}

function bindEvents() {
  document.querySelector("#launchAppBtn").addEventListener("click", () => {
    state.view = "analyzer";
    renderDynamic();
  });

  document.querySelector("#homeLink").addEventListener("click", () => {
    state.view = "home";
    renderDynamic();
  });

  document.querySelector("#themeToggle").addEventListener("click", () => {
    state.darkMode = !state.darkMode;
    renderDynamic();
  });

  document.querySelector("#siteName").addEventListener("input", renderDynamic);
  document.querySelector("#termsText").addEventListener("input", () => {
    updateWordCount();
    setStatus("");
  });

  document.querySelector("#fetchUrlButton").addEventListener("click", async () => {
    const url = document.querySelector("#termsUrl").value.trim();
    if (!url) {
      setStatus("Please enter a URL first.", "error");
      return;
    }
    state.isLoading = true;
    renderDynamic();
    setStatus("Fetching terms from URL...");
    try {
      const response = await fetch(window.location.port === "5050" ? "/extract/url" : "http://127.0.0.1:5050/extract/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (!response.ok) throw new Error("Failed to fetch URL");
      const data = await response.json();
      document.querySelector("#termsText").value = data.text;
      updateWordCount();
      setStatus("URL text extracted. Analyzing...");
      analyzeTerms();
    } catch (error) {
      setStatus("Could not extract text from URL.", "error");
      state.isLoading = false;
      renderDynamic();
    }
  });

  document.querySelector("#fileInput").addEventListener("change", async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      state.isLoading = true;
      renderDynamic();
      setStatus("Extracting text from PDF...");
      try {
        const formData = new FormData();
        formData.append("file", file);
        const response = await fetch(window.location.port === "5050" ? "/extract/pdf" : "http://127.0.0.1:5050/extract/pdf", {
          method: "POST",
          body: formData,
        });
        if (!response.ok) throw new Error("Failed to extract PDF");
        const data = await response.json();
        document.querySelector("#termsText").value = data.text;
        updateWordCount();
        setStatus("PDF extracted. Analyzing...");
        analyzeTerms();
      } catch (error) {
        setStatus("Could not extract text from PDF.", "error");
        state.isLoading = false;
        renderDynamic();
      }
    } else {
      document.querySelector("#termsText").value = await file.text();
      updateWordCount();
      setStatus(`Imported ${file.name}. Analyzing...`);
      analyzeTerms();
    }
    event.target.value = "";
  });

  document.querySelector("#sampleButton").addEventListener("click", () => {
    const siteName = document.querySelector("#siteName");
    const termsText = document.querySelector("#termsText");
    if (!siteName.value) siteName.value = "sample-service.com";
    termsText.value = sampleText;
    updateWordCount();
    setStatus("Sample text loaded.");
    renderDynamic();
  });

  document.querySelector("#clearButton").addEventListener("click", () => {
    document.querySelector("#termsText").value = "";
    state.analysis = null;
    state.activeCategory = "all";
    updateWordCount();
    setStatus("");
    renderDynamic();
  });

  document.querySelector("#analyzeButton").addEventListener("click", analyzeTerms);
}

async function analyzeTerms() {
  const text = document.querySelector("#termsText").value.trim();
  if (!text) {
    setStatus("Paste terms or import a text file before analyzing.", "error");
    return;
  }

  state.isLoading = true;
  renderDynamic();
  setStatus("Reviewing privacy and security clauses...");

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });

    if (!response.ok) {
      throw new Error(`Analysis failed with status ${response.status}`);
    }

    state.analysis = await response.json();
    state.activeCategory = "all";
    setStatus("Analysis complete.");
  } catch (error) {
    console.error(error);
    setStatus("Could not analyze the text. Make sure the backend is running on port 5050.", "error");
  } finally {
    state.isLoading = false;
    renderDynamic();
  }
}

renderShell();
bindEvents();
renderDynamic();
