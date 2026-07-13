/**
 * AI Financial Modeling Data Parser & Intelligent Mapper
 */

const FIELD_ALIASES = {
  revenue: ['revenue', 'sales', 'turnover', 'receipts', 'bookings', 'top line', 'net sales', 'total income'],
  cogs: ['cogs', 'cost of goods', 'cost of sales', 'cost of goods sold', 'product cost', 'materials cost', 'variable cost'],
  opex: ['opex', 'operating expenses', 'operating expense', 'overheads', 'general and admin', 'salaries', 'salary', 'marketing', 'rent', 'expenses', 'fixed costs', 'sg&a'],
  profit: ['net profit', 'net income', 'net earnings', 'bottom line', 'profit', 'earnings'],
  quantity: ['qty', 'quantity', 'volume', 'units', 'count', 'orders', 'transaction count', 'sales count'],
  price: ['price', 'unit price', 'rate', 'unit cost'],
  customer: ['customer', 'client', 'subscriber', 'user', 'customer id', 'customer name', 'customer email'],
  product: ['product', 'item', 'sku', 'merchandise', 'description', 'product name'],
  order: ['order', 'transaction id', 'invoice number', 'invoice id', 'order id', 'order number'],
  date: ['date', 'day', 'month', 'year', 'time', 'timestamp', 'period', 'date key'],
  discount: ['discount', 'rebate', 'markdown', 'discount amount'],
  tax: ['tax', 'vat', 'gst', 'sales tax', 'taxes'],
  inventory: ['inventory', 'stock', 'stock level', 'end stock', 'ending inventory', 'inventory value'],
  assets: ['assets', 'total assets', 'current assets', 'fixed assets'],
  liabilities: ['liabilities', 'total liabilities', 'current liabilities', 'long term liabilities'],
  equity: ['equity', 'total equity', 'shareholder equity', 'owners equity', 'retained earnings'],
  cash: ['cash', 'cash balance', 'cash and equivalents', 'bank balance', 'cash equivalents'],
  ar: ['accounts receivable', 'ar', 'debtors', 'receivables'],
  ap: ['accounts payable', 'ap', 'creditors', 'payables']
};

/**
 * Normalizes a header string for alias comparison
 */
function normalizeHeader(str) {
  if (!str) return '';
  return str.toString()
    .toLowerCase()
    .replace(/[_-]/g, ' ')
    .replace(/[^\w\s]/g, '')
    .trim();
}

/**
 * Map raw headers to standardized keys
 */
function mapHeadersToFields(headers) {
  const mapping = {};
  const detectedKeys = new Set();

  headers.forEach((header, index) => {
    const norm = normalizeHeader(header);
    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      if (aliases.includes(norm) || norm === field) {
        mapping[field] = index;
        detectedKeys.add(field);
        break;
      }
    }
  });

  // Fuzzy fallback: check if any alias is contained inside the normalized header
  headers.forEach((header, index) => {
    const norm = normalizeHeader(header);
    // Skip if already mapped
    const alreadyMapped = Object.values(mapping).includes(index);
    if (alreadyMapped) return;

    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      if (detectedKeys.has(field)) continue; // Keep first match
      
      const matched = aliases.some(alias => norm.includes(alias));
      if (matched) {
        mapping[field] = index;
        detectedKeys.add(field);
        break;
      }
    }
  });

  return mapping;
}

/**
 * Helper to parse a date to YYYY-MM
 */
