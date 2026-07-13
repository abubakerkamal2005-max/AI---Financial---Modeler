/**
 * FP&A Financial Modeling Projections, Scenarios, and KPIs Engine
 */

/**
 * Derives baseline assumptions from historical data averages
 */
function generateDefaultAssumptions(historicalData) {
  const rev = historicalData.metrics.revenue;
  const cogs = historicalData.metrics.cogs;
  const opex = historicalData.metrics.opex;
  const taxes = historicalData.metrics.tax;
  const profit = historicalData.metrics.profit;
  const customers = historicalData.metrics.customers;
  const len = rev.length;

  // 1. Calculate Average Revenue Growth
  let revGrowthSum = 0;
  let growthPeriods = 0;
  for (let i = 1; i < len; i++) {
    if (rev[i - 1] > 0) {
      revGrowthSum += (rev[i] - rev[i - 1]) / rev[i - 1];
      growthPeriods++;
    }
  }
  const avgRevGrowth = growthPeriods > 0 ? (revGrowthSum / growthPeriods) : 0.05; // 5% default

  // 2. Gross Margin % (Revenue - COGS) / Revenue
  let totalRev = 0;
  let totalCogs = 0;
  for (let i = 0; i < len; i++) {
    totalRev += rev[i];
    totalCogs += cogs[i];
  }
  const avgGrossMargin = totalRev > 0 ? ((totalRev - totalCogs) / totalRev) : 0.70; // 70% default

  // 3. OpEx Margin % of Revenue
  let totalOpex = 0;
  for (let i = 0; i < len; i++) {
    totalOpex += opex[i];
  }
  const avgOpexMargin = totalRev > 0 ? (totalOpex / totalRev) : 0.20; // 20% default

  // 4. Tax Rate
  let totalTaxes = 0;
  let totalProfit = 0;
  for (let i = 0; i < len; i++) {
    totalTaxes += taxes[i];
    totalProfit += profit[i];
  }
  const avgTaxRate = totalProfit > 0 && totalTaxes > 0 ? Math.min(0.35, totalTaxes / totalProfit) : 0.21; // 21% default

  // 5. Customer Growth & Churn
  let custGrowth = 0.03; // 3% default
  let churnRate = 0.02; // 2% default
  if (customers && customers.length > 1) {
    let growthSum = 0;
    let count = 0;
    for (let i = 1; i < len; i++) {
      if (customers[i-1] > 0) {
        growthSum += (customers[i] - customers[i-1]) / customers[i-1];
        count++;
      }
    }
    custGrowth = count > 0 ? (growthSum / count) : 0.03;
    // Churn rate estimate: if customer base is somewhat stable, assume standard churn
    churnRate = Math.max(0.01, Math.min(0.10, custGrowth * 0.4));
  }

  // 6. Working capital metrics (Days Sales Outstanding, Days Inventory Outstanding, Days Payable Outstanding)
  const cashHist = historicalData.metrics.cash;
  const arHist = historicalData.metrics.ar;
  const apHist = historicalData.metrics.ap;
  const invHist = historicalData.metrics.inventory;
  
  const lastRev = rev[len - 1] || 0;
  const lastCogs = cogs[len - 1] || 0;
  
  const lastAr = arHist ? (arHist[len - 1] || 0) : 0;
  const lastAp = apHist ? (apHist[len - 1] || 0) : 0;
  const lastInv = invHist ? (invHist[len - 1] || 0) : 0;

  // Default parameters (in days)
  const dso = lastRev > 0 ? Math.round((lastAr / lastRev) * 365) : 30;
  const dio = lastCogs > 0 ? Math.round((lastInv / lastCogs) * 365) : 45;
  const dpo = lastCogs > 0 ? Math.round((lastAp / lastCogs) * 365) : 35;

  return {
    revenueGrowth: parseFloat((avgRevGrowth * 100).toFixed(1)),
    cogsRatio: parseFloat(((1 - avgGrossMargin) * 100).toFixed(1)),
    opexRatio: parseFloat((avgOpexMargin * 100).toFixed(1)),
    inflationRate: 2.5,
    taxRate: parseFloat((avgTaxRate * 100).toFixed(1)),
    wacc: 9.0, // Default 9%
    depreciationRate: 8.0, // 8% of capex / assets
    salaryGrowth: 3.5, // 3.5%
    marketingGrowth: 5.0, // 5%
    exchangeRate: 1.0,
    customerGrowth: parseFloat((custGrowth * 100).toFixed(1)),
    churnRate: parseFloat((churnRate * 100).toFixed(1)),
    inventoryGrowth: 3.0,
    capexRatio: 4.0, // 4% of revenue
    dso: dso,
    dio: dio,
    dpo: dpo
  };
}

