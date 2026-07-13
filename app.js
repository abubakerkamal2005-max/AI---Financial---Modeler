/**
 * Main Application Controller - Event Coordinator and Renderer
 */

// Application State
const State = {
  historical: null,        // Parsed historical dataset
  assumptions: null,       // Base model assumptions
  whatIfModifiers: {       // Modifiers applied on the What-If simulation
    revenueGrowth: 0,
    cogsRatio: 0,
    opexRatio: 0,
    taxRate: 0,
    inflationRate: 0,
    marketingGrowth: 0
  },
  forecastPeriodType: 'monthly', // monthly, quarterly, yearly
  forecastHorizon: 24,           // months
  activeStatement: 'income',     // income, balance, cashflow
  activeCalculator: 'roi',       // roi, npv, CAGR, dcf, etc.
  activeTab: 'page-empty-state',
  charts: {}                     // References to Chart.js instances
};

// Formatting Helper functions
const formatCurrency = (val) => {
  if (val === null || val === undefined || isNaN(val)) return '-';
  const abs = Math.abs(val);
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(abs);
  return val < 0 ? `(${formatted})` : formatted;
};

const formatPercent = (val) => {
  if (val === null || val === undefined || isNaN(val)) return '-';
  return `${val.toFixed(1)}%`;
};

const formatNumber = (val) => {
  if (val === null || val === undefined || isNaN(val)) return '-';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(val);
};

// Toast Notifications Helper
function showNotification(message, type = 'info', duration = 5000) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  let icon = 'bx-info-circle';
  if (type === 'success') icon = 'bx-check-circle';
  if (type === 'error') icon = 'bx-x-circle';
  if (type === 'warning') icon = 'bx-error-circle';

  toast.innerHTML = `
    <i class="bx ${icon} toast-icon" style="color: var(--color-${type === 'info' ? 'primary' : type})"></i>
    <div class="toast-message">${message}</div>
    <button class="toast-close"><i class="bx bx-x"></i></button>
  `;

  container.appendChild(toast);

  const closeBtn = toast.querySelector('.toast-close');
  const dismissToast = () => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-20px) scale(0.95)';
    setTimeout(() => {
      if (toast.parentNode) {
        container.removeChild(toast);
      }
    }, 300);
  };

  closeBtn.addEventListener('click', dismissToast);

  if (duration > 0) {
    setTimeout(dismissToast, duration);
  }
}

// Document Load Init
document.addEventListener('DOMContentLoaded', () => {
  setupNavigation();
  setupUploadHandlers();
  setupControlListeners();
  setupCalculatorListeners();
  renderCalculatorWorkspace(); // Pre-render initial calculator
});

/**
 * Handle Tab Navigation
 */
function setupNavigation() {
  const menuLinks = document.querySelectorAll('.menu-link');
  menuLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      
      const targetPageId = link.getAttribute('data-target');
      
      // Prevent navigation if no data is loaded (except Calculators and Empty State)
      if (!State.historical && targetPageId !== 'page-calculators' && targetPageId !== 'page-empty-state') {
        showNotification("Please upload a file or load sample data to unlock this workspace.", "warning");
        return;
      }

      // Deactivate all links & pages
      menuLinks.forEach(l => l.classList.remove('active'));
      document.querySelectorAll('.page-container').forEach(p => p.classList.remove('active'));

      // Activate clicked
      link.classList.add('active');
      const targetPage = document.getElementById(targetPageId);
      targetPage.classList.add('active');
      State.activeTab = targetPageId;

      // Update Nav title
      document.getElementById('active-tab-title').textContent = link.textContent.trim();

      // Trigger redraws if necessary
      triggerTabSpecificRender(targetPageId);
    });
  });
}

/**
 * Set up File uploads and Sample load buttons
 */
function setupUploadHandlers() {
  const btnTrigger = document.getElementById('btn-trigger-upload');
  const fileInput = document.getElementById('file-uploader');
  const dropZone = document.getElementById('drop-zone');

  // Trigger file dialog
  btnTrigger.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('click', () => fileInput.click());

  // Drag over effects
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleFileUpload(e.target.files[0]);
    }
  });

  // Load sample profiles
  document.getElementById('btn-load-saas').addEventListener('click', () => {
    try {
      const parsed = parseFinancialDataset(SAMPLE_SAAS_DATA);
      loadDataset(parsed, "Sample SaaS Profile");
      showNotification("SaaS subscription profile loaded successfully!", "success");
    } catch (err) {
      showNotification("Failed parsing sample data: " + err.message, "error");
    }
  });

  document.getElementById('btn-load-retail').addEventListener('click', () => {
    try {
      const retailRaw = generateSampleRetailData();
      const parsed = parseFinancialDataset(retailRaw);
      loadDataset(parsed, "Sample Retail Profile");
      showNotification("Retail product profile loaded successfully!", "success");
    } catch (err) {
      showNotification("Failed parsing sample data: " + err.message, "error");
    }
  });
}

/**
 * Set up toggles (periods, horizons, statements)
 */
function setupControlListeners() {
  // Period toggles (monthly, quarterly, yearly)
  document.querySelectorAll('button[data-period]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('button[data-period]').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      State.forecastPeriodType = e.target.getAttribute('data-period');
      recalculateAndRedraw();
    });
  });

  // Horizon toggles (12M, 24M, 36M, 60M)
  document.querySelectorAll('button[data-horizon]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('button[data-horizon]').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      State.forecastHorizon = parseInt(e.target.getAttribute('data-horizon'));
      recalculateAndRedraw();
    });
  });

  // Statement toggles
  document.querySelectorAll('button[data-statement]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('button[data-statement]').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      State.activeStatement = e.target.getAttribute('data-statement');
      renderStatementsTab();
    });
  });
}

/**
 * Read uploaded CSV or Excel files
 */
function handleFileUpload(file) {
  const extension = file.name.split('.').pop().toLowerCase();
  
  if (extension === 'csv') {
    Papa.parse(file, {
      skipEmptyLines: true,
      complete: (results) => {
        try {
          const parsed = parseFinancialDataset(results.data);
          loadDataset(parsed, file.name);
          showNotification(`Successfully processed ${file.name}!`, "success");
        } catch (err) {
          showNotification(`Analysis Error: ${err.message}`, "error");
        }
      },
      error: (err) => showNotification(`CSV Read Error: ${err.message}`, "error")
    });
  } else if (extension === 'xlsx' || extension === 'xls') {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
        const parsed = parseFinancialDataset(rows);
        loadDataset(parsed, file.name);
        showNotification(`Successfully processed ${file.name}!`, "success");
      } catch (err) {
        showNotification(`Excel Read Error: ${err.message}`, "error");
      }
    };
    reader.readAsArrayBuffer(file);
  } else {
    showNotification("Unsupported file type. Please upload a .csv, .xls, or .xlsx file.", "warning");
  }
}

