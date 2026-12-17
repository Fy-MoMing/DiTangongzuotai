const readyMadeIndexes = new WeakMap();
function getReadyMadeIndex(prices) {
  let index = readyMadeIndexes.get(prices);
  if (!index) {
    index = new Map(prices.map(item => [`${item['产品编号']}:${item['尺寸']}`, item]));
    readyMadeIndexes.set(prices, index);
  }
  return index;
}

export function calculateQuote(input, selectedProduct, config, { customPrice = 0, readyMade = true, squareStyle = false } = {}) {
  const products = new Map(config['产品'].map(product => [product['编号'], product]));
  const readyPrices = readyMade && input.trim() ? getReadyMadeIndex(config['现成尺寸价格']) : null;
  const rows = input.split('\n').map((line, index) => {
    const raw = line.trim();
    if (!raw) return null;
    const parts = raw.split('*');
    const invalid = error => ({ raw, lineNumber: index + 1, valid: false, error, quantity: 0, area: 0, price: 0 });
    const [width, length, quantity = 1] = parts.slice(0, 3).map(Number);
    if (parts.length < 2 || parts.length > 4 || !(width > 0 && width <= 100000 && length > 0 && length <= 100000)) return invalid('尺寸格式无效');
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 100000) return invalid('数量须为 1 至 100000 的整数');
    const explicitProduct = parts.length === 4;
    const id = parts[3]?.trim();
    if (explicitProduct && !id) return invalid('请填写产品编号');
    const product = explicitProduct ? products.get(id) : selectedProduct;
    if (explicitProduct && !product) return invalid('产品编号无效');
    // A temporary price belongs to the selected material, never to numbered lines.
    const override = !explicitProduct && customPrice > 0 ? customPrice : 0;
    if (!override && !product?.['支持定制']) return invalid(product ? '该产品不支持定制' : '请选择材质');
    const size = `${width}*${length}`;
    const area = width * length / 10000;
    const standard = !override && readyPrices?.get(`${product['编号']}:${size}`);
    const rule = product?.['窄幅规则'];
    const narrow = !standard && !override && width < rule?.['宽度小于'];
    const unitPrice = override || (standard ? standard['价格'] : narrow ? rule['单价'] : product['单价']);
    const price = Math.round((standard ? unitPrice : unitPrice * area) * quantity * 100) / 100;
    const weight = product?.['单位重量'];
    const unitWeight = typeof weight === 'number' ? weight : weight?.[squareStyle ? '方格款式' : '标准'] || 0;
    return {
      raw, size, width, length, quantity, area: area * quantity, valid: true, product, explicitProduct,
      price, unitPrice, priceUnit: standard ? '张' : '㎡', readyMade: Boolean(standard), narrow,
      weight: unitWeight * area * quantity, splicing: width > (product?.['最大宽度'] || 200)
    };
  }).filter(Boolean);
  return summarizeQuote(rows);
}

export function summarizeQuote(rows) {
  const valid = rows.filter(row => row.valid);
  return { rows, quantity: valid.reduce((s, r) => s + r.quantity, 0), area: valid.reduce((s, r) => s + r.area, 0), total: Math.round(valid.reduce((s, r) => s + r.price, 0) * 100) / 100, weight: valid.reduce((s, r) => s + r.weight, 0) };
}

export function productLabel(product) {
  return product ? `${product['编号']}号 ${product['名称']}` : '自定义材质';
}

export function formatQuoteForCopy(quote, { automatic = false } = {}) {
  if (!quote.quantity || quote.rows.some(row => !row.valid)) return '';
  const [first] = quote.rows;
  if (quote.quantity === 1) {
    if (automatic) return `${first.size}的价格是${first.readyMade ? first.price : Math.floor(first.price)}元`;
    return `${first.size} = ${first.price}元`;
  }
  const multiProduct = quote.rows.some(row => row.product?.['编号'] !== first.product?.['编号']);
  const lines = quote.rows.map(row => {
    const name = multiProduct ? row.product?.['名称'] || '自定义材质' : '';
    return `${name}${row.size} ${row.quantity}张 = ${row.price.toFixed(2)}元`;
  });
  lines.push(`共${quantityForCopy(quote.quantity)}张`, `总价格${automatic ? Math.floor(quote.total) : quote.total}元`);
  return lines.join('\n');
}

function quantityForCopy(quantity) {
  if (quantity === 2) return '两';
  if (quantity > 9999) return String(quantity);
  const digits = '零一二三四五六七八九';
  const units = ['', '十', '百', '千'];
  let text = '', pendingZero = false;
  for (let place = 3; place >= 0; place--) {
    const digit = Math.floor(quantity / 10 ** place) % 10;
    if (digit) {
      if (pendingZero) text += '零';
      text += digits[digit] + units[place];
      pendingZero = false;
    } else if (text) pendingZero = true;
  }
  return text.replace(/^一十/, '十');
}