/**
 * Runs 3-statement forecasts based on historical data, assumptions, and sliders
 */
function runModelProjections(historicalData, assumptions, whatIfOffsets = {}, periodType = 'monthly', horizonMonths = 12) {
  const revHist = historicalData.metrics.revenue;
  const cogsHist = historicalData.metrics.cogs;
  const opexHist = historicalData.metrics.opex;
  const profitHist = historicalData.metrics.profit;
  const qtyHist = historicalData.metrics.quantity;
  const ordHist = historicalData.metrics.orders;
  const invHist = historicalData.metrics.inventory;
  const cashHist = historicalData.metrics.cash;
  const arHist = historicalData.metrics.ar;
  const apHist = historicalData.metrics.ap;
  const assetHist = historicalData.metrics.assets;
  const liabHist = historicalData.metrics.liabilities;
  const equityHist = historicalData.metrics.equity;
  const custHist = historicalData.metrics.customers;
  const taxHist = historicalData.metrics.tax;
  const discHist = historicalData.metrics.discount;

  const len = revHist.length;
  const lastIndex = len - 1;

  // Apply What-If simulator offsets to assumptions
  const activeAssump = { ...assumptions };
  if (whatIfOffsets.revenueGrowth !== undefined) activeAssump.revenueGrowth += whatIfOffsets.revenueGrowth;
  if (whatIfOffsets.cogsRatio !== undefined) activeAssump.cogsRatio += whatIfOffsets.cogsRatio;
  if (whatIfOffsets.opexRatio !== undefined) activeAssump.opexRatio += whatIfOffsets.opexRatio;
  if (whatIfOffsets.taxRate !== undefined) activeAssump.taxRate += whatIfOffsets.taxRate;
  if (whatIfOffsets.inflationRate !== undefined) activeAssump.inflationRate += whatIfOffsets.inflationRate;
  if (whatIfOffsets.marketingGrowth !== undefined) activeAssump.marketingGrowth += whatIfOffsets.marketingGrowth;
  
  // Forecast length based on selection
  let forecastSteps = horizonMonths;
  let stepDivisor = 1; // Months
  
  if (periodType === 'quarterly') {
    forecastSteps = Math.ceil(horizonMonths / 3);
    stepDivisor = 3;
  } else if (periodType === 'yearly') {
    forecastSteps = Math.ceil(horizonMonths / 12);
    stepDivisor = 12;
  }

  // Pre-calculations for growth factors depending on interval
  const getStepRate = (annualPercentage) => {
    const rate = annualPercentage / 100;
    if (periodType === 'monthly') return rate / 12;
    if (periodType === 'quarterly') return rate / 4;
    return rate; // Yearly
  };

  const revGrowthStep = getStepRate(activeAssump.revenueGrowth);
  const inflationStep = getStepRate(activeAssump.inflationRate);
  const opexGrowthStep = getStepRate(activeAssump.opexRatio); // Simplify OpEx scaling or tie to inflation
  const capexRatio = activeAssump.capexRatio / 100;
  const taxRate = activeAssump.taxRate / 100;
  const depRateStep = getStepRate(activeAssump.depreciationRate);

  // Growth metrics for customer models
  const custGrowthStep = getStepRate(activeAssump.customerGrowth);
  const churnStep = getStepRate(activeAssump.churnRate);

  // Initialize projection lists
  const projPeriods = [];
  const projRev = [];
  const projCogs = [];
  const projGrossProfit = [];
  const projOpex = [];
  const projEbitda = [];
  const projDeprec = [];
  const projEbit = [];
  const projTax = [];
  const projNetProfit = [];
  const projCash = [];
  const projAr = [];
  const projAp = [];
  const projInventory = [];
  const projAssets = [];
  const projLiab = [];
  const projEquity = [];
  const projCustomers = [];
  const projOrders = [];
  const projOcf = []; // Operating Cash Flow
  const projIcf = []; // Investing Cash Flow
  const projFcf = []; // Free Cash Flow

  // Anchor values from final historical period
  let lastRevVal = revHist[lastIndex] || 100000;
  let lastCogsVal = cogsHist[lastIndex] || 30000;
  let lastOpexVal = opexHist[lastIndex] || 50000;
  let lastCustVal = (custHist && custHist[lastIndex]) || 1000;
  let lastOrdVal = (ordHist && ordHist[lastIndex]) || 800;
  let lastCashVal = (cashHist && cashHist[lastIndex]) || 120000;
  let lastArVal = (arHist && arHist[lastIndex]) || 35000;
  let lastApVal = (apHist && apHist[lastIndex]) || 20000;
  let lastInvVal = (invHist && invHist[lastIndex]) || 40000;
  let lastAssetVal = (assetHist && assetHist[lastIndex]) || 250000;
  let lastLiabVal = (liabHist && liabHist[lastIndex]) || 100000;
  let lastEquityVal = (equityHist && equityHist[lastIndex]) || 150000;

  // Track balance sheet accounts dynamically
  let accumDeprec = lastAssetVal * 0.2; // Guess starting D&A
  let netFixedAssets = lastAssetVal - lastCashVal - lastArVal - lastInvVal;
  if (netFixedAssets < 0) netFixedAssets = 50000; // Floor

  // Parse starting Date
  const startDateStr = historicalData.periods[lastIndex];
  let currentYear = parseInt(startDateStr.substring(0, 4));
  let currentMonth = parseInt(startDateStr.substring(5, 7));

  // Generate projections step by step
  for (let t = 0; t < forecastSteps; t++) {
    // Increment Dates
    if (periodType === 'monthly') {
      currentMonth++;
      if (currentMonth > 12) {
        currentMonth = 1;
        currentYear++;
      }
      projPeriods.push(`${currentYear}-${currentMonth.toString().padStart(2, '0')}`);
    } else if (periodType === 'quarterly') {
      currentMonth += 3;
      if (currentMonth > 12) {
        currentMonth -= 12;
        currentYear++;
      }
      const q = Math.ceil(currentMonth / 3);
      projPeriods.push(`${currentYear}-Q${q}`);
    } else {
      currentYear++;
      projPeriods.push(`${currentYear}`);
    }

    // 1. Revenue Projection
    const tRev = lastRevVal * (1 + revGrowthStep);
    projRev.push(tRev);
    lastRevVal = tRev;

    // 2. Customers & Orders Projection
    const tCust = Math.max(0, lastCustVal * (1 + custGrowthStep - churnStep));
    projCustomers.push(Math.round(tCust));
    lastCustVal = tCust;

    const tOrd = lastOrdVal * (tCust / (custHist && custHist[lastIndex] || 1));
    projOrders.push(Math.round(tOrd));
    lastOrdVal = tOrd;

    // 3. COGS Projection (driven by cogsRatio)
    const tCogs = tRev * (activeAssump.cogsRatio / 100);
    projCogs.push(tCogs);
    
    // Gross Profit
    const tGross = tRev - tCogs;
    projGrossProfit.push(tGross);

    // 4. OpEx Projection (scales with inflation/marketing offsets)
    const tOpex = lastOpexVal * (1 + inflationStep);
    projOpex.push(tOpex);
    lastOpexVal = tOpex;

    // 5. EBITDA
    const tEbitda = tGross - tOpex;
    projEbitda.push(tEbitda);

    // 6. Depreciation
    const tDeprec = (netFixedAssets + (tRev * capexRatio)) * depRateStep;
    projDeprec.push(tDeprec);

    // 7. EBIT & Tax
    const tEbit = tEbitda - tDeprec;
    projEbit.push(tEbit);

    const tTax = Math.max(0, tEbit * taxRate);
    projTax.push(tTax);

    // 8. Net Income
    const tNet = tEbit - tTax;
    projNetProfit.push(tNet);

    // 9. Balance Sheet Items & Working Capital
    // Accounts Receivable: DSO days
    const tAr = (activeAssump.dso / 365) * tRev * stepDivisor;
    projAr.push(tAr);

    // Accounts Payable: DPO days
    const tAp = (activeAssump.dpo / 365) * tCogs * stepDivisor;
    projAp.push(tAp);

    // Inventory: DIO days
    const tInv = (activeAssump.dio / 365) * tCogs * stepDivisor;
    projInventory.push(tInv);

    // 10. Cash Flow Statements
    // Operating Cash Flow (Indirect Method)
    const changeAr = tAr - lastArVal;
    const changeInv = tInv - lastInvVal;
    const changeAp = tAp - lastApVal;
    
    const tOcf = tNet + tDeprec - changeAr - changeInv + changeAp;
    projOcf.push(tOcf);

    // Investing Cash Flow (Capex)
    const tCapex = tRev * capexRatio;
    projIcf.push(-tCapex);

    // Net Cash Flow
    const netCashFlow = tOcf - tCapex; // Assuming Financing Cash Flow = 0
    const tCash = Math.max(0, lastCashVal + netCashFlow);
    projCash.push(tCash);

    // Track BS changes
    lastCashVal = tCash;
    lastArVal = tAr;
    lastApVal = tAp;
    lastInvVal = tInv;

    // Fixed Assets
    netFixedAssets = netFixedAssets + tCapex - tDeprec;
    
    // Balance Sheet Structure
    const totalCurrentAssets = tCash + tAr + tInv;
    const totalAssets = totalCurrentAssets + netFixedAssets;
    projAssets.push(totalAssets);

    const totalCurrentLiab = tAp;
    const totalLiab = totalCurrentLiab; // Assuming zero long term liabilities for simplicity
    projLiab.push(totalLiab);

    const totalEquity = totalAssets - totalLiab;
    projEquity.push(totalEquity);

    projFcf.push(tOcf - tCapex);
  }

  return {
    periods: projPeriods,
    metrics: {
      revenue: projRev,
      cogs: projCogs,
      grossProfit: projGrossProfit,
      opex: projOpex,
      ebitda: projEbitda,
      depreciation: projDeprec,
      ebit: projEbit,
      tax: projTax,
      profit: projNetProfit,
      cash: projCash,
      ar: projAr,
      ap: projAp,
      inventory: projInventory,
      assets: projAssets,
      liabilities: projLiab,
      equity: projEquity,
      customers: projCustomers,
      orders: projOrders,
      ocf: projOcf,
      icf: projIcf,
      fcf: projFcf
    }
  };
}