/**
 * Loads standard structured dataset into application state
 */
function loadDataset(parsedData, label) {
  State.historical = parsedData;
  State.assumptions = generateDefaultAssumptions(parsedData);
  
  // Reset What-If offsets
  Object.keys(State.whatIfModifiers).forEach(k => State.whatIfModifiers[k] = 0);

  // Update Status in navigation header
  const statusDot = document.getElementById('data-status-dot');
  const statusText = document.getElementById('data-status-text');
  statusDot.classList.add('active');
  statusText.textContent = `${label} (${parsedData.dataType})`;

  // Switch to Overview Tab
  document.getElementById('page-empty-state').classList.remove('active');
  document.getElementById('page-overview').classList.add('active');
  
  const menuLinks = document.querySelectorAll('.menu-link');
  menuLinks.forEach(l => {
    l.classList.remove('active');
    if (l.getAttribute('data-target') === 'page-overview') {
      l.classList.add('active');
    }
  });

  document.getElementById('active-tab-title').textContent = "Executive Overview";
  State.activeTab = 'page-overview';

  recalculateAndRedraw();
}

/**
 * Master recalculate trigger
 */
function recalculateAndRedraw() {
  if (!State.historical) return;

  // Run Calculations
  const projections = runModelProjections(
    State.historical, 
    State.assumptions, 
    {}, 
    State.forecastPeriodType, 
    State.forecastHorizon
  );
  
  const kpis = calculateKPIs(State.historical, projections, State.forecastPeriodType);
  const insights = generateAIInsights(State.historical, projections, kpis);
  const recommendations = generateAIRecommendations(State.historical, projections, kpis);
  
  // Save computed variables in temporal fields
  State.currentProjections = projections;
  State.currentKPIs = kpis;
  State.currentInsights = insights;
  State.currentRecommendations = recommendations;

  // Trigger draw depending on active tab
  triggerTabSpecificRender(State.activeTab);
}

/**
 * Handle individual Tab Renders
 */
function triggerTabSpecificRender(tabId) {
  if (!State.historical) return;
  
  switch(tabId) {
    case 'page-overview':
      renderOverviewTab();
      break;
    case 'page-assumptions':
      renderAssumptionsTab();
      break;
    case 'page-forecasts':
      renderForecastsTab();
      break;
    case 'page-statements':
      renderStatementsTab();
      break;
    case 'page-kpis':
      renderKPIsTab();
      break;
    case 'page-scenarios':
      renderScenariosTab();
      break;
    case 'page-whatif':
      renderWhatIfTab();
      break;
    case 'page-insights':
      renderInsightsTab();
      break;
  }
}

/**
 * Clean up existing Chart JS context
 */
function cleanChart(chartName) {
  if (State.charts[chartName]) {
    State.charts[chartName].destroy();
    State.charts[chartName] = null;
  }
}

/**
 * Render overview layout
 */
function renderOverviewTab() {
  const hist = State.historical;
  const proj = State.currentProjections;
  const kpis = State.currentKPIs;
  
  const hLen = hist.periods.length;
  const pLen = proj.periods.length;

  // KPI Grid
  const kpiGrid = document.getElementById('overview-kpi-grid');
  
  const currentRev = proj.metrics.revenue[0];
  const prevRev = hist.metrics.revenue[hLen - 1];
  const revGrowth = prevRev > 0 ? ((currentRev - prevRev) / prevRev) * 100 : 0;
  
  const currentCogs = proj.metrics.cogs[0];
  const currentProfit = currentRev - currentCogs - proj.metrics.opex[0];
  const profitMargin = currentRev > 0 ? (currentProfit / currentRev) * 100 : 0;

  kpiGrid.innerHTML = `
    <div class="kpi-card kpi-revenue">
      <div class="kpi-title">Projected Revenue (T+1)</div>
      <div class="kpi-value">${formatCurrency(currentRev)}</div>
      <div class="kpi-trend ${revGrowth >= 0 ? 'trend-up' : 'trend-down'}">
        <i class="bx ${revGrowth >= 0 ? 'bx-trending-up' : 'bx-trending-down'}"></i>
        <span>${formatPercent(revGrowth)} growth</span>
      </div>
    </div>
    <div class="kpi-card kpi-profit">
      <div class="kpi-title">Projected Net Income (T+1)</div>
      <div class="kpi-value">${formatCurrency(currentProfit)}</div>
      <div class="kpi-trend ${currentProfit >= 0 ? 'trend-up' : 'trend-down'}">
        <span>${profitMargin >= 0 ? 'Positive Margin' : 'Net Cash Burn'}</span>
      </div>
    </div>
    <div class="kpi-card kpi-margin">
      <div class="kpi-title">Target Gross Margin</div>
      <div class="kpi-value">${formatPercent(100 - State.assumptions.cogsRatio)}</div>
      <div class="kpi-trend trend-flat">
        <span>Based on model assumptions</span>
      </div>
    </div>
    <div class="kpi-card kpi-efficiency">
      <div class="kpi-title">NPV of Projections</div>
      <div class="kpi-value">${formatCurrency(kpis.npv)}</div>
      <div class="kpi-trend trend-up">
        <span>Discounted at ${State.assumptions.wacc}% WACC</span>
      </div>
    </div>
  `;

  // Model driver text
  const driverDiv = document.getElementById('overview-driver-insight');
  driverDiv.innerHTML = `
    <div class="insight-card" style="margin-bottom: 0;">
      <div class="insight-card-header">
        <span class="insight-badge">Drivers</span>
        <div class="insight-title">Model Overview Commentary</div>
      </div>
      <div class="insight-text">
        <p style="margin-bottom: 12px;">${State.currentInsights.revenueDrivers}</p>
        <p>${State.currentInsights.liquidityInsight}</p>
      </div>
    </div>
  `;

  // Draw overview historical + forecast revenue chart
  cleanChart('overview');
  
  const ctx = document.getElementById('overview-chart').getContext('2d');
  
  // Slice last 6 months historical and first 6 months projections
  const histSlice = hist.periods.slice(Math.max(0, hLen - 6));
  const histRevSlice = hist.metrics.revenue.slice(Math.max(0, hLen - 6));
  
  const projSlice = proj.periods.slice(0, 6);
  const projRevSlice = proj.metrics.revenue.slice(0, 6);

  const labels = [...histSlice.map(d => `${d} (Hist)`), ...projSlice.map(d => `${d} (Proj)`)];
  const dataset = [...histRevSlice, ...projRevSlice];

  State.charts.overview = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Revenue',
        data: dataset,
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        borderWidth: 2,
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: {
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: '#94a3b8' }
        },
        x: {
          grid: { display: false },
          ticks: { color: '#94a3b8' }
        }
      }
    }
  });

  // Table summary
  const table = document.getElementById('overview-table');
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');

  thead.innerHTML = `
    <tr>
      <th>Financial Account</th>
      <th class="text-right">Hist Average</th>
      <th class="text-right">Last Hist</th>
      <th class="text-right">Projected (Avg)</th>
    </tr>
  `;

  const getAvg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;

  tbody.innerHTML = `
    <tr>
      <td>Gross Revenue</td>
      <td class="text-right">${formatCurrency(getAvg(hist.metrics.revenue))}</td>
      <td class="text-right">${formatCurrency(hist.metrics.revenue[hLen - 1])}</td>
      <td class="text-right">${formatCurrency(getAvg(proj.metrics.revenue))}</td>
    </tr>
    <tr>
      <td>Cost of Goods Sold (COGS)</td>
      <td class="text-right">${formatCurrency(getAvg(hist.metrics.cogs))}</td>
      <td class="text-right">${formatCurrency(hist.metrics.cogs[hLen - 1])}</td>
      <td class="text-right">${formatCurrency(getAvg(proj.metrics.cogs))}</td>
    </tr>
    <tr>
      <td>Operating Expenses (OpEx)</td>
      <td class="text-right">${formatCurrency(getAvg(hist.metrics.opex))}</td>
      <td class="text-right">${formatCurrency(hist.metrics.opex[hLen - 1])}</td>
      <td class="text-right">${formatCurrency(getAvg(proj.metrics.opex))}</td>
    </tr>
    <tr class="table-total-row">
      <td>Net Operating Income</td>
      <td class="text-right">${formatCurrency(getAvg(hist.metrics.profit))}</td>
      <td class="text-right">${formatCurrency(hist.metrics.profit[hLen - 1])}</td>
      <td class="text-right">${formatCurrency(getAvg(proj.metrics.profit))}</td>
    </tr>
  `;
}

