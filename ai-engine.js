/**
 * FP&A AI Financial Insights and Strategic Recommendations Generator
 */

function generateAIInsights(historicalData, projections, kpis) {
  const rev = historicalData.metrics.revenue;
  const cogs = historicalData.metrics.cogs;
  const opex = historicalData.metrics.opex;
  const profit = historicalData.metrics.profit;
  const cash = historicalData.metrics.cash;
  const cust = historicalData.metrics.customers;
  const periods = historicalData.periods;
  
  const lastIndex = rev.length - 1;
  const startRev = rev[0] || 1;
  const endRev = rev[lastIndex] || 1;
  const startProfit = profit[0] || 0;
  const endProfit = profit[lastIndex] || 0;
  
  const totalPeriods = periods.length;
  
  // Format currencies helper
  const fmt = (val) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);
  const pct = (val) => val !== null && val !== undefined ? `${val.toFixed(1)}%` : 'N/A';

  // 1. Profitability Trends Analysis
  const avgMargin = kpis.grossMargin.slice(0, totalPeriods).reduce((a, b) => a + (b || 0), 0) / totalPeriods;
  const avgNetMargin = kpis.netMargin.slice(0, totalPeriods).reduce((a, b) => a + (b || 0), 0) / totalPeriods;
  
  let profitabilityTrend = `Gross margins are solid, averaging **${pct(avgMargin)}** over the historical record, with net margins settling near **${pct(avgNetMargin)}**. `;
  if (avgNetMargin < 0) {
    profitabilityTrend += "The business is currently operating at a net loss, representing a critical burn rate. Growth must be capitalized with cost control to achieve operational leverage.";
  } else if (avgNetMargin > 15) {
    profitabilityTrend += "Profitability levels are strong, reflecting premium pricing power and a highly optimized delivery/COGS cost structure.";
  } else {
    profitabilityTrend += "The business retains a stable margin structure, but optimization of operating overheads is required to expand net earnings.";
  }

  // 2. Revenue Drivers Analysis
  const revGrowthTotal = ((endRev - startRev) / startRev) * 100;
  let revenueDrivers = `Historical revenues expanded from **${fmt(startRev)}** to **${fmt(endRev)}**, representing a growth trajectory of **${pct(revGrowthTotal)}** over the observed periods. `;
  
  if (cust && cust[lastIndex] > 0 && cust[0] > 0) {
    const custGrowth = ((cust[lastIndex] - cust[0]) / cust[0]) * 100;
    const startARPU = startRev / cust[0];
    const endARPU = endRev / cust[lastIndex];
    revenueDrivers += `Growth was driven primarily by a **${pct(custGrowth)}** expansion of the active customer base, accompanied by shifts in Average Revenue Per User (ARPU) from **${fmt(startARPU)}** to **${fmt(endARPU)}**.`;
  } else {
    revenueDrivers += "The primary revenue expansion reflects increased purchase volumes or transaction counts. Expanding sales channels and product lines will help consolidate this trajectory.";
  }

  // 3. Cost and Expense Drivers
  const startCogsRatio = (cogs[0] / startRev) * 100;
  const endCogsRatio = (cogs[lastIndex] / endRev) * 100;
  const opexChange = opex[lastIndex] > opex[0] ? ((opex[lastIndex] - opex[0]) / opex[0]) * 100 : 0;
  
  let costDrivers = `Cost of Goods Sold (COGS) as a percentage of revenue moved from **${pct(startCogsRatio)}** to **${pct(endCogsRatio)}**. `;
  if (endCogsRatio > startCogsRatio) {
    costDrivers += `Gross margins compressed due to escalating delivery costs or unit supplier hikes. OpEx expanded by **${pct(opexChange)}**, indicating rising operational overheads.`;
  } else {
    costDrivers += `Cost of sales efficiency improved, supporting expansion of gross margin. Operating expenses changed by **${pct(opexChange)}**, suggesting controlled administrative and fixed costs scaling.`;
  }

  // 4. Liquidity & Operational Efficiency (DSO, Cash Runway)
  let liquidityInsight = "";
  if (kpis.hasBalanceSheet) {
    const currentRatio = kpis.curRatio[totalPeriods - 1] || 1;
    const workingCapital = kpis.workingCapital[totalPeriods - 1] || 0;
    liquidityInsight = `The current ratio stands at **${currentRatio.toFixed(2)}** with working capital of **${fmt(workingCapital)}**. `;
    
    if (currentRatio < 1.2) {
      liquidityInsight += "Liquidity is constrained. A low current ratio indicates potential pressure in covering short-term accounts payable obligations.";
    } else if (currentRatio > 2.2) {
      liquidityInsight += "The balance sheet holds strong liquidity, though excessively high ratios indicate cash is idle rather than redeployed for high-return business assets.";
    } else {
      liquidityInsight += "Short-term assets adequately cover current obligations, indicating sound capital buffer and liquidity levels.";
    }
  } else {
    // Fallback based on cash balance and opex
    const avgMonthlyOpex = opex.reduce((a, b) => a + b, 0) / totalPeriods;
    const lastCash = cash[lastIndex] || 0;
    const runwayMonths = avgMonthlyOpex > 0 ? (lastCash / avgMonthlyOpex) : 0;
    
    liquidityInsight = `Estimated cash runway is **${runwayMonths.toFixed(1)} months** based on a cash balance of **${fmt(lastCash)}** and average historical monthly operating spend of **${fmt(avgMonthlyOpex)}**. `;
    if (runwayMonths < 6 && runwayMonths > 0) {
      liquidityInsight += "Runway is critical. Steps must be taken to secure additional financing or implement aggressive expense reductions.";
    } else {
      liquidityInsight += "Capital buffers are adequate to maintain short-term operations without immediate solvency concerns.";
    }
  }

  // 5. Risks
  const risks = [];
  if (avgNetMargin < 0) {
    risks.push({
      title: "Negative Net Earnings (Cash Burn)",
      desc: "Operating overheads exceed revenue. At current growth rates, cash reserves will continue to deplete, threatening long-term solvency."
    });
  }
  if (kpis.hasBalanceSheet) {
    const debtRatio = kpis.debtToEquity[totalPeriods - 1] || 0;
    if (debtRatio > 1.8) {
      risks.push({
        title: "High Debt Leverage",
        desc: `Debt-to-Equity is elevated at ${debtRatio.toFixed(2)}. High fixed debt servicing charges expose the company to cash flow volatility.`
      });
    }
  }
  if (projections.churnRate > 4) {
    risks.push({
      title: "Elevated Customer Churn Rate",
      desc: `A monthly churn rate of ${pct(projections.churnRate)} erodes growth. High acquisition spending is wasted if customers drop off quickly.`
    });
  }
  if (risks.length === 0) {
    risks.push({
      title: "Forecast Variance Risk",
      desc: "While historical metrics are robust, projections rely on stable growth assumptions. Sudden macroeconomic shifts (inflation, supply bottlenecks) represent risk variables."
    });
  }

  return {
    profitabilityTrend,
    revenueDrivers,
    costDrivers,
    liquidityInsight,
    risks
  };
}