/**
 * Runs all three scenarios (Base, Optimistic, Pessimistic) side-by-side
 */
function runScenarioComparison(historicalData, assumptions, horizonMonths = 12) {
  // Base scenario is normal assumptions
  const base = runModelProjections(historicalData, assumptions, {}, 'monthly', horizonMonths);

  // Optimistic scenario
  const optAssump = {
    ...assumptions,
    revenueGrowth: assumptions.revenueGrowth + 5.0, // +5% annual growth
    cogsRatio: Math.max(10, assumptions.cogsRatio - 3.0), // Higher gross margin (lower COGS)
    customerGrowth: assumptions.customerGrowth + 4.0,
    churnRate: Math.max(0.5, assumptions.churnRate - 0.5)
  };
  const optimistic = runModelProjections(historicalData, optAssump, {}, 'monthly', horizonMonths);

  // Pessimistic scenario
  const pessAssump = {
    ...assumptions,
    revenueGrowth: assumptions.revenueGrowth - 8.0, // -8% growth
    cogsRatio: Math.min(90, assumptions.cogsRatio + 4.0), // Lower margin
    customerGrowth: Math.max(0, assumptions.customerGrowth - 5.0),
    churnRate: assumptions.churnRate + 1.5
  };
  const pessimistic = runModelProjections(historicalData, pessAssump, {}, 'monthly', horizonMonths);

  return {
    periods: base.periods,
    base,
    optimistic,
    pessimistic
  };
}

