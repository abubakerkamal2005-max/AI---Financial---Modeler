/**
 * Financial Calculators Implementation Module
 */

const FinancialCalculators = {
  // 1. ROI Calculator
  calcROI: (investment, returnVal) => {
    if (investment <= 0) return 0;
    const netReturn = returnVal - investment;
    const roi = (netReturn / investment) * 100;
    return {
      result: roi,
      breakdown: {
        "Net Return": netReturn,
        "ROI Percent": roi
      }
    };
  },

  // 2. ROE Calculator
  calcROE: (netIncome, equity) => {
    if (equity <= 0) return 0;
    const roe = (netIncome / equity) * 100;
    return {
      result: roe,
      breakdown: {
        "Net Income": netIncome,
        "Total Equity": equity,
        "ROE Percent": roe
      }
    };
  },

  // 3. ROA Calculator
  calcROA: (netIncome, assets) => {
    if (assets <= 0) return 0;
    const roa = (netIncome / assets) * 100;
    return {
      result: roa,
      breakdown: {
        "Net Income": netIncome,
        "Total Assets": assets,
        "ROA Percent": roa
      }
    };
  },

  // 4. NPV Calculator
  calcNPV: (discountRate, initialInvestment, cashFlows) => {
    const rate = discountRate / 100;
    let npv = -initialInvestment;
    const periodVals = {};
    
    cashFlows.forEach((cf, idx) => {
      const pv = cf / Math.pow(1 + rate, idx + 1);
      npv += pv;
      periodVals[`Year ${idx + 1} PV`] = pv;
    });

    return {
      result: npv,
      breakdown: {
        "Initial Outflow": -initialInvestment,
        "Sum of PV of Cash Flows": npv + initialInvestment,
        "Net Present Value (NPV)": npv,
        ...periodVals
      }
    };
  },

  // 5. IRR Calculator
  calcIRR: (initialInvestment, cashFlows) => {
    const flows = [-initialInvestment, ...cashFlows];
    let guess = 0.1;
    const maxIter = 1000;
    const precision = 0.00001;
    let irr = null;

    for (let i = 0; i < maxIter; i++) {
      let npv = 0;
      let dNpv = 0;
      for (let t = 0; t < flows.length; t++) {
        npv += flows[t] / Math.pow(1 + guess, t);
        dNpv -= t * flows[t] / Math.pow(1 + guess, t + 1);
      }
      
      if (Math.abs(dNpv) < 1e-12) break;

      const nextGuess = guess - npv / dNpv;
      if (Math.abs(nextGuess - guess) < precision) {
        irr = nextGuess * 100;
        break;
      }
      guess = nextGuess;
    }

    return {
      result: irr,
      breakdown: {
        "Cash Flows Analyzed": flows.length,
        "Estimated IRR": irr
      }
    };
  },

  // 6. CAGR Calculator
  calcCAGR: (beginningValue, endingValue, years) => {
    if (beginningValue <= 0 || endingValue <= 0 || years <= 0) return 0;
    const cagr = (Math.pow(endingValue / beginningValue, 1 / years) - 1) * 100;
    return {
      result: cagr,
      breakdown: {
        "Total Return multiplier": endingValue / beginningValue,
        "CAGR Percent": cagr
      }
    };
  },

  // 7. Break-even Analysis
  calcBreakEven: (fixedCosts, sellingPrice, variableCostPerUnit) => {
    const contributionMargin = sellingPrice - variableCostPerUnit;
    if (contributionMargin <= 0) {
      return {
        result: null,
        breakdown: { "Error": "Selling price must exceed variable cost per unit" }
      };
    }
    const units = fixedCosts / contributionMargin;
    const revenue = units * sellingPrice;
    
    return {
      result: units,
      breakdown: {
        "Contribution Margin": contributionMargin,
        "Break-even Units": units,
        "Break-even Revenue": revenue
      }
    };
  },

  // 8. Loan Amortization Calculator
  calcLoan: (principal, annualRate, termYears) => {
    if (principal <= 0 || annualRate < 0 || termYears <= 0) return 0;
    const monthlyRate = (annualRate / 100) / 12;
    const totalPayments = termYears * 12;
    
    let monthlyPayment = 0;
    if (monthlyRate === 0) {
      monthlyPayment = principal / totalPayments;
    } else {
      monthlyPayment = principal * (monthlyRate * Math.pow(1 + monthlyRate, totalPayments)) / (Math.pow(1 + monthlyRate, totalPayments) - 1);
    }
    
    const totalRepay = monthlyPayment * totalPayments;
    const totalInterest = totalRepay - principal;

    return {
      result: monthlyPayment,
      breakdown: {
        "Monthly Payment": monthlyPayment,
        "Total Payments Count": totalPayments,
        "Total Principal Paid": principal,
        "Total Interest Paid": totalInterest,
        "Total Out-of-pocket Cost": totalRepay
      }
    };
  },

  // 9. Future Value Calculator
  calcFV: (pv, rate, periods) => {
    const r = rate / 100;
    const fv = pv * Math.pow(1 + r, periods);
    return {
      result: fv,
      breakdown: {
        "Starting Principal (PV)": pv,
        "Future Value (FV)": fv,
        "Total Interest Earned": fv - pv
      }
    };
  },

  // 10. Present Value Calculator
  calcPV: (fv, rate, periods) => {
    const r = rate / 100;
    const pv = fv / Math.pow(1 + r, periods);
    return {
      result: pv,
      breakdown: {
        "Target Future Value (FV)": fv,
        "Required Deposit (PV)": pv,
        "Discount Amount": fv - pv
      }
    };
  },

  // 11. Compound Interest Calculator
  calcCompoundInterest: (principal, annualRate, years, compoundsPerYear) => {
    const p = principal;
    const r = annualRate / 100;
    const t = years;
    const n = compoundsPerYear;
    
    const amount = p * Math.pow(1 + (r / n), n * t);
    const interest = amount - p;

    return {
      result: amount,
      breakdown: {
        "Initial Deposit": p,
        "Accumulated Balance": amount,
        "Total Compound Interest": interest
      }
    };
  },

  // 12. Discounted Cash Flow (DCF) Calculator
  calcDCF: (initialFCF, growthRate, wacc, perpetuityGrowth, years) => {
    const r = wacc / 100;
    const g = growthRate / 100;
    const pg = perpetuityGrowth / 100;
    
    let sumPV = 0;
    let currentFCF = initialFCF;
    const projectedFlows = [];
    const pvFlows = [];

    // 1. Forecast Cash Flows and Discount them
    for (let t = 1; t <= years; t++) {
      currentFCF = currentFCF * (1 + g);
      const pv = currentFCF / Math.pow(1 + r, t);
      sumPV += pv;
      projectedFlows.push(currentFCF);
      pvFlows.push(pv);
    }

    // 2. Terminal Value (Gordon Growth Model at the end of forecast period)
    const terminalValue = (currentFCF * (1 + pg)) / (r - pg);
    const pvTerminalValue = terminalValue / Math.pow(1 + r, years);
    const enterpriseValue = sumPV + pvTerminalValue;

    const breakdown = {
      "Sum of PV (Forecast Period)": sumPV,
      "Terminal Value (TV)": terminalValue,
      "PV of Terminal Value": pvTerminalValue,
      "Enterprise Value (DCF)": enterpriseValue
    };

    projectedFlows.forEach((f, idx) => {
      breakdown[`Year ${idx + 1} Projected FCF`] = f;
      breakdown[`Year ${idx + 1} PV of FCF`] = pvFlows[idx];
    });

    return {
      result: enterpriseValue,
      breakdown
    };
  }
};
