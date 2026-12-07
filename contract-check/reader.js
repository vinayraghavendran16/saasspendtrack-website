// Browser ingestion routines derived from the app's single-contract reader.
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PAGES = 40;
export const MAX_TEXT = 250000;
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';

let tesseractLoading;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  tesseractLoading ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
    script.integrity = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F';
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve(window.Tesseract);
    script.onerror = () => {
      script.remove();
      reject(new Error('Text recognition could not load. Try again or paste the contract text.'));
    };
    document.head.appendChild(script);
  }).catch(error => {
    tesseractLoading = null;
    throw error;
  });
  return tesseractLoading;
}

function pdfTextLines(items) {
  let previous;
  let text = '';
  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    if (previous) {
      const [, , , , x, y] = item.transform;
      const [, , , , previousX, previousY] = previous.transform;
      const height = Math.max(item.height, previous.height, 1);
      const sameRow = Math.abs(y - previousY) <= height * 0.4;
      const columnGap = x - previousX - previous.width > height * 0.8;
      // Some PDF cells end with an EOL despite sharing a baseline.
      if (sameRow && columnGap) text += '  ';
      else if (!sameRow || previous.hasEOL) text += '\n';
    }
    text += item.str;
    previous = item;
  }
  return text.trim();
}

// PDF text objects can be emitted column-first. Use page coordinates to
// rebuild this order-table layout before the text parser sees the page.
function pdfOrderTableText(items, rowTolerance = 2) {
  const points = items.flatMap((item, index) => {
    if (!item.str?.trim() || !Array.isArray(item.transform) || item.transform.length < 6) return [];
    const [,,,, x, y] = item.transform;
    return Number.isFinite(x) && Number.isFinite(y) ? [{ item, index, x, y }] : [];
  }).sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const point of points) {
    let line = lines.at(-1);
    if (!line || line.y - point.y > rowTolerance) {
      line = { y: point.y, points: [] };
      lines.push(line);
    }
    line.points.push(point);
  }
  for (const line of lines) {
    line.points.sort((a, b) => a.x - b.x);
    line.text = line.points.map(point => point.item.str.trim()).join(' ');
  }

  const header = ['Services', 'Order Start Date', 'Order End Date', 'Order Term (months)', 'Monthly/Unit Price', 'Quantity', 'Total Price'];
  const keys = ['product', 'startDate', 'endDate', 'termMonths', 'unitPrice', 'quantity', 'amount'];
  for (let start = 0; start < lines.length; start++) {
    const service = lines[start].points.find(point => /^services$/i.test(point.item.str.trim()));
    if (!service) continue;
    let headingStart = start;
    while (headingStart > 0 && start - headingStart < 3) {
      const above = lines[headingStart - 1];
      if (above.y - lines[start].y > 28 || above.points[0].x < service.x + 30 ||
          !/\b(?:order|start|end|date|term|months|monthly|unit|price|quantity|total)\b/i.test(above.text)) break;
      headingStart--;
    }
    for (let end = start; end < Math.min(start + 5, lines.length); end++) {
      const heading = lines.slice(headingStart, end + 1).map(line => line.text).join(' ');
      if (!/\btotal\s+price\b/i.test(heading) || !/\bquantity\b/i.test(heading) ||
          !/\bunit\s+price\b/i.test(heading) || !/\bmonths\b/i.test(heading)) continue;
      const rows = [];
      let prefix = '';
      for (let i = end + 1; i < lines.length && i <= end + 160; i++) {
        const line = lines[i];
        const total = contractOrderTotal(line.text);
        if (total) {
          if (!rows.length || prefix || total.amount == null || total.currency == null) break;
          const amounts = rows.map(row => contractPriceNumber(row[6]));
          if (amounts.some(value => value == null) ||
              amounts.reduce((sum, value) => sum + Math.round(value * 100), 0) !== Math.round(total.amount * 100)) break;
          const selected = new Set(lines.slice(headingStart, i + 1).flatMap(row => row.points.map(point => point.index)));
          const first = Math.min(...selected);
          const before = items.slice(0, first);
          const after = items.slice(first).filter((_, offset) => !selected.has(first + offset));
          const table = [header.join(' | '), ...rows.map(row => row.join(' | ')), line.text].join('\n');
          return [pdfTextLines(before), table, pdfTextLines(after)].filter(Boolean).join('\n\n');
        }
        const row = collapsedContractPriceCells(line.text, keys);
        if (row.length) {
          if (prefix) row[0] = prefix + ' ' + row[0];
          rows.push(row);
          prefix = '';
          continue;
        }
        // Wrapped product names occupy the left column only. Assign them by
        // visual proximity to the adjacent priced row.
        const previous = lines[i - 1];
        const following = lines[i + 1];
        if (!following || prefix || line.text.length > 160 ||
            line.points.some(point => point.x < service.x - 4 || point.x > service.x + 175) ||
            /\b(?:USD|EUR|GBP|subtotal|tax|payment terms)\b/i.test(line.text) ||
            /\b\d{1,2}\/\d{1,2}\/\d{4}\b/.test(line.text)) break;
        if (rows.length && previous.y - line.y <= line.y - following.y) {
          rows.at(-1)[0] += ' ' + line.text;
        } else {
          prefix = line.text;
        }
      }
    }
  }
  return null;
}

