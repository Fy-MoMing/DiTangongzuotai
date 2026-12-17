import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { FiCopy, FiPlus, FiTrash2, FiCheck, FiArrowUpRight, FiLayers, FiSliders } from 'react-icons/fi';
import { calculateQuote, formatQuoteForCopy, summarizeQuote } from '../utils/pricing';
import { money } from '../utils/format';
import QuoteLines from './QuoteLines';
import SpotlightCard from './react-bits/SpotlightCard';
const sample = '100*100*1*1\n200*200*2*2';

export default function QuoteCalculator({ selectedProduct, customPrice, keepCustomPrice, onResetCustomPrice, config, readyMade, onReadyMadeChange }) {
  const [value, onDimensionsChange] = useState('');
  const dimensionInput = useRef(null);
  const replacingAll = useRef(false);
  useEffect(() => {
    const input = dimensionInput.current;
    const beforeInput = event => {
      replacingAll.current = Boolean(input.value.trim() && input.selectionStart === 0 && input.selectionEnd === input.value.length && !event.inputType.startsWith('history'));
    };
    const afterInput = () => {
      if (customPrice && !keepCustomPrice && replacingAll.current) {
        onDimensionsChange(input.value);
        onResetCustomPrice();
      }
      replacingAll.current = false;
    };
    input.addEventListener('beforeinput', beforeInput);
    input.addEventListener('input', afterInput);
    return () => { input.removeEventListener('beforeinput', beforeInput); input.removeEventListener('input', afterInput); };
  }, [customPrice, keepCustomPrice, onResetCustomPrice]);
  const changeDimensions = event => {
    const next = event.target.value;
    if (customPrice && !keepCustomPrice && !next.trim()) onResetCustomPrice();
    onDimensionsChange(next);
  };
  const [squareStyle, setSquareStyle] = useState(false);
  const [basket, setBasket] = useState([]);
  const basketQuote = useMemo(() => summarizeQuote(basket.flatMap(item => item.rows)), [basket]);
  const [copyError, setCopyError] = useState('');
  const quote = useMemo(() => calculateQuote(value, selectedProduct, config, { customPrice, readyMade, squareStyle }), [value, selectedProduct, config, customPrice, readyMade, squareStyle]);
  const products = useMemo(() => [...new Set(quote.rows.map(row => row.product).filter(Boolean))], [quote]);
  const wideProducts = useMemo(() => [...new Set(quote.rows.filter(row => row.splicing).map(row => row.product))], [quote]);
  const squareProduct = (quote.rows.length ? products : [selectedProduct]).find(product => typeof product?.['单位重量'] === 'object');
  const partialWeight = products.some(product => product['单位重量'] == null);
  const copyTimer = useRef(null);
  const copyQueue = useRef(Promise.resolve());
  const copy = useCallback(text => {
    if (!text) return;
    clearTimeout(copyTimer.current);
    copyQueue.current = copyQueue.current.then(async () => {
      setCopyError('');
      try { if (window.desktop?.copyText) await window.desktop.copyText(text); else await navigator.clipboard.writeText(text); }
      catch { setCopyError('复制失败，请点击复制按钮重试。'); }
    });
    return copyQueue.current;
  }, []);
  const priceText = useMemo(() => formatQuoteForCopy(quote), [quote]);
  const automaticText = useMemo(() => formatQuoteForCopy(quote, { automatic: true }), [quote]);
  useEffect(() => {
    if (!automaticText) return;
    copyTimer.current = setTimeout(() => { void copy(automaticText); }, 180);
    return () => clearTimeout(copyTimer.current);
  }, [quote, automaticText, copy]);
  useEffect(() => { const onKey = e => { if (e.key === 'Insert' && priceText) { e.preventDefault(); void copy(priceText); } }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [priceText, copy]);
  return <section className="studio-card quote-card">
    <div className="section-heading"><span className="step-number">02</span><div><h2>尺寸与报价</h2><p>输入尺寸，即时算价并自动复制</p></div><span className="live-indicator"><i />实时计算</span></div>
    {customPrice > 0 && <div className="custom-price-notice" role="status"><FiSliders aria-hidden="true" /><div><strong>未填编号的行正在使用临时价 ¥{customPrice}/㎡</strong><span>{keepCustomPrice ? '已开启连续使用，换单后仍保留' : '仅本单有效 · 换单时恢复默认'}</span></div><button className="text-button" onClick={onResetCustomPrice}>恢复默认</button></div>}
    <div className="dimension-label"><label htmlFor="dimensions">地毯尺寸 <span>厘米</span></label><label className="toggle-label"><input type="checkbox" checked={readyMade} onChange={e => onReadyMadeChange(e.target.checked)} /><span className="toggle-track" />现成价格优先</label></div>
    <textarea ref={dimensionInput} id="dimensions" className="dimension-input" value={value} onChange={changeDimensions} aria-describedby="dimension-help" aria-invalid={Boolean(value.trim() && !priceText)} placeholder={'多产品每行一组，格式为 宽*长*数量*产品编号\n例如 60*90*2*1 表示 1 号条纹 2 张\n使用左侧材质时，输入 宽*长 或 宽*长*数量'} spellCheck={false} />
    <div className="dimension-help"><span id="dimension-help">宽*长*数量*产品编号 · 编号见左侧 1–9</span><button className="text-button" onClick={() => onDimensionsChange(value.trim() ? `${value.trimEnd()}\n${sample}` : sample)}>{value.trim() ? '追加示例' : '试填示例'} <FiArrowUpRight /></button></div>
    {wideProducts.map(product => <div className="notice warning" key={product['编号']}>{product['名称']}最大宽度 {product['最大宽度']} 厘米，超宽尺寸需要拼接。</div>)}
    {squareProduct && <label className="weight-option"><input type="checkbox" checked={squareStyle} onChange={e => setSquareStyle(e.target.checked)} />{squareProduct['名称']}使用方格款式重量（{squareProduct['单位重量']['方格款式']} kg / ㎡）</label>}
    {quote.rows.length ? <QuoteLines rows={quote.rows} /> : <div className="quote-empty"><div className="empty-icon"><FiLayers /></div><p>报价，从一个尺寸开始</p><span>省略产品编号时，按左侧所选材质计价</span></div>}
    <SpotlightCard className="quote-total" spotlightColor="#ed994f" intensity={0.06} borderGlow={0.18} proximity={0} flare={false}>
      <div className="quote-meta"><span>共 <strong>{quote.quantity}</strong> 张</span><span><strong>{quote.area.toFixed(2)}</strong> ㎡</span>
        {quote.weight > 0 && <span title={partialWeight ? '仅统计已配置每平重量的材质' : undefined}>{partialWeight && '部分重量 '}{quote.weight.toFixed(2)} kg</span>}
      </div>
      <div className="quote-amount"><div><span>{quote.rows.length && !priceText ? '有效行小计' : '预估总价'}</span><small>人民币 / CNY</small></div><strong><small>¥</small>{money(quote.total)}</strong></div>
      <div className="quote-actions">
        <button className="primary-button" disabled={!priceText} onClick={() => copy(priceText)}><FiCopy />复制所有尺寸价格 <kbd>Insert</kbd></button>
        <button className="icon-action" title="添加到多产品" aria-label="添加到多产品" disabled={!priceText} onClick={() => setBasket(items => [...items, {
          id: crypto.randomUUID(), name: products.map(product => product['名称']).join('、') || '自定义材质',
          quantity: quote.quantity, area: quote.area, rows: quote.rows, total: quote.total
        }])}><FiPlus /></button>
      </div>
    </SpotlightCard>
    {basket.length > 0 && <div className="basket"><div className="quote-lines-heading"><span>多产品汇总 · {basket.length} 项</span><button className="text-button" onClick={() => setBasket([])}>清空</button></div>{basket.map(item => <div className="basket-row" key={item.id}><span>{item.name}<small>{item.quantity} 张 / {item.area.toFixed(2)} ㎡</small></span><strong>¥{money(item.total)}</strong><button className="text-button" aria-label={`移除${item.name}`} onClick={() => setBasket(items => items.filter(r => r.id !== item.id))}><FiTrash2 /></button></div>)}<button className="basket-total" onClick={() => copy(formatQuoteForCopy(basketQuote))}><span><FiCheck />合计金额</span><strong>¥{money(basketQuote.total)} <FiCopy /></strong></button></div>}
    {copyError && <p className="inline-error" role="alert">{copyError}</p>}
    <p className="copy-policy" title="单张现成价保留小数，单张定制价取整。多张复制尺寸、数量、金额和合计。多种材质时每行加材质名。自动复制总价取整。点击复制或按 Insert 保留小数。"><FiCheck />多张自动复制明细 · 点击复制保留小数</p>
  </section>;
}