function parseDateToKey(dateVal) {
  if (!dateVal) return 'Unknown';
  
  // Handle Excel Serial Numbers if SheetJS parsed them as numbers
  if (typeof dateVal === 'number' && dateVal > 30000) {
    const date = new Date((dateVal - 25569) * 86400 * 1000);
    return date.toISOString().substring(0, 7);
  }

  const str = dateVal.toString().trim();
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    return d.toISOString().substring(0, 7); // "YYYY-MM"
  }

  // Attempt regex parsing for common formats like "Jan-24" or "Jan 24" or "01/2024"
  const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const cleanStr = str.toLowerCase();
  
  for (let i = 0; i < 12; i++) {
    if (cleanStr.includes(monthNames[i])) {
      const matchYear = cleanStr.match(/\b(20)?(2\d|1\d)\b/);
      if (matchYear) {
        const yr = matchYear[0].length === 2 ? '20' + matchYear[0] : matchYear[0];
        const m = (i + 1).toString().padStart(2, '0');
        return `${yr}-${m}`;
      }
    }
  }

  const slashMatch = cleanStr.match(/(\d{1,2})[\/\-](\d{4}|\d{2})/);
  if (slashMatch) {
    let m = slashMatch[1].padStart(2, '0');
    let y = slashMatch[2];
    if (y.length === 2) y = '20' + y;
    // Check if month and year are swapped
    if (parseInt(m) > 12) {
      const temp = m;
      m = y.padStart(2, '0');
      y = temp;
    }
    return `${y}-${m}`;
  }

  return 'Unknown';
}

/**
 * Main parser entry point. Takes raw 2D array from CSV/Excel.
 */
function parseFinancialDataset(rawRows) {
  if (!rawRows || rawRows.length < 2) {
    throw new Error("Dataset is empty or has too few rows to analyze.");
  }

  // 1. Identify layout orientation (Rows as Accounts vs Rows as Transactions)
  // Let's inspect the headers (first row)
  const firstRow = rawRows[0];
  
  // If first row has columns like Jan-24, Feb-24, etc. and column 0 has text like "Revenue"
  // It's a transposed table: Columns are dates, Rows are metrics.
  let isTransposed = false;
  let dateColumnsIndices = [];
  
  firstRow.forEach((val, idx) => {
    if (idx > 0 && val && parseDateToKey(val) !== 'Unknown') {
      dateColumnsIndices.push(idx);
    }
  });

  if (dateColumnsIndices.length > 2 && isNaN(Number(firstRow[0]))) {
    isTransposed = true;
  }

  // Fallback check for transposed sheets: if first column has typical accounting titles
  if (!isTransposed) {
    let typicalAccountingRowMatches = 0;
    rawRows.forEach(row => {
      if (row && row[0]) {
        const norm = normalizeHeader(row[0]);
        for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
          if (aliases.includes(norm) || norm === field) {
            typicalAccountingRowMatches++;
            break;
          }
        }
      }
    });

    if (typicalAccountingRowMatches >= 2) {
      isTransposed = true;
      dateColumnsIndices = [];
      for (let idx = 1; idx < firstRow.length; idx++) {
        dateColumnsIndices.push(idx);
      }
    }
  }

  if (isTransposed) {
    return parseTransposedData(rawRows, dateColumnsIndices);
  }

  // standard structure: Rows are Transactions or rows are month records.
  return parseStandardRows(rawRows);
}

/**
 * Standard rows parser: Rows represent months or transaction events.
 */