/**
 * Render editable assumptions grid
 */
function renderAssumptionsTab() {
  const container = document.getElementById('assumptions-inputs-container');
  const a = State.assumptions;

  const groups = [
    {
      title: "Revenue & Growth Drivers",
      items: [
        { key: "revenueGrowth", label: "Annual Revenue Growth", min: -50, max: 150, step: 0.5, unit: "%" },
        { key: "customerGrowth", label: "Customer Expansion Rate", min: 0, max: 100, step: 0.5, unit: "%" },
        { key: "churnRate", label: "Monthly Customer Churn", min: 0, max: 20, step: 0.1, unit: "%" }
      ]
    },
    {
      title: "Cost & Expense Structures",
      items: [
        { key: "cogsRatio", label: "COGS % of Revenue", min: 5, max: 95, step: 0.5, unit: "%" },
        { key: "opexRatio", label: "OpEx Base Margin", min: 5, max: 90, step: 0.5, unit: "%" },
        { key: "salaryGrowth", label: "Salary Annual Escalation", min: 0, max: 15, step: 0.1, unit: "%" },
        { key: "marketingGrowth", label: "Marketing Base Expansion", min: -20, max: 100, step: 0.5, unit: "%" }
      ]
    },
    {
      title: "Working Capital Cycles (Days)",
      items: [
        { key: "dso", label: "Days Sales Outstanding (AR)", min: 0, max: 180, step: 1, unit: " days" },
        { key: "dio", label: "Days Inventory Outstanding", min: 0, max: 180, step: 1, unit: " days" },
        { key: "dpo", label: "Days Payable Outstanding (AP)", min: 0, max: 180, step: 1, unit: " days" }
      ]
    },
    {
      title: "Valuation, Taxes & Capital",
      items: [
        { key: "wacc", label: "Cost of Capital (WACC)", min: 2, max: 25, step: 0.1, unit: "%" },
        { key: "taxRate", label: "Corporate Tax Rate", min: 0, max: 45, step: 0.5, unit: "%" },
        { key: "depreciationRate", label: "Asset Depreciation Rate", min: 0, max: 30, step: 0.5, unit: "%" },
        { key: "capexRatio", label: "Capex % of Revenue", min: 0, max: 30, step: 0.1, unit: "%" }
      ]
    }
  ];

  let html = "";
  groups.forEach(g => {
    html += `
      <div class="assumption-group">
        <div class="assumption-group-title">${g.title}</div>
    `;
    
    g.items.forEach(item => {
      const val = a[item.key] || 0;
      html += `
        <div class="assumption-item">
          <div class="assumption-label-row">
            <span class="assumption-name">${item.label}</span>
            <span class="assumption-val" id="val-lbl-${item.key}">${val}${item.unit}</span>
          </div>
          <input type="range" 
            class="range-slider" 
            data-key="${item.key}"
            data-unit="${item.unit}"
            min="${item.min}" 
            max="${item.max}" 
            step="${item.step}" 
            value="${val}">
        </div>
      `;
    });

    html += `</div>`;
  });

  container.innerHTML = html;

  // Bind change events
  container.querySelectorAll('input[type="range"]').forEach(slider => {
    slider.addEventListener('input', (e) => {
      const key = e.target.getAttribute('data-key');
      const unit = e.target.getAttribute('data-unit');
      const val = parseFloat(e.target.value);
      
      State.assumptions[key] = val;
      document.getElementById(`val-lbl-${key}`).textContent = `${val}${unit}`;
      
      // Debounce slightly or calculate directly since performance is fast
      recalculateAndRedraw();
    });
  });
}

/**
 * Render Projections / Forecasts tab with ranges
 */
