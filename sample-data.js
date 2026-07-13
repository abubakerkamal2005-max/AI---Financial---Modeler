/**
 * High-fidelity Sample Data Sheets for testing
 */

const SAMPLE_SAAS_DATA = [
  ['Date', 'Revenue', 'Cost', 'Expenses', 'Customers', 'Cash', 'AR', 'AP', 'Assets', 'Liabilities', 'Equity'],
  ['2025-01', 80000, 16000, 48000, 400, 150000, 24000, 12000, 250000, 100000, 150000],
  ['2025-02', 83500, 16500, 48500, 415, 158000, 25000, 12500, 258000, 101000, 157000],
  ['2025-03', 87000, 17200, 49000, 430, 165000, 26000, 13000, 267000, 102000, 165000],
  ['2025-04', 91000, 18000, 50000, 450, 172000, 27300, 13500, 277000, 104000, 173000],
  ['2025-05', 95000, 19000, 50500, 470, 181000, 28500, 14200, 288000, 106000, 182000],
  ['2025-06', 99000, 20000, 51000, 490, 190000, 29700, 14800, 299000, 108000, 191000],
  ['2025-07', 103000, 20500, 52000, 512, 198000, 30900, 15200, 310000, 109000, 201000],
  ['2025-08', 107000, 21200, 52500, 532, 207000, 32100, 15800, 321000, 111000, 210000],
  ['2025-09', 111000, 22000, 53000, 550, 215000, 33300, 16500, 332000, 112000, 220000],
  ['2025-10', 115000, 22800, 54000, 570, 224000, 34500, 17100, 344000, 114000, 230000],
  ['2025-11', 120000, 23500, 54500, 595, 234000, 36000, 17600, 356000, 115000, 241000],
  ['2025-12', 125000, 24200, 55000, 620, 245000, 37500, 18200, 369000, 117000, 252000]
];

function generateSampleRetailData() {
  const headers = ['Date', 'Order ID', 'Customer ID', 'Product SKU', 'Quantity', 'Price', 'Discount', 'Tax', 'Cost', 'Expenses', 'Inventory'];
  const rows = [headers];

  const products = [
    { sku: 'PROD-A', price: 49.99, cost: 15.00 },
    { sku: 'PROD-B', price: 89.99, cost: 30.00 },
    { sku: 'PROD-C', price: 129.99, cost: 50.00 },
    { sku: 'PROD-D', price: 19.99, cost: 6.00 }
  ];

  const months = [
    '2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06',
    '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12'
  ];

  let orderCounter = 1001;
  let custCounter = 501;

  months.forEach((m, mIdx) => {
    // Generate scale factors representing month-over-month sales growth
    const growthScale = 1 + (mIdx * 0.04); // ~4% monthly growth
    const transactionsCount = Math.round(40 * growthScale);
    
    // Monthly Fixed Expenses (Operating Expenses)
    const fixedExpenses = Math.round(8000 * (1 + mIdx * 0.015)); // Scaling fixed costs
    const stockLevel = Math.round(20000 * (1 - mIdx * 0.02)); // Decreasing inventory level

    // Add a marker/dummy transaction row at the start of each month to capture fixed expenses & stock
    // Since our parser extracts maximum/latest inventory and sums opex, we can specify them on some rows.
    
    for (let i = 0; i < transactionsCount; i++) {
      const day = Math.floor(Math.random() * 28) + 1;
      const dateStr = `${m}-${day.toString().padStart(2, '0')}`;
      
      const prod = products[Math.floor(Math.random() * products.length)];
      const qty = Math.floor(Math.random() * 3) + 1;
      const orderId = `ORD-${orderCounter++}`;
      
      // Simulate customer retention: 70% chance to reuse customer IDs
      let custId = `CUST-${custCounter}`;
      if (Math.random() < 0.7 && custCounter > 501) {
        custId = `CUST-${Math.floor(Math.random() * (custCounter - 501)) + 501}`;
      } else {
        custCounter++;
      }

      // Add random discount sometimes
      const discount = Math.random() < 0.15 ? parseFloat((prod.price * qty * 0.1).toFixed(2)) : 0;
      const tax = parseFloat(((prod.price * qty - discount) * 0.08).toFixed(2));
      
      // Inject expenses and inventory tracking onto the first transaction row of the month
      const rowExpenses = (i === 0) ? fixedExpenses : 0;
      const rowInventory = (i === 0) ? stockLevel : 0;

      rows.push([
        dateStr,
        orderId,
        custId,
        prod.sku,
        qty,
        prod.price,
        discount,
        tax,
        prod.cost * qty,
        rowExpenses,
        rowInventory
      ]);
    }
  });

  return rows;
}