function parseStandardRows(rawRows) {
  const headers = [...rawRows[0]]; // Clone headers so we don't mutate original array
  const mapping = mapHeadersToFields(headers);
  const dataRows = rawRows.slice(1);

  // Check critical fields
  let hasDate = 'date' in mapping;
  const hasRevenue = 'revenue' in mapping;
  const hasPrice = 'price' in mapping;
  const hasQty = 'quantity' in mapping;

  // Fallback for missing Date column in standard rows: Generate chronological indices!
  if (!hasDate) {
    const dateIdx = headers.length;
    headers.push('Date');
    mapping.date = dateIdx;
    
    dataRows.forEach((row, i) => {
      const year = 2025 + Math.floor(i / 12);
      const month = (i % 12) + 1;
      row[dateIdx] = `${year}-${month.toString().padStart(2, '0')}`;
    });
    hasDate = true;
  }

  // Determine if it is transactional data or periodic time-series
  // If we have Product / Customer columns OR duplicate dates, it is Transactional.
  const datesSet = new Set();
  let duplicateDates = false;
  let hasCustomerOrProduct = 'customer' in mapping || 'product' in mapping;

  for (let i = 0; i < Math.min(dataRows.length, 100); i++) {
    const row = dataRows[i];
    const dateKey = parseDateToKey(row[mapping.date]);
    if (dateKey !== 'Unknown') {
      if (datesSet.has(dateKey)) {
        duplicateDates = true;
      }
      datesSet.add(dateKey);
    }
  }

  const isTransactional = duplicateDates || hasCustomerOrProduct;
  
  // Standardize bucket metrics grouped by Month (YYYY-MM)
  const monthlyData = {};

  dataRows.forEach(row => {
    const rawDate = row[mapping.date];
    const monthKey = parseDateToKey(rawDate);
    if (monthKey === 'Unknown') return; // Skip invalid dates

    if (!monthlyData[monthKey]) {
      monthlyData[monthKey] = {
        revenue: 0,
        cogs: 0,
        opex: 0,
        profit: 0,
        quantity: 0,
        orders: 0,
        discount: 0,
        tax: 0,
        inventory: 0,
        assets: 0,
        liabilities: 0,
        equity: 0,
        cash: 0,
        ar: 0,
        ap: 0,
        customerIds: new Set()
      };
    }

    const bucket = monthlyData[monthKey];
    bucket.orders++;

    // Safe parsing numbers
    const getNum = (field) => {
      if (!(field in mapping)) return 0;
      const val = row[mapping[field]];
      if (val === undefined || val === null) return 0;
      const num = parseFloat(val.toString().replace(/[\$,\s]/g, ''));
      return isNaN(num) ? 0 : num;
    };

    // Calculate details
    let rev = getNum('revenue');
    let cost = getNum('cogs');
    const qty = getNum('quantity');
    const prc = getNum('price');
    const disc = getNum('discount');
    const tx = getNum('tax');

    // Calculate revenue if price/qty exists but revenue doesn't
    if (rev === 0 && prc > 0 && qty > 0) {
      rev = (prc * qty) - disc;
    }
    // Calculate cost if COGS empty but variable pricing models exist
    // If we have cost columns
    if (cost === 0 && 'cogs' in mapping) {
      cost = getNum('cogs');
    }

    bucket.revenue += rev;
    bucket.cogs += cost;
    bucket.opex += getNum('opex');
    bucket.profit += getNum('profit');
    bucket.quantity += qty;
    bucket.discount += disc;
    bucket.tax += tx;
    bucket.inventory = Math.max(bucket.inventory, getNum('inventory')); // Use latest/max stock in month
    
    // Balance Sheet items - track last value in the month
    if ('assets' in mapping) bucket.assets = getNum('assets');
    if ('liabilities' in mapping) bucket.liabilities = getNum('liabilities');
    if ('equity' in mapping) bucket.equity = getNum('equity');
    if ('cash' in mapping) bucket.cash = getNum('cash');
    if ('ar' in mapping) bucket.ar = getNum('ar');
    if ('ap' in mapping) bucket.ap = getNum('ap');

    // Customers tracking
    if ('customer' in mapping) {
      const cust = row[mapping.customer];
      if (cust !== undefined && cust !== null && cust !== '') {
        bucket.customerIds.add(cust.toString());
      }
    }
  });

  // Sort months chronologically
  const sortedMonths = Object.keys(monthlyData).sort();
  if (sortedMonths.length === 0) {
    throw new Error("Could not parse any valid periodic date keys from the Date column.");
  }

  // Structure the final returns
  const result = {
    periods: sortedMonths,
    metrics: {
      revenue: [],
      cogs: [],
      opex: [],
      profit: [],
      quantity: [],
      orders: [],
      discount: [],
      tax: [],
      inventory: [],
      assets: [],
      liabilities: [],
      equity: [],
      cash: [],
      ar: [],
      ap: [],
      customers: []
    },
    dataType: isTransactional ? 'transactional' : 'time_series',
    detectedFields: Object.keys(mapping),
    missingFields: Object.keys(FIELD_ALIASES).filter(k => !(k in mapping)),
    rawSummary: {
      rows: rawRows.length,
      cols: headers.length
    }
  };

  sortedMonths.forEach(m => {
    const bucket = monthlyData[m];
    
    // For profit, if it is 0 and we have revenue & costs, compute it
    let profit = bucket.profit;
    if (profit === 0 && bucket.revenue > 0) {
      profit = bucket.revenue - bucket.cogs - bucket.opex;
    }

    result.metrics.revenue.push(bucket.revenue);
    result.metrics.cogs.push(bucket.cogs);
    result.metrics.opex.push(bucket.opex);
    result.metrics.profit.push(profit);
    result.metrics.quantity.push(bucket.quantity);
    result.metrics.orders.push(bucket.orders);
    result.metrics.discount.push(bucket.discount);
    result.metrics.tax.push(bucket.tax);
    result.metrics.inventory.push(bucket.inventory);
    result.metrics.assets.push(bucket.assets);
    result.metrics.liabilities.push(bucket.liabilities);
    result.metrics.equity.push(bucket.equity);
    result.metrics.cash.push(bucket.cash);
    result.metrics.ar.push(bucket.ar);
    result.metrics.ap.push(bucket.ap);
    result.metrics.customers.push(bucket.customerIds.size || Math.round(bucket.orders * 0.8)); // Fallback approximation
  });

  return result;
}