function hasReadableContractText(text) {
  // Preserve numeric tables and non-English text. Replacement glyphs do not count.
  const visible = text.replace(/\s/g, '');
  return (visible.match(/[\p{L}\p{N}]/gu) || []).length > visible.length / 3;
}

function collapsedContractPriceCells(line, columns) {
  const date = '(?:[0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}/[0-9]{1,2}/[0-9]{4})';
  const money = '(?:(?:[A-Z]{3}|US\\$|CA\\$|NZ\\$|A\\$|[$€£₹])\\s*)?[0-9][0-9.,]*(?:\\s+[A-Z]{3})?';
  const parts = {
    product: '.+?',
    startDate: date,
    endDate: date,
    termMonths: '[0-9]{1,3}',
    sku: '[A-Za-z0-9][A-Za-z0-9._/-]*',
    period: '(?:Year[ \\t]+)?[0-9]{1,3}',
    currency: '[A-Z]{3}|US\\$|CA\\$|NZ\\$|A\\$|[€£₹]',
    quantity: '[0-9][0-9.,]*',
    amount: money,
    unitPrice: money,
  };
  if (!columns.every(column => parts[column])) return [];
  const pattern = columns.map(column => '(' + parts[column] + ')').join('\\s+');
  return line.trim().match(new RegExp('^' + pattern + '$', 'i'))?.slice(1) || [];
}

function contractCurrency(text) {
  const code = String(text || '').trim().toUpperCase();
  return CONTRACT_CURRENCY_CODES.has(code) ? code : ({ '€': 'EUR', '£': 'GBP', '₹': 'INR', 'US$': 'USD', 'CA$': 'CAD', 'A$': 'AUD', 'NZ$': 'NZD' })[code] || null;
}

function contractPriceNumber(text) {
  // Preserve the source token. Accept one unambiguous decimal or grouping convention.
  let value = String(text || '').trim().replace(/^(?:[A-Z]{3}\b|US\$|CA\$|NZ\$|A\$|[$€£₹])\s*|\s*[A-Z]{3}$/gi, '').trim();
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(value)) value = value.replace(/,/g, '');
  else if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(value)) value = value.replace(/\./g, '').replace(',', '.');
  else if (/^\d+,\d{1,2}$/.test(value)) value = value.replace(',', '.');
  return /^\d+(?:\.\d{1,2})?$/.test(value) && Number(value) <= Number.MAX_SAFE_INTEGER / 100 ? Number(value) : null;
}

function contractOrderTotal(line) {
  const match = line.match(/^\s*(?:(?:grand|order)\s+total|total(?:\s+order\s+amount|\s+contract\s+value)?)\s*(?:[:=]\s*|\s+)(\S.*?)\s*$/i);
  if (!match || !/\d/.test(match[1])) return null;
  return {
    amount: contractPriceNumber(match[1]),
    currency: contractCurrency(match[1].match(/^(?:[A-Z]{3}\b|US\$|CA\$|NZ\$|A\$|[€£₹])|[A-Z]{3}$/i)?.[0]),
  };
}
const CONTRACT_CURRENCY_CODES = new Set(Intl.supportedValuesOf('currency'));