function renderForecastsTab() {
  const hist = State.historical;
  const proj = State.currentProjections;
  
  cleanChart('forecasts');

  const ctx = document.getElementById('forecasts-chart').getContext('2d');
  
  const labels = [...hist.periods, ...proj.periods];
  const historicalRevenue = hist.metrics.revenue;
  const projectedRevenue = proj.metrics.revenue;
  
  // Fill nulls for visual split
  const histDataset = [...historicalRevenue, ...new Array(projectedRevenue.length).fill(null)];
  const projDataset = [...new Array(historicalRevenue.length - 1).fill(null), historicalRevenue[historicalRevenue.length - 1], ...projectedRevenue];

  // Generate upper/lower confidence bounds (+-10% variance expanding over periods)
  const upperBounds = [...new Array(historicalRevenue.length).fill(null)];
  const lowerBounds = [...new Array(historicalRevenue.length).fill(null)];
  
  projectedRevenue.forEach((v, idx) => {
    const varianceFactor = 0.015 * (idx + 1); // 1.5% increase in uncertainty per period
    upperBounds.push(v * (1 + varianceFactor));
    lowerBounds.push(v * (1 - varianceFactor));
  });

  State.charts.forecasts = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Historical Revenue',
          data: histDataset,
          borderColor: '#3b82f6',
          borderWidth: 2.5,
          fill: false
        },
        {
          label: 'Projected Revenue',
          data: projDataset,
          borderColor: '#10b981',
          borderWidth: 2.5,
          borderDash: [5, 5],
          fill: false
        },
        {
          label: 'Optimistic Bound',
          data: upperBounds,
          borderColor: 'rgba(16, 185, 129, 0.15)',
          backgroundColor: 'rgba(16, 185, 129, 0.03)',
          borderWidth: 1,
          pointStyle: 'none',
          pointRadius: 0,
          fill: '+1' // Fill down to lower bound
        },
        {
          label: 'Pessimistic Bound',
          data: lowerBounds,
          borderColor: 'rgba(239, 68, 68, 0.15)',
          backgroundColor: 'rgba(239, 68, 68, 0.03)',
          borderWidth: 1,
          pointStyle: 'none',
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } },
        x: { grid: { display: false }, ticks: { color: '#94a3b8' } }
      }
    }
  });

  // Table rendering
  const table = document.getElementById('forecasts-table');
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');

  // Headers show last 3 historical periods + all projections
  const lastHistPeriods = hist.periods.slice(Math.max(0, hist.periods.length - 3));
  const displayPeriods = [...lastHistPeriods, ...proj.periods];

  let headerHtml = `<tr><th>Account Line / Metric</th>`;
  displayPeriods.forEach(p => {
    headerHtml += `<th class="text-right">${p}</th>`;
  });
  headerHtml += `</tr>`;
  thead.innerHTML = headerHtml;

  const accounts = [
    { label: "Revenue", histKey: "revenue", projKey: "revenue" },
    { label: "COGS", histKey: "cogs", projKey: "cogs" },
    { label: "Gross Profit", histKey: "profit", projKey: "grossProfit", formula: (r, c) => r - c },
    { label: "OpEx", histKey: "opex", projKey: "opex" },
    { label: "EBITDA", histKey: null, projKey: "ebitda", formula: (r, c, o) => r - c - o },
    { label: "Net Operating Income", histKey: "profit", projKey: "profit" }
  ];

  let bodyHtml = "";
  accounts.forEach(acc => {
    const isTotal = acc.label === "Gross Profit" || acc.label === "Net Operating Income" || acc.label === "EBITDA";
    bodyHtml += `<tr class="${isTotal ? 'table-total-row' : ''}"><td>${acc.label}</td>`;
    
    // Fill historical slice
    const histVals = hist.metrics[acc.histKey || 'revenue'].slice(Math.max(0, hist.periods.length - 3));
    histVals.forEach((v, idx) => {
      let finalVal = v;
      if (acc.formula && acc.histKey === null) {
        // Compute EBITDA if formula
        const r = hist.metrics.revenue[hist.periods.length - 3 + idx];
        const c = hist.metrics.cogs[hist.periods.length - 3 + idx];
        const o = hist.metrics.opex[hist.periods.length - 3 + idx];
        finalVal = acc.formula(r, c, o);
      } else if (acc.label === "Gross Profit") {
        const r = hist.metrics.revenue[hist.periods.length - 3 + idx];
        const c = hist.metrics.cogs[hist.periods.length - 3 + idx];
        finalVal = r - c;
      }
      bodyHtml += `<td class="text-right" style="color: var(--text-secondary);">${formatCurrency(finalVal)}</td>`;
    });

    // Fill projections
    const projVals = proj.metrics[acc.projKey];
    projVals.forEach(v => {
      bodyHtml += `<td class="text-right">${formatCurrency(v)}</td>`;
    });
    bodyHtml += `</tr>`;
  });

  tbody.innerHTML = bodyHtml;
}

/**
 * Render structured Income Statement, Balance Sheet, Cash Flow
 */