/**
 * Computes KPIs based on both historical and projected values
 */
function calculateKPIs(historicalData, projections, periodType) {
  const allPeriods = [...historicalData.periods, ...projections.periods];
  const rev = [...historicalData.metrics.revenue, ...projections.metrics.revenue];
  const cogs = [...historicalData.metrics.cogs, ...projections.metrics.cogs];
  const opex = [...historicalData.metrics.opex, ...projections.metrics.opex];
  const profit = [...historicalData.metrics.profit, ...projections.metrics.profit];
  const cash = [...historicalData.metrics.cash, ...projections.metrics.cash];
  const assets = [...historicalData.metrics.assets, ...projections.metrics.assets];
  const liab = [...historicalData.metrics.liabilities, ...projections.metrics.liabilities];
  const equity = [...historicalData.metrics.equity, ...projections.metrics.equity];
  const ar = [...historicalData.metrics.ar, ...projections.metrics.ar];
  const ap = [...historicalData.metrics.ap, ...projections.metrics.ap];
  const inv = [...historicalData.metrics.inventory, ...projections.metrics.inventory];
  const cust = [...historicalData.metrics.customers, ...projections.metrics.customers];
  const ord = [...historicalData.metrics.orders, ...projections.metrics.orders];

  const len = allPeriods.length;
  const histLen = historicalData.periods.length;
  
  // Setup standard arrays for return
  const revGrowth = new Array(len).fill(null);
  const grossMargin = new Array(len).fill(null);
  const netMargin = new Array(len).fill(null);
  const ebitdaMargin = new Array(len).fill(null);
  const roa = new Array(len).fill(null);
  const roe = new Array(len).fill(null);
  const curRatio = new Array(len).fill(null);
  const quickRatio = new Array(len).fill(null);
  const debtToEquity = new Array(len).fill(null);
  const wCap = new Array(len).fill(null);

  // Safe checks for Balance Sheet data
  const hasBalanceSheet = assets.some(v => v > 0) && equity.some(v => v > 0);

  for (let i = 0; i < len; i++) {
    const r = rev[i];
    const c = cogs[i];
    const o = opex[i];
    const p = profit[i];
    const gp = r - c;
    const ebitda = gp - o;

    // Growth YoY or MoM depending on period type
    if (i > 0 && rev[i-1] > 0) {
      revGrowth[i] = ((r - rev[i-1]) / rev[i-1]) * 100;
    }

    // Profitability
    if (r > 0) {
      grossMargin[i] = (gp / r) * 100;
      netMargin[i] = (p / r) * 100;
      ebitdaMargin[i] = (ebitda / r) * 100;
    }

    // BS Metrics
    if (hasBalanceSheet) {
      const ast = assets[i] || 0;
      const eq = equity[i] || 1;
      const lb = liab[i] || 0;
      const cashVal = cash[i] || 0;
      const arVal = ar[i] || 0;
      const apVal = ap[i] || 0;
      const invVal = inv[i] || 0;

      if (ast > 0) roa[i] = (p / ast) * 100;
      if (eq > 0) roe[i] = (p / eq) * 100;
      
      // Current ratio (Current Assets = Cash + AR + Inv, Current Liab = AP)
      const curAst = cashVal + arVal + invVal;
      const curLiab = apVal || 1; 
      curRatio[i] = curAst / curLiab;
      quickRatio[i] = (cashVal + arVal) / curLiab;
      debtToEquity[i] = lb / eq;
      wCap[i] = curAst - curLiab;
    }
  }

  // Calculate NPV and IRR of Projected Free Cash Flows (using WACC as discount rate)
  const projFcf = projections.metrics.fcf;
  const wacc = projections.wacc || 9.0;
  
  // Compute NPV
  let npv = 0;
  for (let t = 0; t < projFcf.length; t++) {
    let discountPeriod = (t + 1);
    if (periodType === 'monthly') discountPeriod /= 12;
    if (periodType === 'quarterly') discountPeriod /= 4;
    npv += projFcf[t] / Math.pow(1 + (wacc / 100), discountPeriod);
  }

  // Compute IRR using Newton-Raphson approximation
  const calculateIRR = (cashflows) => {
    let guess = 0.1;
    const maxIter = 1000;
    const precision = 0.00001;

    for (let i = 0; i < maxIter; i++) {
      let npv = 0;
      let dNpv = 0; // Derivative of NPV
      for (let t = 0; t < cashflows.length; t++) {
        const period = t + 1;
        npv += cashflows[t] / Math.pow(1 + guess, period);
        dNpv -= period * cashflows[t] / Math.pow(1 + guess, period + 1);
      }
      
      // Prevent divide by zero
      if (Math.abs(dNpv) < 1e-12) break;

      const nextGuess = guess - npv / dNpv;
      if (Math.abs(nextGuess - guess) < precision) {
        return nextGuess * 100; // Return in percent
      }
      guess = nextGuess;
    }
    return null;
  };
  
  // We need initial negative outflow for true IRR calculation, let's prepend historical Capex or start cash
  const irrFlows = [-npv * 0.8, ...projFcf]; // Approximated Initial investment
  const irr = calculateIRR(irrFlows);

  // SaaS KPIs (LTV/CAC, Churn, ARPU)
  let ltv = null;
  let cac = null;
  let ltvCacRatio = null;
  let arpu = null;
  
  const lastProjIndex = projections.periods.length - 1;
  const pRev = projections.metrics.revenue[lastProjIndex];
  const pCust = projections.metrics.customers[lastProjIndex];
  const pOpex = projections.metrics.opex[lastProjIndex];
  
  if (pCust > 0) {
    arpu = pRev / pCust;
    const gmPercent = (grossMargin[len - 1] || 70) / 100;
    const monthlyChurn = (projections.churnRate || 2) / 100;
    
    // Monthly LTV = ARPU * Gross Margin / Monthly Churn
    ltv = arpu * gmPercent / (periodType === 'monthly' ? monthlyChurn : monthlyChurn * 3);
    
    // CAC Approximation: assume 30% of OpEx goes to marketing/sales
    const marketingSpend = pOpex * 0.3;
    const newCustEstimate = pCust * ((projections.customerGrowth || 3) / 100);
    cac = newCustEstimate > 0 ? (marketingSpend / newCustEstimate) : 100;
    
    if (cac > 0) {
      ltvCacRatio = ltv / cac;
    }
  }

  return {
    revGrowth,
    grossMargin,
    netMargin,
    ebitdaMargin,
    roa,
    roe,
    curRatio,
    quickRatio,
    debtToEquity,
    workingCapital: wCap,
    npv,
    irr,
    ltv,
    cac,
    ltvCacRatio,
    arpu,
    hasBalanceSheet
  };
}