function generateAIRecommendations(historicalData, projections, kpis) {
  const rev = historicalData.metrics.revenue;
  const cogs = historicalData.metrics.cogs;
  const opex = historicalData.metrics.opex;
  const lastIndex = rev.length - 1;

  const currentGrossMargin = ((rev[lastIndex] - cogs[lastIndex]) / rev[lastIndex]) * 100;
  const currentOpexRatio = (opex[lastIndex] / rev[lastIndex]) * 100;
  
  const recommendations = [];

  // Rec 1: Gross Margin
  if (currentGrossMargin < 60) {
    recommendations.push({
      title: "Optimize Cost of Goods Sold (COGS)",
      desc: `Your gross margin is currently at ${currentGrossMargin.toFixed(1)}%. We recommend negotiating bulk pricing with core suppliers, reviewing delivery logistics, or auditing manufacturing wastage to target a 65%+ margin ceiling.`,
      icon: "recom-icon-warning",
      impact: "High Impact"
    });
  } else {
    recommendations.push({
      title: "Optimize Price Tiers & Bundles",
      desc: "With a healthy gross margin, implement value-based upsells, add-on features, and enterprise product tiers to increase Average Order Value (AOV) and lifetime value.",
      icon: "recom-icon-purple",
      impact: "Medium Impact"
    });
  }

  // Rec 2: OpEx Optimization
  if (currentOpexRatio > 40) {
    recommendations.push({
      title: "Audit Operating Expenses",
      desc: `OpEx absorbs ${currentOpexRatio.toFixed(1)}% of top-line revenues. Review administrative overheads, unused SaaS subscriptions, and non-core staff spending. Implementing zero-based budgeting could recover significant cash flow.`,
      icon: "recom-icon-warning",
      impact: "High Impact"
    });
  } else {
    recommendations.push({
      title: "Invest in Customer Acquisition (CAC)",
      desc: "Low operating overheads indicate capacity to expand marketing budgets. Increase capital allocations to high-performing digital channels to accelerate growth velocities.",
      icon: "recom-icon-success",
      impact: "Medium Impact"
    });
  }

  // Rec 3: Working Capital DSO
  const dso = projections.dso || 30;
  if (dso > 45) {
    recommendations.push({
      title: "Improve Accounts Receivable Collection",
      desc: `Average Days Sales Outstanding (DSO) is currently high at ${dso} days. Shorten payment cycles by offering early payment discounts (e.g., 2/10 net 30), automating collections follow-ups, and restricting credit terms on slow-paying accounts.`,
      icon: "recom-icon-warning",
      impact: "High Impact"
    });
  } else {
    recommendations.push({
      title: "Optimize Supplier Payment Schedule",
      desc: "Maintain your strong collections record, but consider pushing Accounts Payable (AP) terms with suppliers to net-45 or net-60 to preserve cash buffers on the balance sheet.",
      icon: "recom-icon-purple",
      impact: "Low Impact"
    });
  }

  // Rec 4: Inventory (DIO)
  const dio = projections.dio || 30;
  if (dio > 60) {
    recommendations.push({
      title: "Liquidate Slow-Moving Inventory",
      desc: `Days Inventory Outstanding (DIO) is ${dio} days, indicating excess cash is locked in warehouses. Run seasonal promotions or wholesale discounts to liquidate aged inventory and optimize warehouse carrying costs.`,
      icon: "recom-icon-warning",
      impact: "Medium Impact"
    });
  }

  // Rec 5: Churn Prevention
  if (projections.churnRate > 3) {
    recommendations.push({
      title: "Enhance Customer Retention Program",
      desc: `Your churn rate is at ${projections.churnRate.toFixed(1)}% monthly. Implement customer success check-ins, launch loyalty reward systems, and analyze product usage drops to catch churn-risk accounts before contract end.`,
      icon: "recom-icon-warning",
      impact: "High Impact"
    });
  }

  return recommendations;
}