function renderStatementsTab() {
  const hist = State.historical;
  const proj = State.currentProjections;
  const warningsBox = document.getElementById('statements-warnings-container');
  
  const hasBS = State.currentKPIs.hasBalanceSheet;
  const statementType = State.activeStatement;

  // Title adjustment
  const title = document.getElementById('statement-title');
  if (statementType === 'income') title.textContent = "Pro-Forma Income Statement";
  if (statementType === 'balance') title.textContent = "Pro-Forma Balance Sheet";
  if (statementType === 'cashflow') title.textContent = "Statement of Projected Cash Flows";

  // Check data availability warnings
  warningsBox.innerHTML = '';
  if (statementType !== 'income' && !hasBS) {
    warningsBox.innerHTML = `
      <div class="alert-box">
        <i class="bx bx-error alert-icon"></i>
        <div class="alert-content">
          <h4>Missing Balance Sheet Data in Dataset</h4>
          <p>The uploaded dataset does not contain accounts like Assets, Liabilities, Cash, or Debt. The statements shown below are projected estimations using standard industry ratios and WACC assumptions, labeled as projections.</p>
        </div>
      </div>
    `;
  }

  const table = document.getElementById('statement-table');
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');

  // Columns: Show last historical period + projections
  const lastHistIdx = hist.periods.length - 1;
  const cols = [`${hist.periods[lastHistIdx]} (Actual)`, ...proj.periods.map(p => `${p} (Proj)`)];

  let headHtml = `<tr><th>Account Description</th>`;
  cols.forEach(c => { headHtml += `<th class="text-right">${c}</th>`; });
  headHtml += `</tr>`;
  thead.innerHTML = headHtml;

  let rows = [];

  if (statementType === 'income') {
    rows = [
      { label: "Total Revenue / Net Sales", hist: hist.metrics.revenue[lastHistIdx], proj: proj.metrics.revenue },
      { label: "Cost of Goods Sold (COGS)", hist: -hist.metrics.cogs[lastHistIdx], proj: proj.metrics.cogs.map(v => -v) },
      { label: "Gross Profit", hist: hist.metrics.revenue[lastHistIdx] - hist.metrics.cogs[lastHistIdx], proj: proj.metrics.grossProfit, isTotal: true },
      { label: "Operating Expenses (OpEx)", hist: -hist.metrics.opex[lastHistIdx], proj: proj.metrics.opex.map(v => -v) },
      { label: "EBITDA", hist: hist.metrics.revenue[lastHistIdx] - hist.metrics.cogs[lastHistIdx] - hist.metrics.opex[lastHistIdx], proj: proj.metrics.ebitda, isTotal: true },
      { label: "Depreciation & Amortization", hist: -(proj.metrics.depreciation[0] * 0.9), proj: proj.metrics.depreciation.map(v => -v) },
      { label: "Operating Income (EBIT)", hist: (hist.metrics.revenue[lastHistIdx] - hist.metrics.cogs[lastHistIdx] - hist.metrics.opex[lastHistIdx]) * 0.9, proj: proj.metrics.ebit, isTotal: true },
      { label: "Income Taxes", hist: -hist.metrics.tax[lastHistIdx], proj: proj.metrics.tax.map(v => -v) },
      { label: "Net Income / Profit", hist: hist.metrics.profit[lastHistIdx], proj: proj.metrics.profit, isTotal: true }
    ];
  } else if (statementType === 'balance') {
    rows = [
      { label: "Cash and Cash Equivalents", hist: hist.metrics.cash[lastHistIdx], proj: proj.metrics.cash },
      { label: "Accounts Receivable (AR)", hist: hist.metrics.ar[lastHistIdx], proj: proj.metrics.ar },
      { label: "Inventory", hist: hist.metrics.inventory[lastHistIdx], proj: proj.metrics.inventory },
      { label: "Total Current Assets", hist: (hist.metrics.cash[lastHistIdx] || 0) + (hist.metrics.ar[lastHistIdx] || 0) + (hist.metrics.inventory[lastHistIdx] || 0), proj: proj.metrics.cash.map((c, i) => c + proj.metrics.ar[i] + proj.metrics.inventory[i]), isTotal: true },
      { label: "Property, Plant & Equipment (Net)", hist: (hist.metrics.assets[lastHistIdx] || 250000) * 0.4, proj: proj.metrics.assets.map((a, i) => a - (proj.metrics.cash[i] + proj.metrics.ar[i] + proj.metrics.inventory[i])) },
      { label: "Total Assets", hist: hist.metrics.assets[lastHistIdx] || 250000, proj: proj.metrics.assets, isTotal: true },
      { label: "Accounts Payable (AP)", hist: hist.metrics.ap[lastHistIdx], proj: proj.metrics.ap },
      { label: "Total Liabilities", hist: hist.metrics.liabilities[lastHistIdx] || 100000, proj: proj.metrics.liabilities, isTotal: true },
      { label: "Total Equity", hist: hist.metrics.equity[lastHistIdx] || 150000, proj: proj.metrics.equity, isTotal: true }
    ];
  } else if (statementType === 'cashflow') {
    rows = [
      { label: "Net Income", hist: hist.metrics.profit[lastHistIdx], proj: proj.metrics.profit },
      { label: "Plus: Depreciation & Amortization", hist: proj.metrics.depreciation[0], proj: proj.metrics.depreciation },
      { label: "Change in Accounts Receivable", hist: 0, proj: proj.metrics.ar.map((a, i) => -(a - (i === 0 ? (hist.metrics.ar[lastHistIdx] || 0) : proj.metrics.ar[i - 1]))) },
      { label: "Change in Inventory", hist: 0, proj: proj.metrics.inventory.map((inv, i) => -(inv - (i === 0 ? (hist.metrics.inventory[lastHistIdx] || 0) : proj.metrics.inventory[i - 1]))) },
      { label: "Change in Accounts Payable", hist: 0, proj: proj.metrics.ap.map((ap, i) => (ap - (i === 0 ? (hist.metrics.ap[lastHistIdx] || 0) : proj.metrics.ap[i - 1]))) },
      { label: "Cash Flow from Operations (OCF)", hist: hist.metrics.profit[lastHistIdx] + proj.metrics.depreciation[0], proj: proj.metrics.ocf, isTotal: true },
      { label: "Capital Expenditures (Capex)", hist: -(hist.metrics.revenue[lastHistIdx] * 0.04), proj: proj.metrics.icf },
      { label: "Net Cash Flow", hist: (hist.metrics.profit[lastHistIdx] + proj.metrics.depreciation[0]) - (hist.metrics.revenue[lastHistIdx] * 0.04), proj: proj.metrics.fcf, isTotal: true }
    ];
  }

  let bodyHtml = "";
  rows.forEach(r => {
    bodyHtml += `<tr class="${r.isTotal ? 'table-total-row' : ''}"><td>${r.label}</td>`;
    bodyHtml += `<td class="text-right" style="color: var(--text-secondary);">${formatCurrency(r.hist)}</td>`;
    r.proj.forEach(v => {
      bodyHtml += `<td class="text-right">${formatCurrency(v)}</td>`;
    });
    bodyHtml += `</tr>`;
  });

  tbody.innerHTML = bodyHtml;
}

/**
 * Render KPIs breakdown cards
 */
function renderKPIsTab() {
  const kpis = State.currentKPIs;
  const grid = document.getElementById('kpis-detailed-grid');
  
  const getLatest = (arr) => arr[arr.length - 1];

  const list = [
    { cat: "Profitability", name: "Gross Margin", val: formatPercent(getLatest(kpis.grossMargin)), desc: "Revenue minus COGS as % of sales." },
    { cat: "Profitability", name: "Net Profit Margin", val: formatPercent(getLatest(kpis.netMargin)), desc: "Net Earnings as a percentage of Revenue." },
    { cat: "Profitability", name: "EBITDA Margin", val: formatPercent(getLatest(kpis.ebitdaMargin)), desc: "Earnings before interest, taxes, D&A margins." },
    { cat: "Liquidity", name: "Current Ratio", val: kpis.hasBalanceSheet ? getLatest(kpis.curRatio).toFixed(2) : 'N/A', desc: "Ability to pay short-term debts." },
    { cat: "Liquidity", name: "Quick Ratio", val: kpis.hasBalanceSheet ? getLatest(kpis.quickRatio).toFixed(2) : 'N/A', desc: "Acid test ratio excluding inventories." },
    { cat: "Leverage", name: "Debt-to-Equity", val: kpis.hasBalanceSheet ? getLatest(kpis.debtToEquity).toFixed(2) : 'N/A', desc: "Proportion of assets financed by debt." },
    { cat: "Efficiency", name: "NPV of Cash Flows", val: formatCurrency(kpis.npv), desc: "Projected flows discounted back to present value." },
    { cat: "Efficiency", name: "Internal Rate of Return (IRR)", val: formatPercent(kpis.irr), desc: "Annualized yield of projected capital flows." },
    { cat: "SaaS Metrics", name: "ARPU", val: kpis.arpu ? formatCurrency(kpis.arpu) : 'N/A', desc: "Average Monthly Revenue per Active Customer." },
    { cat: "SaaS Metrics", name: "Customer LTV", val: kpis.ltv ? formatCurrency(kpis.ltv) : 'N/A', desc: "Discounted profit value generated by user." },
    { cat: "SaaS Metrics", name: "Acquisition Cost (CAC)", val: kpis.cac ? formatCurrency(kpis.cac) : 'N/A', desc: "Marketing budget divided by new users." },
    { cat: "SaaS Metrics", name: "LTV/CAC Ratio", val: kpis.ltvCacRatio ? kpis.ltvCacRatio.toFixed(2) : 'N/A', desc: "SaaS viability metric (Target is >3.0x)." }
  ];

  let html = "";
  list.forEach(k => {
    html += `
      <div class="kpi-card">
        <div class="kpi-title">${k.cat} &bull; ${k.name}</div>
        <div class="kpi-value">${k.val}</div>
        <div style="font-size: 11.5px; color: var(--text-secondary); margin-top: 4px;">${k.desc}</div>
      </div>
    `;
  });

  grid.innerHTML = html;
}

/**
 * Render Scenarios charts and tables
 */