/**
 * Transposed sheet parser: Columns represent dates (e.g. "Account", "Jan-24", "Feb-24", "Mar-24")
 */
function parseTransposedData(rawRows, dateColumnIndices) {
  const firstRow = rawRows[0];
  const periods = dateColumnIndices.map((colIdx, i) => {
    let pKey = parseDateToKey(firstRow[colIdx]);
    if (pKey === 'Unknown') {
      const year = 2025 + Math.floor(i / 12);
      const month = (i % 12) + 1;
      pKey = `${year}-${month.toString().padStart(2, '0')}`;
    }
    return pKey;
  });

  const result = {
    periods: periods,
    metrics: {
      revenue: new Array(periods.length).fill(0),
      cogs: new Array(periods.length).fill(0),
      opex: new Array(periods.length).fill(0),
      profit: new Array(periods.length).fill(0),
      quantity: new Array(periods.length).fill(0),
      orders: new Array(periods.length).fill(0),
      discount: new Array(periods.length).fill(0),
      tax: new Array(periods.length).fill(0),
      inventory: new Array(periods.length).fill(0),
      assets: new Array(periods.length).fill(0),
      liabilities: new Array(periods.length).fill(0),
      equity: new Array(periods.length).fill(0),
      cash: new Array(periods.length).fill(0),
      ar: new Array(periods.length).fill(0),
      ap: new Array(periods.length).fill(0),
      customers: new Array(periods.length).fill(0)
    },
    dataType: 'financial_statement',
    detectedFields: [],
    missingFields: [],
    rawSummary: {
      rows: rawRows.length,
      cols: firstRow.length
    }
  };

  const detectedFieldsSet = new Set();

  rawRows.forEach((row, rowIdx) => {
    if (rowIdx === 0) return; // Skip headers
    
    const accountName = row[0];
    if (!accountName) return;

    const normName = normalizeHeader(accountName);
    let mappedField = null;

    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      if (aliases.includes(normName) || normName === field) {
        mappedField = field;
        detectedFieldsSet.add(field);
        break;
      }
    }

    if (!mappedField) {
      // Fuzzy check
      for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
        if (aliases.some(alias => normName.includes(alias))) {
          mappedField = field;
          detectedFieldsSet.add(field);
          break;
        }
      }
    }

    if (mappedField) {
      dateColumnIndices.forEach((colIdx, listIdx) => {
        const val = row[colIdx];
        const num = parseFloat(val ? val.toString().replace(/[\$,\s]/g, '') : '0');
        result.metrics[mappedField][listIdx] = isNaN(num) ? 0 : num;
      });
    }
  });

  result.detectedFields = Array.from(detectedFieldsSet);
  result.missingFields = Object.keys(FIELD_ALIASES).filter(k => !detectedFieldsSet.has(k));

  // Post-process profit if empty but we have revenue/costs
  periods.forEach((_, idx) => {
    if (result.metrics.profit[idx] === 0 && result.metrics.revenue[idx] > 0) {
      result.metrics.profit[idx] = result.metrics.revenue[idx] - result.metrics.cogs[idx] - result.metrics.opex[idx];
    }
  });

  return result;
}