// Contract bytes are used only for browser text extraction and local OCR.
export async function readContract(file, { progress = () => {}, signal } = {}) {
  if (file.size > MAX_BYTES) throw new Error('Choose a file up to 10 MB.');
  const name = file.name;
  if (/\.(txt|md)$/i.test(name)) {
    const text = await file.text();
    if (text.length > MAX_TEXT) throw new Error('Choose a text file under 250,000 characters.');
    if (!text.trim()) throw new Error('This file is empty.');
    return { file, pages: [{ number: 1, text }], issues: [], ocrCount: 0 };
  }
  const image = /\.(png|jpe?g)$/i.test(name);
  if (!image && !/\.pdf$/i.test(name)) throw new Error('Choose a PDF, PNG, JPG or text file.');

  let worker;
  let loadingTask;
  const pages = [];
  const issues = [];
  let ocrCount = 0;
  let totalText = 0;
  const append = (number, text) => {
    if (totalText + text.length > MAX_TEXT) {
      issues.push({ number, message: 'Text limit reached. Use a smaller document for complete coverage.' });
      return false;
    }
    totalText += text.length;
    pages.push({ number, text });
    return true;
  };
  const recognize = async input => {
    signal?.throwIfAborted();
    if (!worker) {
      const tesseract = await loadTesseract();
      worker = await tesseract.createWorker('eng', 1, {
        workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-lstm.wasm.js',
        langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int',
        cacheMethod: 'none',
      });
      await worker.setParameters({ preserve_interword_spaces: '1' });
    }
    const result = await worker.recognize(input);
    signal?.throwIfAborted();
    return result.data.text.trim();
  };

  try {
    if (image) {
      progress('Recognizing text in the image…');
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      try {
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const text = await recognize(canvas);
        if (!hasReadableContractText(text)) throw new Error('No readable text was found. Try a clearer image.');
        append(1, text);
        return { file, pages, issues, ocrCount: 1 };
      } finally {
        bitmap.close();
        canvas.width = canvas.height = 0;
      }
    }

    const pdfjs = await import(PDFJS + 'pdf.min.mjs');
    signal?.throwIfAborted();
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
    loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, stopAtErrors: true });
    const pdf = await loadingTask.promise;
    if (pdf.numPages > MAX_PAGES) throw new Error('Choose a PDF with 40 pages or fewer.');
    let cover = '';
    for (let number = 1; number <= pdf.numPages; number++) {
      signal?.throwIfAborted();
      progress(`Reading page ${number} of ${pdf.numPages}…`);
      const page = await pdf.getPage(number);
      try {
        const { items } = await page.getTextContent();
        const linearText = pdfTextLines(items);
        if (number === 1) cover = linearText;
        const structured = pdfOrderTableText(items) || (/\b(?:salesforce|sfdc)\b/i.test(cover) ? pdfOrderTableText(items, 4) : null);
        const nativeText = structured || linearText;
        const { fnArray, argsArray } = await page.getOperatorList();
        const hasImage = fnArray.some((op, i) => {
          const args = argsArray[i];
          if (op === pdfjs.OPS.paintImageXObject) return Math.min(args[1], args[2]) >= 100 && Math.max(args[1], args[2]) >= 300;
          if (op === pdfjs.OPS.paintInlineImageXObject) return Math.min(args[0].width, args[0].height) >= 100 && Math.max(args[0].width, args[0].height) >= 300;
          return false;
        });
        if (!nativeText && !fnArray.length) continue;
        if (hasReadableContractText(nativeText) && !hasImage) {
          if (!append(number, nativeText)) break;
          continue;
        }
        progress(`Recognizing text on page ${number} of ${pdf.numPages}…`);
        const bounds = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(2, 3000 / Math.max(bounds.width, bounds.height)) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d', { willReadFrequently: true });
        try {
          await page.render({ canvasContext: context, viewport }).promise;
          if (!nativeText && !hasImage && !context.getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 !== 3 && value < 250)) continue;
          const recognized = await recognize(canvas);
          if (!hasReadableContractText(recognized)) throw new Error('OCR found no usable text.');
          ocrCount++;
          const normalize = value => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
          const fixed = normalize(nativeText);
          const extra = recognized.split('\n').filter(line => normalize(line) && !fixed.includes(normalize(line)));
          if (!append(number, hasReadableContractText(nativeText) ? [nativeText, ...extra].join('\n') : recognized)) break;
        } catch (error) {
          signal?.throwIfAborted();
          issues.push({ number, message: nativeText ? 'Only the selectable text could be read.' : 'Text recognition failed. Check the original page.' });
          if (nativeText && !append(number, nativeText)) break;
        } finally {
          canvas.width = canvas.height = 0;
        }
      } finally {
        page.cleanup();
      }
    }

    if (!pages.length && !issues.length) issues.push({ number: 1, message: 'This PDF has no readable content.' });
    return { file, pages, issues, ocrCount };
  } finally {
    await Promise.allSettled([loadingTask?.destroy(), worker?.terminate()]);
  }
}

export async function renderPdfPage(file, number, canvas, signal) {
  const pdfjs = await import(PDFJS + 'pdf.min.mjs');
  signal.throwIfAborted();
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, stopAtErrors: true });
  try {
    const pdf = await task.promise;
    signal.throwIfAborted();
    const page = await pdf.getPage(number);
    const dimensions = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2, 1300 / Math.max(dimensions.width, dimensions.height)) });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    signal.throwIfAborted();
  } finally {
    await task.destroy();
  }
}