function renderScenariosTab() {
  const comparison = runScenarioComparison(State.historical, State.assumptions, State.forecastHorizon);
  const container = document.getElementById('scenarios-panels-container');
  
  // Formatters
  const baseFinal = comparison.base.metrics.revenue[comparison.base.metrics.revenue.length - 1];
  const optFinal = comparison.optimistic.metrics.revenue[comparison.optimistic.metrics.revenue.length - 1];
  const pessFinal = comparison.pessimistic.metrics.revenue[comparison.pessimistic.metrics.revenue.length - 1];

  const getNPV = (proj) => {
    const k = calculateKPIs(State.historical, proj, State.forecastPeriodType);
    return k.npv;
  };

  container.innerHTML = `
    <div class="scenario-panel scenario-base">
      <div class="scenario-header">
        <span class="scenario-name">Base Case</span>
        <span class="badge badge-base">Standard</span>
      </div>
      <div class="scenario-item">
        <span class="scenario-lbl">Revenue Growth</span>
        <span class="scenario-val">${State.assumptions.revenueGrowth}%</span>
      </div>
      <div class="scenario-item">
        <span class="scenario-lbl">Final Month Revenue</span>
        <span class="scenario-val">${formatCurrency(baseFinal)}</span>
      </div>
      <div class="scenario-item">
        <span class="scenario-lbl">Forecast NPV</span>
        <span class="scenario-val">${formatCurrency(getNPV(comparison.base))}</span>
      </div>
    </div>
    <div class="scenario-panel scenario-optimistic">
      <div class="scenario-header">
        <span class="scenario-name">Optimistic Case</span>
        <span class="badge badge-opt">High Growth</span>
      </div>
      <div class="scenario-item">
        <span class="scenario-lbl">Revenue Growth</span>
        <span class="scenario-val">${State.assumptions.revenueGrowth + 5.0}%</span>
      </div>
      <div class="scenario-item">
        <span class="scenario-lbl">Final Month Revenue</span>
        <span class="scenario-val">${formatCurrency(optFinal)}</span>
      </div>
      <div class="scenario-item">
        <span class="scenario-lbl">Forecast NPV</span>
        <span class="scenario-val">${formatCurrency(getNPV(comparison.optimistic))}</span>
      </div>
    </div>
    <div class="scenario-panel scenario-pessimistic">
      <div class="scenario-header">
        <span class="scenario-name">Pessimistic Case</span>
        <span class="badge badge-pess">Contraction</span>
      </div>
      <div class="scenario-item">
        <span class="scenario-lbl">Revenue Growth</span>
        <span class="scenario-val">${State.assumptions.revenueGrowth - 8.0}%</span>
      </div>
      <div class="scenario-item">
        <span class="scenario-lbl">Final Month Revenue</span>
        <span class="scenario-val">${formatCurrency(pessFinal)}</span>
      </div>
      <div class="scenario-item">
        <span class="scenario-lbl">Forecast NPV</span>
        <span class="scenario-val">${formatCurrency(getNPV(comparison.pessimistic))}</span>
      </div>
    </div>
  `;

  // Draw chart
  cleanChart('scenarios');
  const ctx = document.getElementById('scenarios-chart').getContext('2d');
  
  State.charts.scenarios = new Chart(ctx, {
    type: 'line',
    data: {
      labels: comparison.periods,
      datasets: [
        { label: 'Optimistic Case', data: comparison.optimistic.metrics.revenue, borderColor: '#10b981', borderDash: [2,2], borderWidth: 2, fill: false },
        { label: 'Base Case', data: comparison.base.metrics.revenue, borderColor: '#3b82f6', borderWidth: 2.5, fill: false },
        { label: 'Pessimistic Case', data: comparison.pessimistic.metrics.revenue, borderColor: '#f43f5e', borderDash: [5,5], borderWidth: 2, fill: false }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } },
        x: { grid: { display: false }, ticks: { color: '#94a3b8' } }
      }
    }
  });
}

/**
 * Render dynamic sensitivity simulation (What-If analysis)
 */
function renderWhatIfTab() {
  const container = document.getElementById('whatif-sliders-container');
  const slidersList = [
    { key: "revenueGrowth", label: "Revenue Growth Shift", min: -20, max: 20, step: 0.5, unit: "%" },
    { key: "cogsRatio", label: "COGS Ratio Shift", min: -15, max: 15, step: 0.5, unit: "%" },
    { key: "opexRatio", label: "OpEx Base Shift", min: -15, max: 15, step: 0.5, unit: "%" },
    { key: "taxRate", label: "Tax Rate Shift", min: -10, max: 10, step: 0.5, unit: "%" }
  ];

  let html = `<div class="simulator-title">Sensitivity Modifiers</div>`;
  slidersList.forEach(s => {
    const val = State.whatIfModifiers[s.key];
    const displayVal = val > 0 ? `+${val}${s.unit}` : `${val}${s.unit}`;
    
    html += `
      <div class="simulator-row">
        <div class="simulator-lbl-row">
          <span class="assumption-name">${s.label}</span>
          <span class="simulator-val-bubble" id="whatif-val-${s.key}">${displayVal}</span>
        </div>
        <input type="range" 
          class="range-slider" 
          data-whatif="${s.key}"
          data-unit="${s.unit}"
          min="${s.min}" 
          max="${s.max}" 
          step="${s.step}" 
          value="${val}">
      </div>
    `;
  });

  container.innerHTML = html;

  // Recalculate what-if projections
  const runWhatIfCalcs = () => {
    const baseProj = runModelProjections(State.historical, State.assumptions, {}, 'monthly', 12);
    const simProj = runModelProjections(State.historical, State.assumptions, State.whatIfModifiers, 'monthly', 12);
    
    // Draw compare chart
    cleanChart('whatif');
    const ctx = document.getElementById('whatif-chart').getContext('2d');
    
    State.charts.whatif = new Chart(ctx, {
      type: 'line',
      data: {
        labels: baseProj.periods,
        datasets: [
          { label: 'Base Plan', data: baseProj.metrics.revenue, borderColor: '#3b82f6', borderWidth: 2, fill: false },
          { label: 'Simulated Plan', data: simProj.metrics.revenue, borderColor: '#8b5cf6', borderWidth: 2, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } },
          x: { grid: { display: false }, ticks: { color: '#94a3b8' } }
        }
      }
    });

    // Populate comparison metrics in table
    const tableBody = document.querySelector('#whatif-table tbody');
    
    const getFinal = (proj, key) => proj.metrics[key][proj.metrics[key].length - 1];
    
    const compareMetrics = [
      { name: "Final Month Revenue", key: "revenue", isCurrency: true },
      { name: "Final Month COGS", key: "cogs", isCurrency: true },
      { name: "Final Month OpEx", key: "opex", isCurrency: true },
      { name: "Final Month Net profit", key: "profit", isCurrency: true }
    ];

    let rowsHtml = "";
    compareMetrics.forEach(m => {
      const baseVal = getFinal(baseProj, m.key);
      const simVal = getFinal(simProj, m.key);
      const diff = baseVal !== 0 ? ((simVal - baseVal) / Math.abs(baseVal)) * 100 : 0;
      
      rowsHtml += `
        <tr>
          <td>${m.name}</td>
          <td class="text-right">${m.isCurrency ? formatCurrency(baseVal) : formatNumber(baseVal)}</td>
          <td class="text-right" style="color: var(--color-purple);">${m.isCurrency ? formatCurrency(simVal) : formatNumber(simVal)}</td>
          <td class="text-right ${diff >= 0 ? 'trend-up' : 'trend-down'}">${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%</td>
        </tr>
      `;
    });
    
    tableBody.innerHTML = rowsHtml;
  };

  runWhatIfCalcs();

  // Slider change listeners
  container.querySelectorAll('input[type="range"]').forEach(slider => {
    slider.addEventListener('input', (e) => {
      const key = e.target.getAttribute('data-whatif');
      const unit = e.target.getAttribute('data-unit');
      const val = parseFloat(e.target.value);
      
      State.whatIfModifiers[key] = val;
      const displayVal = val > 0 ? `+${val}${unit}` : `${val}${unit}`;
      document.getElementById(`whatif-val-${key}`).textContent = displayVal;
      
      runWhatIfCalcs();
    });
  });
}

/**
 * Render Rule-Based AI Commentary & actionable feedback
 */
function renderInsightsTab() {
  const insights = State.currentInsights;
  const recom = State.currentRecommendations;

  const insContainer = document.getElementById('insights-text-container');
  const recContainer = document.getElementById('recommendations-container');

  // Populate Insights list
  insContainer.innerHTML = `
    <div class="insight-card">
      <div class="insight-card-header">
        <span class="insight-badge">Revenue</span>
        <div class="insight-title">Revenue Driver Commentary</div>
      </div>
      <div class="insight-text">${insights.revenueDrivers}</div>
    </div>
    <div class="insight-card" style="border-left-color: var(--color-success);">
      <div class="insight-card-header">
        <span class="insight-badge" style="background-color: rgba(16,185,129,0.15); color: #34d399;">Profitability</span>
        <div class="insight-title">Profit Margins & Overhead Review</div>
      </div>
      <div class="insight-text">${insights.profitabilityTrend}</div>
    </div>
    <div class="insight-card" style="border-left-color: var(--color-warning);">
      <div class="insight-card-header">
        <span class="insight-badge" style="background-color: rgba(245,158,11,0.15); color: #fbbf24;">Liquidity</span>
        <div class="insight-title">Balance Sheet Runway Analysis</div>
      </div>
      <div class="insight-text">${insights.liquidityInsight}</div>
    </div>
    <div class="insight-card" style="border-left-color: var(--color-danger);">
      <div class="insight-card-header">
        <span class="insight-badge" style="background-color: rgba(239,68,68,0.15); color: #f87171;">Key Risks</span>
        <div class="insight-title">Model Identified Risks</div>
      </div>
      <div class="insight-text">
        <ul style="padding-left: 20px; font-size: 13.5px;">
          ${insights.risks.map(r => `<li style="margin-bottom: 8px;"><strong>${r.title}</strong>: ${r.desc}</li>`).join('')}
        </ul>
      </div>
    </div>
  `;

  // Populate Recommendations list
  let recomHtml = "";
  recom.forEach(r => {
    const isHigh = r.impact === "High Impact";
    const impactClass = isHigh ? "" : (r.impact === "Medium Impact" ? "impact-medium" : "trend-flat");
    
    recomHtml += `
      <div class="recom-card">
        <div class="recom-icon-container ${r.icon}">
          <i class="bx ${isHigh ? 'bx-error-circle' : 'bx-bulb'}"></i>
        </div>
        <div class="recom-content">
          <h4>${r.title}</h4>
          <p>${r.desc}</p>
          <span class="recom-impact ${impactClass}">${r.impact}</span>
        </div>
      </div>
    `;
  });
  recContainer.innerHTML = recomHtml;
}

/**
 * Handle independent calculators switching
 */
function setupCalculatorListeners() {
  const buttons = document.querySelectorAll('.calc-sidebar .calc-menu-btn');
  buttons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      buttons.forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      State.activeCalculator = e.target.getAttribute('data-calc');
      renderCalculatorWorkspace();
    });
  });
}

/**
 * Render input fields and calculations inside the calculator panel
 */
function renderCalculatorWorkspace() {
  const ws = document.getElementById('calculator-workspace');
  const type = State.activeCalculator;

  // Define inputs and parameters per calculator
  let inputsHtml = "";
  let defaultResult = "";
  let title = "";

  const createInput = (id, label, defaultVal, type = "number", attrs = "") => `
    <div class="calc-input-item">
      <label for="${id}">${label}</label>
      <input type="${type}" id="${id}" class="input-box" value="${defaultVal}" ${attrs}>
    </div>
  `;

  if (type === 'roi') {
    title = "ROI (Return on Investment)";
    inputsHtml = createInput("roi-cost", "Cost of Investment ($)", "10000") +
                 createInput("roi-return", "Total Value Returned ($)", "15000");
  } else if (type === 'roe') {
    title = "ROE (Return on Equity)";
    inputsHtml = createInput("roe-net", "Annual Net Income ($)", "25000") +
                 createInput("roe-eq", "Total Shareholder Equity ($)", "100000");
  } else if (type === 'roa') {
    title = "ROA (Return on Assets)";
    inputsHtml = createInput("roa-net", "Annual Net Income ($)", "25000") +
                 createInput("roa-assets", "Total Assets ($)", "200000");
  } else if (type === 'npv') {
    title = "NPV (Net Present Value)";
    inputsHtml = createInput("npv-rate", "Discount Rate (%)", "9.0") +
                 createInput("npv-outflow", "Initial Investment ($)", "50000") +
                 createInput("npv-cf", "Annual Cash Flows (Comma separated $)", "15000, 18000, 22000, 25000", "text");
  } else if (type === 'irr') {
    title = "IRR (Internal Rate of Return)";
    inputsHtml = createInput("irr-outflow", "Initial Outflow ($)", "50000") +
                 createInput("irr-cf", "Annual Cash Flows (Comma separated $)", "15000, 18000, 22000, 25000", "text");
  } else if (type === 'cagr') {
    title = "CAGR (Compound Annual Growth Rate)";
    inputsHtml = createInput("cagr-start", "Beginning Value ($)", "50000") +
                 createInput("cagr-end", "Ending Value ($)", "120000") +
                 createInput("cagr-years", "Duration (Years)", "5");
  } else if (type === 'breakeven') {
    title = "Break-Even Analysis";
    inputsHtml = createInput("be-fixed", "Total Annual Fixed Costs ($)", "45000") +
                 createInput("be-price", "Selling Price Per Unit ($)", "150") +
                 createInput("be-var", "Variable Cost Per Unit ($)", "60");
  } else if (type === 'loan') {
    title = "Amortized Loan Payments";
    inputsHtml = createInput("ln-p", "Loan Principal Amount ($)", "100000") +
                 createInput("ln-r", "Annual Interest Rate (%)", "6.5") +
                 createInput("ln-y", "Term Duration (Years)", "15");
  } else if (type === 'fv') {
    title = "Future Value (Compound Principal)";
    inputsHtml = createInput("fv-pv", "Present Value ($)", "10000") +
                 createInput("fv-r", "Annual Rate (%)", "5.0") +
                 createInput("fv-n", "Compounding Periods", "10");
  } else if (type === 'pv') {
    title = "Present Value (Target Yield)";
    inputsHtml = createInput("pv-fv", "Target Future Value ($)", "20000") +
                 createInput("pv-r", "Discount Rate (%)", "5.0") +
                 createInput("pv-n", "Periods Remaining", "10");
  } else if (type === 'compound') {
    title = "Compound Accumulated Interest";
    inputsHtml = createInput("comp-p", "Starting Principal ($)", "5000") +
                 createInput("comp-r", "Annual Interest Rate (%)", "7.0") +
                 createInput("comp-y", "Total Years", "5") +
                 createInput("comp-freq", "Compound Frequency per Year", "12"); // Monthly
  } else if (type === 'dcf') {
    title = "Discounted Cash Flow (Gordon Growth Model)";
    inputsHtml = createInput("dcf-cf", "Initial Annual Cash Flow ($)", "50000") +
                 createInput("dcf-g", "Forecast Period Growth Rate (%)", "6.0") +
                 createInput("dcf-wacc", "Discount Rate (WACC %)", "9.0") +
                 createInput("dcf-pg", "Gordon Perpetuity Growth Rate (%)", "2.5") +
                 createInput("dcf-y", "Forecast Years", "5");
  }

  // Draw container
  ws.innerHTML = `
    <div class="calc-title-row">
      <h3>${title}</h3>
    </div>
    <div class="calc-grid">
      <div class="calc-inputs-pane">
        ${inputsHtml}
      </div>
      <div class="calc-results-pane">
        <div class="calc-result-lbl">Calculated Output</div>
        <div class="calc-result-val" id="calc-display-output">-</div>
        <div class="calc-breakdown-box" id="calc-display-breakdown">
          <!-- Breakdown fields filled here -->
        </div>
      </div>
    </div>
  `;

  // Bind change listeners to run recalculations instantly
  const inputsList = ws.querySelectorAll('input');
  const runCalcs = () => {
    const getVal = (id) => parseFloat(document.getElementById(id).value) || 0;
    const getRaw = (id) => document.getElementById(id).value;
    
    let res = null;

    try {
      if (type === 'roi') {
        res = FinancialCalculators.calcROI(getVal('roi-cost'), getVal('roi-return'));
      } else if (type === 'roe') {
        res = FinancialCalculators.calcROE(getVal('roe-net'), getVal('roe-eq'));
      } else if (type === 'roa') {
        res = FinancialCalculators.calcROA(getVal('roa-net'), getVal('roa-assets'));
      } else if (type === 'npv') {
        const rate = parseFloat(document.getElementById('npv-rate').value) || 0;
        const out = parseFloat(document.getElementById('npv-outflow').value) || 0;
        const flows = getRaw('npv-cf').split(',').map(v => parseFloat(v.trim()) || 0);
        res = FinancialCalculators.calcNPV(rate, out, flows);
      } else if (type === 'irr') {
        const out = parseFloat(document.getElementById('irr-outflow').value) || 0;
        const flows = getRaw('irr-cf').split(',').map(v => parseFloat(v.trim()) || 0);
        res = FinancialCalculators.calcIRR(out, flows);
      } else if (type === 'cagr') {
        res = FinancialCalculators.calcCAGR(getVal('cagr-start'), getVal('cagr-end'), getVal('cagr-years'));
      } else if (type === 'breakeven') {
        res = FinancialCalculators.calcBreakEven(getVal('be-fixed'), getVal('be-price'), getVal('be-var'));
      } else if (type === 'loan') {
        res = FinancialCalculators.calcLoan(getVal('ln-p'), getVal('ln-r'), getVal('ln-y'));
      } else if (type === 'fv') {
        res = FinancialCalculators.calcFV(getVal('fv-pv'), getVal('fv-r'), getVal('fv-n'));
      } else if (type === 'pv') {
        res = FinancialCalculators.calcPV(getVal('pv-fv'), getVal('pv-r'), getVal('pv-n'));
      } else if (type === 'compound') {
        res = FinancialCalculators.calcCompoundInterest(getVal('comp-p'), getVal('comp-r'), getVal('comp-y'), getVal('comp-freq'));
      } else if (type === 'dcf') {
        res = FinancialCalculators.calcDCF(getVal('dcf-cf'), getVal('dcf-g'), getVal('dcf-wacc'), getVal('dcf-pg'), getVal('dcf-y'));
      }
    } catch(err) {
      console.error(err);
    }

    // Render results
    const valDiv = document.getElementById('calc-display-output');
    const bdDiv = document.getElementById('calc-display-breakdown');
    
    if (res && res.result !== null && !isNaN(res.result)) {
      if (type.includes('roi') || type.includes('roe') || type.includes('roa') || type.includes('cagr') || type.includes('irr')) {
        valDiv.textContent = formatPercent(res.result);
      } else if (type.includes('breakeven')) {
        valDiv.textContent = `${formatNumber(res.result)} units`;
      } else {
        valDiv.textContent = formatCurrency(res.result);
      }

      // Render breakdown list
      let bdHtml = "";
      for (const [lbl, num] of Object.entries(res.breakdown)) {
        let printVal = num;
        if (typeof num === 'number') {
          if (lbl.toLowerCase().includes('percent') || lbl.toLowerCase().includes('irr') || lbl.toLowerCase().includes('cagr')) {
            printVal = formatPercent(num);
          } else if (lbl.toLowerCase().includes('count') || lbl.toLowerCase().includes('multiplier') || lbl.toLowerCase().includes('days') || lbl.toLowerCase().includes('period')) {
            printVal = formatNumber(num);
          } else {
            printVal = formatCurrency(num);
          }
        }
        bdHtml += `
          <div class="calc-breakdown-row">
            <span>${lbl}</span>
            <strong>${printVal}</strong>
          </div>
        `;
      }
      bdDiv.innerHTML = bdHtml;
    } else {
      valDiv.textContent = "Error";
      bdDiv.innerHTML = `<div class="trend-down" style="font-size: 13px;">Invalid calculation inputs. Please check numbers.</div>`;
    }
  };

  inputsList.forEach(input => {
    input.addEventListener('input', runCalcs);
  });

  runCalcs();
}
