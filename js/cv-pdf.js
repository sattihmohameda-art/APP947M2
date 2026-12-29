(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CvPdf = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PAGE_W = 595.28; // A4 width in pt
  const PAGE_H = 841.89; // A4 height in pt

  const WINANSI_MAP = {
    0x20ac: 0x80, // €
    0x201a: 0x82,
    0x0192: 0x83,
    0x201e: 0x84,
    0x2026: 0x85, // …
    0x2020: 0x86,
    0x2021: 0x87,
    0x02c6: 0x88,
    0x2030: 0x89,
    0x0160: 0x8a,
    0x2039: 0x8b,
    0x0152: 0x8c, // Œ
    0x017d: 0x8e,
    0x2018: 0x91,
    0x2019: 0x92, // ’
    0x201c: 0x93,
    0x201d: 0x94,
    0x2022: 0x95, // •
    0x2013: 0x96, // –
    0x2014: 0x97, // —
    0x02dc: 0x98,
    0x2122: 0x99,
    0x0161: 0x9a,
    0x203a: 0x9b,
    0x0153: 0x9c, // œ
    0x017e: 0x9e,
    0x0178: 0x9f, // Ÿ
  };

  function hexToRgb(hex) {
    const clean = String(hex || '#0f766e').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [15 / 255, 118 / 255, 110 / 255];
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ];
  }

  function rgbCss(rgb) {
    return `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)}`;
  }

  function mixWithWhite(rgb, amountWhite = 0.9) {
    return [
      rgb[0] + (1 - rgb[0]) * amountWhite,
      rgb[1] + (1 - rgb[1]) * amountWhite,
      rgb[2] + (1 - rgb[2]) * amountWhite,
    ];
  }

  function sanitizePdfString(input) {
    return String(input == null ? '' : input)
      .replace(/[\r\t]+/g, ' ')
      .replace(/[^\x20-\xff\u20ac\u0152\u0153\u0178\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/g, '');
  }

  function encodePdfLiteral(str) {
    const clean = sanitizePdfString(str);
    const out = [40]; // '('
    for (let i = 0; i < clean.length; i++) {
      const code = clean.charCodeAt(i);
      let b = 32;
      if (code >= 0x20 && code <= 0xff) {
        b = code;
      } else if (WINANSI_MAP[code] !== undefined) {
        b = WINANSI_MAP[code];
      }
      if (b === 40 || b === 41 || b === 92) {
        out.push(92, b); // escape (, ), \
      } else {
        out.push(b);
      }
    }
    out.push(41); // ')'
    return out;
  }

  function stringToAsciiBytes(str) {
    const arr = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
      arr[i] = str.charCodeAt(i) & 0xff;
    }
    return arr;
  }

  function estimateCharWidth(ch, bold) {
    if (ch === ' ') return 0.28;
    if ('ilIjtf.,:;!|\'()[]'.includes(ch)) return 0.28;
    if ('mwMW@%#'.includes(ch)) return bold ? 0.88 : 0.82;
    if (ch >= 'A' && ch <= 'Z') return bold ? 0.72 : 0.67;
    if (ch >= '0' && ch <= '9') return 0.56;
    return bold ? 0.57 : 0.52;
  }

  function estimateTextWidth(text, fontSize, bold = false) {
    const clean = sanitizePdfString(text);
    let sum = 0;
    for (let i = 0; i < clean.length; i++) {
      sum += estimateCharWidth(clean[i], bold);
    }
    return sum * fontSize;
  }

  function wrapLines(text, maxWidth, fontSize, bold = false) {
    const paragraphs = String(text || '').split('\n');
    const result = [];
    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        result.push('');
        continue;
      }
      const words = trimmed.split(/\s+/);
      let line = '';
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (estimateTextWidth(candidate, fontSize, bold) <= maxWidth) {
          line = candidate;
        } else {
          if (line) result.push(line);
          if (estimateTextWidth(word, fontSize, bold) <= maxWidth) {
            line = word;
          } else {
            // Hard break long word
            let part = '';
            for (const ch of word) {
              if (estimateTextWidth(part + ch, fontSize, bold) > maxWidth && part) {
                result.push(part);
                part = ch;
              } else {
                part += ch;
              }
            }
            line = part;
          }
        }
      }
      if (line) result.push(line);
    }
    return result;
  }

  function base64ToUint8Array(b64) {
    if (typeof Buffer === 'function') {
      return new Uint8Array(Buffer.from(b64, 'base64'));
    }
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function uint8ArrayToBase64(bytes) {
    if (typeof Buffer === 'function') {
      return Buffer.from(bytes).toString('base64');
    }
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function parseJpegInfo(bytes) {
    if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = bytes[i + 1];
      if (marker === 0xd8 || marker === 0xd9) {
        i += 2;
        continue;
      }
      const len = (bytes[i + 2] << 8) | bytes[i + 3];
      if (len < 2) break;
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        const height = (bytes[i + 5] << 8) | bytes[i + 6];
        const width = (bytes[i + 7] << 8) | bytes[i + 8];
        const comps = bytes[i + 9];
        return { width, height, comps };
      }
      i += 2 + len;
    }
    return null;
  }

  class PdfDoc {
    constructor() {
      this.pages = [[]]; // array of command chunk arrays (bytes or strings)
      this.pageIdx = 0;
      this.images = [];
    }

    addPage() {
      this.pages.push([]);
      this.pageIdx = this.pages.length - 1;
    }

    pushCmd(str) {
      this.pages[this.pageIdx].push(stringToAsciiBytes(str + '\n'));
    }

    pushTextCmd(x, yTop, text, fontKey, fontSize, colorRgb) {
      const yPdf = (PAGE_H - yTop).toFixed(2);
      const prefix = stringToAsciiBytes(
        `BT ${rgbCss(colorRgb)} rg /${fontKey} ${fontSize.toFixed(2)} Tf ${x.toFixed(2)} ${yPdf} Td `
      );
      const lit = new Uint8Array(encodePdfLiteral(text));
      const suffix = stringToAsciiBytes(' Tj ET\n');
      const combined = new Uint8Array(prefix.length + lit.length + suffix.length);
      combined.set(prefix, 0);
      combined.set(lit, prefix.length);
      combined.set(suffix, prefix.length + lit.length);
      this.pages[this.pageIdx].push(combined);
    }

    fillRect(x, yTop, w, h, rgb) {
      const yPdf = PAGE_H - yTop - h;
      this.pushCmd(`${rgbCss(rgb)} rg ${x.toFixed(2)} ${yPdf.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    }

    strokeRect(x, yTop, w, h, rgb, lineW = 0.8) {
      const yPdf = PAGE_H - yTop - h;
      this.pushCmd(
        `${rgbCss(rgb)} RG ${lineW.toFixed(2)} w ${x.toFixed(2)} ${yPdf.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
      );
    }

    drawLine(x1, y1Top, x2, y2Top, rgb, lineW = 1) {
      const y1 = PAGE_H - y1Top;
      const y2 = PAGE_H - y2Top;
      this.pushCmd(`${rgbCss(rgb)} RG ${lineW.toFixed(2)} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
    }

    fillCircle(cx, cyTop, r, rgb) {
      const cy = PAGE_H - cyTop;
      const k = 0.55228475 * r;
      this.pushCmd(
        `${rgbCss(rgb)} rg ` +
          `${(cx + r).toFixed(2)} ${cy.toFixed(2)} m ` +
          `${(cx + r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c ` +
          `${(cx - k).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c ` +
          `${(cx - r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c ` +
          `${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c f`
      );
    }

    drawText(x, yTop, text, opts = {}) {
      const size = opts.size || 10;
      const bold = Boolean(opts.bold);
      const italic = Boolean(opts.italic);
      const fontKey = bold ? 'F2' : italic ? 'F3' : 'F1';
      const color = opts.color || [0.06, 0.09, 0.16];
      this.pushTextCmd(x, yTop, text, fontKey, size, color);
    }

    drawTextRight(rightX, yTop, text, opts = {}) {
      const size = opts.size || 10;
      const bold = Boolean(opts.bold);
      const w = estimateTextWidth(text, size, bold);
      this.drawText(Math.max(20, rightX - w), yTop, text, opts);
    }

    addJpegImage(dataUrl) {
      if (!dataUrl || !/^data:image\/jpe?g;base64,/i.test(dataUrl)) return null;
      const b64 = dataUrl.split(',')[1] || '';
      const bytes = base64ToUint8Array(b64);
      const info = parseJpegInfo(bytes);
      if (!info || info.width <= 0 || info.height <= 0) return null;
      const idx = this.images.length + 1;
      const name = `Im${idx}`;
      this.images.push({ name, bytes, width: info.width, height: info.height, comps: info.comps });
      return { name, ...info };
    }

    drawJpeg(imgRef, x, yTop, targetW, targetH) {
      if (!imgRef) return;
      const yPdf = PAGE_H - yTop - targetH;
      this.pushCmd(`q ${targetW.toFixed(2)} 0 0 ${targetH.toFixed(2)} ${x.toFixed(2)} ${yPdf.toFixed(2)} cm /${imgRef.name} Do Q`);
    }

    toUint8Array(docMeta = {}) {
      const objects = [];
      const addObj = (chunks) => {
        objects.push(chunks);
        return objects.length; // 1-based object number
      };

      const catalogId = addObj([]); // 1
      const pagesId = addObj([]); // 2
      const f1Id = addObj([stringToAsciiBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')]);
      const f2Id = addObj([stringToAsciiBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')]);
      const f3Id = addObj([stringToAsciiBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>')]);

      const xObjPairs = [];
      for (const img of this.images) {
        const cs = img.comps === 1 ? '/DeviceGray' : '/DeviceRGB';
        const hdr = stringToAsciiBytes(
          `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`
        );
        const ftr = stringToAsciiBytes('\nendstream');
        const imgObjId = addObj([hdr, img.bytes, ftr]);
        xObjPairs.push(`/${img.name} ${imgObjId} 0 R`);
      }

      const xObjDict = xObjPairs.length ? ` /XObject << ${xObjPairs.join(' ')} >>` : '';
      const resources = `<< /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R >>${xObjDict} >>`;

      const pageIds = [];
      for (const pageCmds of this.pages) {
        const totalLen = pageCmds.reduce((s, c) => s + c.length, 0);
        const streamHeader = stringToAsciiBytes(`<< /Length ${totalLen} >>\nstream\n`);
        const streamFooter = stringToAsciiBytes('endstream');
        const contentId = addObj([streamHeader, ...pageCmds, streamFooter]);
        const pageId = addObj([
          stringToAsciiBytes(
            `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources ${resources} /Contents ${contentId} 0 R >>`
          ),
        ]);
        pageIds.push(pageId);
      }

      const metaParts = [stringToAsciiBytes('<< /Creator ')];
      metaParts.push(encodePdfLiteral('MyTyds CV'));
      if (docMeta.title) {
        metaParts.push(stringToAsciiBytes(' /Title '));
        metaParts.push(encodePdfLiteral(docMeta.title));
      }
      if (docMeta.author) {
        metaParts.push(stringToAsciiBytes(' /Author '));
        metaParts.push(encodePdfLiteral(docMeta.author));
      }
      if (docMeta.subject) {
        metaParts.push(stringToAsciiBytes(' /Subject '));
        metaParts.push(encodePdfLiteral(docMeta.subject));
      }
      if (docMeta.keywords) {
        metaParts.push(stringToAsciiBytes(' /Keywords '));
        metaParts.push(encodePdfLiteral(docMeta.keywords));
      }
      metaParts.push(stringToAsciiBytes(' >>'));
      const infoId = addObj(metaParts);

      objects[catalogId - 1] = [stringToAsciiBytes(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`)];
      objects[pagesId - 1] = [
        stringToAsciiBytes(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`),
      ];

      const outParts = [];
      outParts.push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
      let offset = outParts[0].length;
      const offsets = [0];

      for (let i = 0; i < objects.length; i++) {
        offsets.push(offset);
        const objStart = stringToAsciiBytes(`${i + 1} 0 obj\n`);
        const objEnd = stringToAsciiBytes('\nendobj\n');
        outParts.push(objStart);
        offset += objStart.length;
        for (const chunk of objects[i]) {
          outParts.push(chunk);
          offset += chunk.length;
        }
        outParts.push(objEnd);
        offset += objEnd.length;
      }

      const xrefStart = offset;
      let xrefStr = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
      for (let i = 1; i <= objects.length; i++) {
        xrefStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
      }
      xrefStr += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
      const xrefBytes = stringToAsciiBytes(xrefStr);
      outParts.push(xrefBytes);
      offset += xrefBytes.length;

      const finalBytes = new Uint8Array(offset);
      let cursor = 0;
      for (const part of outParts) {
        finalBytes.set(part, cursor);
        cursor += part.length;
      }
      return finalBytes;
    }

    toDataUrl() {
      const bytes = this.toUint8Array();
      return `data:application/pdf;base64,${uint8ArrayToBase64(bytes)}`;
    }
  }

  const vehPermits = new Set(['AM', 'A1', 'A2', 'A', 'B1', 'B', 'BE', 'C1', 'C1E', 'C', 'CE', 'D1', 'D1E', 'D', 'DE']);

  function formatPermitsValue(cv) {
    const list = Array.isArray(cv && cv.permits) ? cv.permits.filter(Boolean) : [];
    const road = list.filter((p) => vehPermits.has(p));
    const pro = list.filter((p) => !vehPermits.has(p));
    const parts = [];
    if (road.length) parts.push(road.join(', '));
    if (pro.length) parts.push(pro.join(' • '));
    const extra = cv && cv.drivingLicense ? String(cv.drivingLicense).trim() : '';
    if (extra) parts.push(extra);
    return parts.join(' • ');
  }

  function formatPermitsLabel(cv) {
    const list = Array.isArray(cv && cv.permits) ? cv.permits.filter(Boolean) : [];
    const road = list.filter((p) => vehPermits.has(p));
    const pro = list.filter((p) => !vehPermits.has(p));
    const parts = [];
    if (road.length) parts.push(`Permis ${road.join(', ')}`);
    if (pro.length) parts.push(pro.join(' • '));
    const extra = cv && cv.drivingLicense ? String(cv.drivingLicense).trim() : '';
    if (extra) parts.push(extra);
    return parts.join(' • ');
  }

  function buildLabeledContacts(cv) {
    const lines = [];
    if (cv.phone && cv.phone.trim()) lines.push(`Tél : ${cv.phone.trim()}`);
    if (cv.email && cv.email.trim()) lines.push(`Email : ${cv.email.trim()}`);
    if (cv.location && cv.location.trim()) lines.push(`Ville : ${cv.location.trim()}`);
    const pVal = formatPermitsValue(cv);
    if (pVal) lines.push(`Permis : ${pVal}`);
    return lines;
  }

  function resolveCvStyle(cv) {
    const raw = cv && cv.style && typeof cv.style === 'object' ? cv.style : {};
    const clamp = (v, min, max, fb) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
    };
    const accentHex = /^#[0-9a-fA-F]{6}$/.test((cv && cv.accentColor) || '') ? cv.accentColor : '#0f766e';
    const textColorHex = /^#[0-9a-fA-F]{6}$/.test(raw.textColor || '') ? raw.textColor : '#0f172a';
    const sectionColorHex = /^#[0-9a-fA-F]{6}$/.test(raw.sectionColor || '') ? raw.sectionColor : accentHex;
    const spacing = raw.spacing === 'compact' || raw.spacing === 'normal' ? raw.spacing : 'airy';
    const gap = spacing === 'compact' ? 0.85 : spacing === 'normal' ? 1.15 : 1.48;
    return {
      accentHex,
      accentRgb: hexToRgb(accentHex),
      textColorHex,
      textRgb: hexToRgb(textColorHex),
      sectionColorHex,
      sectionRgb: hexToRgb(sectionColorHex),
      nameSize: clamp(raw.nameSize, 15, 36, 23),
      titleSize: clamp(raw.titleSize, 10, 22, 13),
      sectionSize: clamp(raw.sectionSize, 8.5, 16, 10.5),
      bodySize: clamp(raw.bodySize, 8, 14, 9.8),
      spacing,
      gap,
      boldName: raw.boldName !== false,
      boldTitle: raw.boldTitle !== false,
      boldSection: raw.boldSection !== false,
      boldJobRole: raw.boldJobRole !== false,
      boldBody: Boolean(raw.boldBody),
    };
  }

  function renderJobPeriod(job) {
    const start = (job.startDate || '').trim();
    const end = job.current ? 'Présent' : (job.endDate || '').trim();
    if (start && end) return `${start} - ${end}`;
    return start || end || '';
  }

  function drawPdfChips(doc, items, xStart, maxW, yRef, st, chipBg, chipText, ensureSpace) {
    let bx = xStart;
    const fontSize = Math.max(8, st.bodySize - 0.8);
    const chipH = fontSize + 7;
    for (const item of items) {
      const bw = estimateTextWidth(item, fontSize, true) + 14;
      if (bx + bw > xStart + maxW) {
        bx = xStart;
        yRef.y += chipH + 6;
        if (ensureSpace) ensureSpace(chipH + 8);
      }
      doc.fillRect(bx, yRef.y - fontSize - 1, bw, chipH, chipBg);
      doc.strokeRect(bx, yRef.y - fontSize - 1, bw, chipH, mixWithWhite(st.accentRgb, 0.55), 0.6);
      doc.drawText(bx + 7, yRef.y + 1, item, { size: fontSize, bold: true, color: chipText });
      bx += bw + 6;
    }
    yRef.y += chipH + Math.round(10 * st.gap);
  }

  function renderModernPdf(doc, cv, st) {
    const sideW = 198;
    const mainX = sideW + 24;
    const mainW = PAGE_W - mainX - 28;
    const accent = st.accentRgb;
    const darkText = st.textRgb;
    const mutedText = [0.39, 0.45, 0.54];
    const white = [1, 1, 1];
    const softWhite = [0.9, 0.95, 0.97];
    const g = st.gap;
    const lh = st.bodySize * 1.38;

    doc.fillRect(0, 0, sideW, PAGE_H, accent);
    let sideY = 34;

    if (cv.photoDataUrl) {
      const img = doc.addJpegImage(cv.photoDataUrl);
      if (img) {
        const box = 92;
        const xImg = (sideW - box) / 2;
        doc.fillRect(xImg - 2, sideY - 2, box + 4, box + 4, white);
        doc.drawJpeg(img, xImg, sideY, box, box);
        sideY += box + Math.round(20 * g);
      }
    }

    const drawSideHeading = (title) => {
      doc.drawText(20, sideY, title.toUpperCase(), { size: st.sectionSize * 0.92, bold: st.boldSection, color: white });
      doc.drawLine(20, sideY + 5, sideW - 20, sideY + 5, softWhite, 0.7);
      sideY += Math.round(17 * g);
    };

    const contactLines = buildLabeledContacts(cv);
    if (contactLines.length) {
      drawSideHeading('Contact');
      for (const item of contactLines) {
        for (const l of wrapLines(item, sideW - 40, st.bodySize * 0.92, st.boldBody)) {
          doc.drawText(20, sideY, l, { size: st.bodySize * 0.92, bold: st.boldBody, color: softWhite });
          sideY += lh * 0.95;
        }
        sideY += Math.round(3 * g);
      }
      sideY += Math.round(14 * g);
    }

    if (cv.skills && cv.skills.length) {
      drawSideHeading('Competences');
      for (const s of cv.skills) {
        for (const l of wrapLines(`• ${s}`, sideW - 40, st.bodySize * 0.92, st.boldBody)) {
          doc.drawText(20, sideY, l, { size: st.bodySize * 0.92, bold: st.boldBody, color: white });
          sideY += lh * 0.96;
        }
        sideY += Math.round(2 * g);
      }
      sideY += Math.round(14 * g);
    }

    if (cv.languages && cv.languages.length) {
      drawSideHeading('Langues');
      for (const lang of cv.languages) {
        for (const l of wrapLines(`• ${lang}`, sideW - 40, st.bodySize * 0.92, st.boldBody)) {
          doc.drawText(20, sideY, l, { size: st.bodySize * 0.92, bold: st.boldBody, color: white });
          sideY += lh * 0.96;
        }
        sideY += Math.round(2 * g);
      }
    }

    let y = 44;
    const ensureMainSpace = (needed) => {
      if (y + needed > PAGE_H - 36) {
        doc.addPage();
        doc.fillRect(0, 0, sideW, PAGE_H, accent);
        y = 38;
      }
    };

    doc.drawText(mainX, y, cv.fullName || 'Votre Nom', { size: st.nameSize, bold: st.boldName, color: darkText });
    y += st.nameSize + 4;
    if (cv.jobTitle) {
      doc.drawText(mainX, y, cv.jobTitle, { size: st.titleSize, bold: st.boldTitle, color: accent });
      y += st.titleSize + 7;
    }
    doc.drawLine(mainX, y, PAGE_W - 28, y, accent, 1.5);
    y += Math.round(18 * g);

    const drawMainHeading = (title) => {
      ensureMainSpace(34);
      doc.drawText(mainX, y, title.toUpperCase(), { size: st.sectionSize, bold: st.boldSection, color: st.sectionRgb });
      doc.drawLine(mainX, y + 5, PAGE_W - 28, y + 5, [0.85, 0.88, 0.92], 0.8);
      y += Math.round(17 * g);
    };

    if (cv.summary && cv.summary.trim()) {
      drawMainHeading('Profil');
      for (const l of wrapLines(cv.summary, mainW, st.bodySize, st.boldBody)) {
        ensureMainSpace(lh + 2);
        doc.drawText(mainX, y, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
        y += lh;
      }
      y += Math.round(12 * g);
    }

    if (cv.jobs && cv.jobs.length) {
      drawMainHeading('Experiences professionnelles');
      for (const job of cv.jobs) {
        ensureMainSpace(46);
        doc.drawText(mainX, y, job.role || 'Poste', { size: st.bodySize + 1, bold: st.boldJobRole, color: darkText });
        const period = renderJobPeriod(job);
        if (period) doc.drawTextRight(PAGE_W - 28, y, period, { size: st.bodySize - 0.6, bold: true, color: accent });
        y += st.bodySize + 4;
        const sub = [job.company, job.city].filter(Boolean).join(' • ');
        if (sub) {
          doc.drawText(mainX, y, sub, { size: st.bodySize - 0.4, italic: true, color: mutedText });
          y += st.bodySize + 4;
        }
        if (job.description && job.description.trim()) {
          for (const l of wrapLines(job.description, mainW, st.bodySize - 0.3, st.boldBody)) {
            ensureMainSpace(lh);
            doc.drawText(mainX, y, l, { size: st.bodySize - 0.3, bold: st.boldBody, color: darkText });
            y += lh * 0.94;
          }
        }
        y += Math.round(10 * g);
      }
    }

    if (cv.education && cv.education.length) {
      drawMainHeading('Formations & Diplomes');
      for (const ed of cv.education) {
        ensureMainSpace(36);
        doc.drawText(mainX, y, ed.degree || 'Formation', { size: st.bodySize + 0.6, bold: st.boldJobRole, color: darkText });
        if (ed.period) doc.drawTextRight(PAGE_W - 28, y, ed.period, { size: st.bodySize - 0.6, bold: true, color: accent });
        y += st.bodySize + 4;
        if (ed.school) {
          doc.drawText(mainX, y, ed.school, { size: st.bodySize - 0.4, italic: true, color: mutedText });
          y += st.bodySize + 3.5;
        }
        if (ed.description && ed.description.trim()) {
          for (const l of wrapLines(ed.description, mainW, st.bodySize - 0.4, st.boldBody)) {
            ensureMainSpace(lh);
            doc.drawText(mainX, y, l, { size: st.bodySize - 0.4, bold: st.boldBody, color: darkText });
            y += lh * 0.92;
          }
        }
        y += Math.round(9 * g);
      }
    }
  }

  function renderClassicPdf(doc, cv, st) {
    const margin = 38;
    const contentW = PAGE_W - margin * 2;
    const accent = st.accentRgb;
    const darkText = st.textRgb;
    const mutedText = [0.39, 0.45, 0.54];
    const lightTint = mixWithWhite(accent, 0.93);
    const g = st.gap;
    const lh = st.bodySize * 1.4;
    let y = 42;

    const ensureSpace = (needed) => {
      if (y + needed > PAGE_H - 36) {
        doc.addPage();
        y = 38;
      }
    };

    let headerTextW = contentW;
    if (cv.photoDataUrl) {
      const img = doc.addJpegImage(cv.photoDataUrl);
      if (img) {
        const box = 74;
        doc.drawJpeg(img, PAGE_W - margin - box, y - 6, box, box);
        doc.strokeRect(PAGE_W - margin - box, y - 6, box, box, accent, 1.2);
        headerTextW -= box + 16;
      }
    }

    doc.drawText(margin, y, cv.fullName || 'Votre Nom', { size: st.nameSize, bold: st.boldName, color: darkText });
    y += st.nameSize + 4;
    if (cv.jobTitle) {
      doc.drawText(margin, y, cv.jobTitle, { size: st.titleSize, bold: st.boldTitle, color: accent });
      y += st.titleSize + 6;
    }

    const contactLine = buildLabeledContacts(cv).join('   •   ');
    y = Math.max(y + 4, cv.photoDataUrl ? 112 : y + 4);
    if (contactLine) {
      const cLines = wrapLines(contactLine, contentW - 18, st.bodySize - 0.5, st.boldBody);
      const boxH = cLines.length * (lh * 0.92) + 14;
      doc.fillRect(margin, y, contentW, boxH, lightTint);
      doc.fillRect(margin, y, 3.5, boxH, accent);
      let cy = y + 12;
      for (const l of cLines) {
        doc.drawText(margin + 10, cy, l, { size: st.bodySize - 0.5, bold: st.boldBody, color: darkText });
        cy += lh * 0.92;
      }
      y += boxH + Math.round(14 * g);
    } else {
      doc.drawLine(margin, y, PAGE_W - margin, y, accent, 1.5);
      y += Math.round(16 * g);
    }

    const drawHeading = (title) => {
      ensureSpace(32);
      doc.drawText(margin, y, title.toUpperCase(), { size: st.sectionSize, bold: st.boldSection, color: st.sectionRgb });
      doc.drawLine(margin, y + 5, PAGE_W - margin, y + 5, accent, 0.9);
      y += Math.round(17 * g);
    };

    if (cv.summary && cv.summary.trim()) {
      drawHeading('Profil');
      for (const l of wrapLines(cv.summary, contentW, st.bodySize, st.boldBody)) {
        ensureSpace(lh + 2);
        doc.drawText(margin, y, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
        y += lh;
      }
      y += Math.round(12 * g);
    }

    if (cv.jobs && cv.jobs.length) {
      drawHeading('Experiences professionnelles');
      for (const job of cv.jobs) {
        ensureSpace(46);
        doc.drawText(margin, y, job.role || 'Poste', { size: st.bodySize + 1, bold: st.boldJobRole, color: darkText });
        const period = renderJobPeriod(job);
        if (period) doc.drawTextRight(PAGE_W - margin, y, period, { size: st.bodySize - 0.5, bold: true, color: accent });
        y += st.bodySize + 4;
        const sub = [job.company, job.city].filter(Boolean).join(' • ');
        if (sub) {
          doc.drawText(margin, y, sub, { size: st.bodySize - 0.4, italic: true, color: mutedText });
          y += st.bodySize + 4;
        }
        if (job.description && job.description.trim()) {
          for (const l of wrapLines(job.description, contentW, st.bodySize - 0.2, st.boldBody)) {
            ensureSpace(lh);
            doc.drawText(margin, y, l, { size: st.bodySize - 0.2, bold: st.boldBody, color: darkText });
            y += lh * 0.95;
          }
        }
        y += Math.round(11 * g);
      }
    }

    if (cv.education && cv.education.length) {
      drawHeading('Formations & Diplomes');
      for (const ed of cv.education) {
        ensureSpace(36);
        doc.drawText(margin, y, ed.degree || 'Formation', { size: st.bodySize + 0.6, bold: st.boldJobRole, color: darkText });
        if (ed.period) doc.drawTextRight(PAGE_W - margin, y, ed.period, { size: st.bodySize - 0.5, bold: true, color: accent });
        y += st.bodySize + 4;
        if (ed.school) {
          doc.drawText(margin, y, ed.school, { size: st.bodySize - 0.4, italic: true, color: mutedText });
          y += st.bodySize + 4;
        }
        if (ed.description && ed.description.trim()) {
          for (const l of wrapLines(ed.description, contentW, st.bodySize - 0.4, st.boldBody)) {
            ensureSpace(lh);
            doc.drawText(margin, y, l, { size: st.bodySize - 0.4, bold: st.boldBody, color: darkText });
            y += lh * 0.92;
          }
        }
        y += Math.round(9 * g);
      }
    }

    if (cv.skills && cv.skills.length) {
      drawHeading('Competences');
      const ref = { y };
      drawPdfChips(doc, cv.skills, margin, contentW, ref, st, lightTint, accent, ensureSpace);
      y = ref.y;
    }

    if (cv.languages && cv.languages.length) {
      drawHeading('Langues');
      for (const l of wrapLines(cv.languages.join('   •   '), contentW, st.bodySize, st.boldBody)) {
        ensureSpace(lh);
        doc.drawText(margin, y, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
        y += lh;
      }
    }
  }

  function renderCreativePdf(doc, cv, st) {
    const darkNavy = [0.06, 0.09, 0.16];
    const accent = st.accentRgb;
    const darkText = st.textRgb;
    const mutedText = [0.39, 0.45, 0.54];
    const white = [1, 1, 1];
    const lightTint = mixWithWhite(accent, 0.91);
    const margin = 32;
    const headerH = 120;
    const g = st.gap;
    const lh = st.bodySize * 1.4;

    doc.fillRect(0, 0, PAGE_W, headerH, darkNavy);
    doc.fillRect(0, headerH, PAGE_W, 5, accent);

    let textStartX = margin;
    if (cv.photoDataUrl) {
      const img = doc.addJpegImage(cv.photoDataUrl);
      if (img) {
        const box = 76;
        doc.fillRect(margin - 2, 20, box + 4, box + 4, accent);
        doc.drawJpeg(img, margin, 22, box, box);
        textStartX = margin + box + 18;
      }
    }

    doc.drawText(textStartX, 42, cv.fullName || 'Votre Nom', { size: st.nameSize, bold: st.boldName, color: white });
    if (cv.jobTitle) {
      doc.drawText(textStartX, 46 + st.nameSize, cv.jobTitle, { size: st.titleSize, bold: st.boldTitle, color: mixWithWhite(accent, 0.48) });
    }
    const contacts = buildLabeledContacts(cv).join('   |   ');
    let cy = 50 + st.nameSize + (cv.jobTitle ? st.titleSize + 4 : 4);
    if (contacts) {
      for (const l of wrapLines(contacts, PAGE_W - textStartX - margin, 8.8, false).slice(0, 2)) {
        doc.drawText(textStartX, Math.min(cy, headerH - 12), l, { size: 8.8, color: [0.88, 0.91, 0.96] });
        cy += 11.5;
      }
    }

    let y = headerH + Math.round(22 * g);
    const contentW = PAGE_W - margin * 2;
    const ensureSpace = (needed) => {
      if (y + needed > PAGE_H - 36) {
        doc.addPage();
        y = 36;
      }
    };

    if (cv.summary && cv.summary.trim()) {
      const sumLines = wrapLines(cv.summary, contentW - 24, st.bodySize, st.boldBody);
      const boxH = sumLines.length * lh + 18;
      ensureSpace(boxH + 8);
      doc.fillRect(margin, y - 10, contentW, boxH, lightTint);
      doc.fillRect(margin, y - 10, 4, boxH, accent);
      let sy = y + 4;
      for (const l of sumLines) {
        doc.drawText(margin + 12, sy, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
        sy += lh;
      }
      y += boxH + Math.round(10 * g);
    }

    const drawSectionTitle = (title) => {
      ensureSpace(32);
      doc.fillRect(margin, y - 10, 8, 13, accent);
      doc.drawText(margin + 14, y, title.toUpperCase(), { size: st.sectionSize + 0.4, bold: st.boldSection, color: st.sectionRgb });
      y += Math.round(18 * g);
    };

    if (cv.jobs && cv.jobs.length) {
      drawSectionTitle('Experiences professionnelles');
      const tlX = margin + 12;
      for (const job of cv.jobs) {
        ensureSpace(46);
        doc.fillCircle(tlX, y - 3, 3.2, accent);
        doc.drawText(tlX + 12, y, job.role || 'Poste', { size: st.bodySize + 1, bold: st.boldJobRole, color: darkText });
        const period = renderJobPeriod(job);
        if (period) doc.drawTextRight(PAGE_W - margin, y, period, { size: st.bodySize - 0.6, bold: true, color: accent });
        y += st.bodySize + 4;
        const sub = [job.company, job.city].filter(Boolean).join(' • ');
        if (sub) {
          doc.drawText(tlX + 12, y, sub, { size: st.bodySize - 0.4, italic: true, color: mutedText });
          y += st.bodySize + 4;
        }
        if (job.description && job.description.trim()) {
          for (const l of wrapLines(job.description, contentW - 24, st.bodySize - 0.3, st.boldBody)) {
            ensureSpace(lh);
            doc.drawText(tlX + 12, y, l, { size: st.bodySize - 0.3, bold: st.boldBody, color: darkText });
            y += lh * 0.95;
          }
        }
        y += Math.round(10 * g);
      }
      y += Math.round(4 * g);
    }

    if (cv.education && cv.education.length) {
      drawSectionTitle('Formations');
      for (const ed of cv.education) {
        ensureSpace(36);
        doc.drawText(margin + 14, y, ed.degree || 'Formation', { size: st.bodySize + 0.6, bold: st.boldJobRole, color: darkText });
        if (ed.period) doc.drawTextRight(PAGE_W - margin, y, ed.period, { size: st.bodySize - 0.6, bold: true, color: accent });
        y += st.bodySize + 4;
        if (ed.school) {
          doc.drawText(margin + 14, y, ed.school, { size: st.bodySize - 0.4, italic: true, color: mutedText });
          y += st.bodySize + 3.5;
        }
        if (ed.description && ed.description.trim()) {
          for (const l of wrapLines(ed.description, contentW - 14, st.bodySize - 0.4, st.boldBody)) {
            ensureSpace(lh);
            doc.drawText(margin + 14, y, l, { size: st.bodySize - 0.4, bold: st.boldBody, color: darkText });
            y += lh * 0.92;
          }
        }
        y += Math.round(8 * g);
      }
      y += Math.round(4 * g);
    }

    if (cv.skills && cv.skills.length) {
      drawSectionTitle('Competences');
      const ref = { y };
      drawPdfChips(doc, cv.skills, margin + 14, contentW - 14, ref, st, lightTint, accent, ensureSpace);
      y = ref.y;
    }

    if (cv.languages && cv.languages.length) {
      drawSectionTitle('Langues');
      for (const l of wrapLines(cv.languages.join('   •   '), contentW - 14, st.bodySize, st.boldBody)) {
        ensureSpace(lh);
        doc.drawText(margin + 14, y, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
        y += lh;
      }
    }
  }

  function renderExecutivePdf(doc, cv, st) {
    const margin = 34;
    const accent = st.accentRgb;
    const darkText = st.textRgb;
    const mutedText = [0.39, 0.45, 0.54];
    const lightBg = mixWithWhite(accent, 0.93);
    const g = st.gap;
    const lh = st.bodySize * 1.38;

    let y = 38;
    let headW = PAGE_W - margin * 2;
    if (cv.photoDataUrl) {
      const img = doc.addJpegImage(cv.photoDataUrl);
      if (img) {
        const box = 66;
        doc.drawJpeg(img, margin, y - 4, box, box);
        doc.strokeRect(margin, y - 4, box, box, accent, 1.2);
        headW -= box + 16;
      }
    }
    const textX = cv.photoDataUrl ? margin + 82 : margin;
    doc.drawText(textX, y + 6, (cv.fullName || 'Votre Nom').toUpperCase(), { size: st.nameSize * 0.92, bold: st.boldName, color: darkText });
    if (cv.jobTitle) {
      doc.drawText(textX, y + st.nameSize + 8, cv.jobTitle, { size: st.titleSize, bold: st.boldTitle, color: accent });
    }
    const headContacts = buildLabeledContacts(cv).join('  |  ');
    if (headContacts) {
      let cy = y + st.nameSize + st.titleSize + 14;
      for (const l of wrapLines(headContacts, headW, 8.6, false).slice(0, 2)) {
        doc.drawText(textX, cy, l, { size: 8.6, color: mutedText });
        cy += 11.5;
      }
    }

    const headerEndY = 114;
    doc.drawLine(margin, headerEndY, PAGE_W - margin, headerEndY, accent, 2);
    doc.drawLine(margin, headerEndY + 3.5, PAGE_W - margin, headerEndY + 3.5, [0.82, 0.85, 0.9], 0.7);

    const leftW = 328;
    const rightX = margin + leftW + 18;
    const rightW = PAGE_W - margin - rightX;
    let ly = headerEndY + Math.round(20 * g);
    let ry = headerEndY + Math.round(18 * g);

    doc.fillRect(rightX - 10, headerEndY + 10, rightW + 10, PAGE_H - headerEndY - 38, lightBg);

    const ensureLeft = (needed) => {
      if (ly + needed > PAGE_H - 34) {
        doc.addPage();
        ly = 36;
      }
    };

    const drawLeftHead = (title) => {
      ensureLeft(32);
      doc.drawText(margin, ly, title.toUpperCase(), { size: st.sectionSize, bold: st.boldSection, color: st.sectionRgb });
      doc.drawLine(margin, ly + 4.5, margin + leftW, ly + 4.5, accent, 1);
      ly += Math.round(17 * g);
    };

    if (cv.jobs && cv.jobs.length) {
      drawLeftHead('Parcours professionnel');
      for (const job of cv.jobs) {
        ensureLeft(46);
        doc.drawText(margin, ly, job.role || 'Poste', { size: st.bodySize + 0.8, bold: st.boldJobRole, color: darkText });
        const period = renderJobPeriod(job);
        if (period) doc.drawTextRight(margin + leftW, ly, period, { size: st.bodySize - 0.8, bold: true, color: accent });
        ly += st.bodySize + 4;
        const sub = [job.company, job.city].filter(Boolean).join(' • ');
        if (sub) {
          doc.drawText(margin, ly, sub, { size: st.bodySize - 0.5, italic: true, color: mutedText });
          ly += st.bodySize + 3.5;
        }
        if (job.description && job.description.trim()) {
          for (const l of wrapLines(job.description, leftW, st.bodySize - 0.5, st.boldBody)) {
            ensureLeft(lh);
            doc.drawText(margin, ly, l, { size: st.bodySize - 0.5, bold: st.boldBody, color: darkText });
            ly += lh * 0.92;
          }
        }
        ly += Math.round(10 * g);
      }
    }

    if (cv.education && cv.education.length) {
      drawLeftHead('Formations & Diplomes');
      for (const ed of cv.education) {
        ensureLeft(34);
        doc.drawText(margin, ly, ed.degree || 'Formation', { size: st.bodySize + 0.4, bold: st.boldJobRole, color: darkText });
        if (ed.period) doc.drawTextRight(margin + leftW, ly, ed.period, { size: st.bodySize - 0.8, bold: true, color: accent });
        ly += st.bodySize + 4;
        if (ed.school) {
          doc.drawText(margin, ly, ed.school, { size: st.bodySize - 0.5, italic: true, color: mutedText });
          ly += st.bodySize + 3;
        }
        if (ed.description && ed.description.trim()) {
          for (const l of wrapLines(ed.description, leftW, st.bodySize - 0.6, st.boldBody)) {
            ensureLeft(lh);
            doc.drawText(margin, ly, l, { size: st.bodySize - 0.6, bold: st.boldBody, color: darkText });
            ly += lh * 0.9;
          }
        }
        ly += Math.round(8 * g);
      }
    }

    const drawRightHead = (title) => {
      if (ry > PAGE_H - 60) return;
      doc.drawText(rightX, ry, title.toUpperCase(), { size: st.sectionSize * 0.9, bold: st.boldSection, color: st.sectionRgb });
      doc.drawLine(rightX, ry + 4, rightX + rightW - 6, ry + 4, [0.78, 0.82, 0.88], 0.7);
      ry += Math.round(15 * g);
    };

    const rContact = buildLabeledContacts(cv);
    if (rContact.length) {
      drawRightHead('Coordonnees');
      for (const line of rContact) {
        for (const l of wrapLines(line, rightW - 8, st.bodySize - 0.8, false)) {
          if (ry > PAGE_H - 36) break;
          doc.drawText(rightX, ry, l, { size: st.bodySize - 0.8, color: darkText });
          ry += lh * 0.9;
        }
      }
      ry += Math.round(10 * g);
    }

    if (cv.summary && cv.summary.trim()) {
      drawRightHead('Profil');
      for (const l of wrapLines(cv.summary, rightW - 8, st.bodySize - 0.6, st.boldBody)) {
        if (ry > PAGE_H - 36) break;
        doc.drawText(rightX, ry, l, { size: st.bodySize - 0.6, bold: st.boldBody, color: darkText });
        ry += lh * 0.92;
      }
      ry += Math.round(10 * g);
    }

    if (cv.skills && cv.skills.length) {
      drawRightHead('Competences cles');
      for (const s of cv.skills) {
        for (const l of wrapLines(`• ${s}`, rightW - 8, st.bodySize - 0.6, st.boldBody)) {
          if (ry > PAGE_H - 36) break;
          doc.drawText(rightX, ry, l, { size: st.bodySize - 0.6, bold: st.boldBody, color: darkText });
          ry += lh * 0.92;
        }
      }
      ry += Math.round(10 * g);
    }

    if (cv.languages && cv.languages.length) {
      drawRightHead('Langues');
      for (const lang of cv.languages) {
        for (const l of wrapLines(`• ${lang}`, rightW - 8, st.bodySize - 0.6, st.boldBody)) {
          if (ry > PAGE_H - 36) break;
          doc.drawText(rightX, ry, l, { size: st.bodySize - 0.6, bold: st.boldBody, color: darkText });
          ry += lh * 0.92;
        }
      }
    }
  }

  function renderMinimalPdf(doc, cv, st) {
    const margin = 42;
    const dateColW = 114;
    const mainX = margin + dateColW + 18;
    const mainW = PAGE_W - mainX - margin;
    const accent = st.accentRgb;
    const darkText = st.textRgb;
    const mutedText = [0.45, 0.5, 0.58];
    const lineGray = [0.87, 0.89, 0.93];
    const g = st.gap;
    const lh = st.bodySize * 1.4;

    let y = 44;
    const ensureSpace = (needed) => {
      if (y + needed > PAGE_H - 38) {
        doc.addPage();
        y = 42;
      }
    };

    if (cv.photoDataUrl) {
      const img = doc.addJpegImage(cv.photoDataUrl);
      if (img) {
        const box = 62;
        doc.drawJpeg(img, PAGE_W - margin - box, y - 6, box, box);
      }
    }
    doc.drawText(margin, y, cv.fullName || 'Votre Nom', { size: st.nameSize, bold: st.boldName, color: darkText });
    y += st.nameSize + 4;
    if (cv.jobTitle) {
      doc.drawText(margin, y, cv.jobTitle, { size: st.titleSize, bold: st.boldTitle, color: accent });
      y += st.titleSize + 6;
    }
    const contacts = buildLabeledContacts(cv).join('  •  ');
    if (contacts) {
      for (const l of wrapLines(contacts, PAGE_W - margin * 2 - (cv.photoDataUrl ? 76 : 0), st.bodySize - 0.6, false)) {
        doc.drawText(margin, y, l, { size: st.bodySize - 0.6, color: mutedText });
        y += lh * 0.92;
      }
    }
    y = Math.max(y + 10, cv.photoDataUrl ? 114 : y + 10);
    doc.drawLine(margin, y, PAGE_W - margin, y, lineGray, 0.9);
    y += Math.round(18 * g);

    const drawMinHead = (label) => {
      ensureSpace(32);
      doc.drawText(margin, y, label.toUpperCase(), { size: st.sectionSize * 0.92, bold: st.boldSection, color: st.sectionRgb });
      doc.drawLine(margin, y + 5, PAGE_W - margin, y + 5, lineGray, 0.6);
      y += Math.round(18 * g);
    };

    if (cv.summary && cv.summary.trim()) {
      drawMinHead('Profil');
      for (const l of wrapLines(cv.summary, PAGE_W - margin * 2, st.bodySize, st.boldBody)) {
        ensureSpace(lh);
        doc.drawText(margin, y, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
        y += lh;
      }
      y += Math.round(12 * g);
    }

    if (cv.jobs && cv.jobs.length) {
      drawMinHead('Experiences');
      for (const job of cv.jobs) {
        ensureSpace(44);
        const period = renderJobPeriod(job);
        if (period) {
          for (const pl of wrapLines(period, dateColW, st.bodySize - 0.8, false)) {
            doc.drawText(margin, y, pl, { size: st.bodySize - 0.8, color: mutedText });
            break;
          }
        }
        doc.drawText(mainX, y, job.role || 'Poste', { size: st.bodySize + 0.8, bold: st.boldJobRole, color: darkText });
        y += st.bodySize + 4;
        const sub = [job.company, job.city].filter(Boolean).join(' • ');
        if (sub) {
          doc.drawText(mainX, y, sub, { size: st.bodySize - 0.4, color: accent });
          y += st.bodySize + 3.5;
        }
        if (job.description && job.description.trim()) {
          for (const l of wrapLines(job.description, mainW, st.bodySize - 0.4, st.boldBody)) {
            ensureSpace(lh);
            doc.drawText(mainX, y, l, { size: st.bodySize - 0.4, bold: st.boldBody, color: darkText });
            y += lh * 0.94;
          }
        }
        y += Math.round(10 * g);
      }
    }

    if (cv.education && cv.education.length) {
      drawMinHead('Formations');
      for (const ed of cv.education) {
        ensureSpace(34);
        if (ed.period) doc.drawText(margin, y, ed.period, { size: st.bodySize - 0.8, color: mutedText });
        doc.drawText(mainX, y, ed.degree || 'Formation', { size: st.bodySize + 0.4, bold: st.boldJobRole, color: darkText });
        y += st.bodySize + 4;
        if (ed.school) {
          doc.drawText(mainX, y, ed.school, { size: st.bodySize - 0.5, color: mutedText });
          y += st.bodySize + 3;
        }
        if (ed.description && ed.description.trim()) {
          for (const l of wrapLines(ed.description, mainW, st.bodySize - 0.5, st.boldBody)) {
            ensureSpace(lh);
            doc.drawText(mainX, y, l, { size: st.bodySize - 0.5, bold: st.boldBody, color: darkText });
            y += lh * 0.92;
          }
        }
        y += Math.round(8 * g);
      }
    }

    if ((cv.skills && cv.skills.length) || (cv.languages && cv.languages.length)) {
      drawMinHead('Competences & Langues');
      if (cv.skills && cv.skills.length) {
        doc.drawText(margin, y, 'Competences', { size: st.bodySize - 0.6, bold: true, color: mutedText });
        for (const l of wrapLines(cv.skills.join('  •  '), mainW, st.bodySize, st.boldBody)) {
          ensureSpace(lh);
          doc.drawText(mainX, y, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
          y += lh;
        }
        y += Math.round(6 * g);
      }
      if (cv.languages && cv.languages.length) {
        doc.drawText(margin, y, 'Langues', { size: st.bodySize - 0.6, bold: true, color: mutedText });
        for (const l of wrapLines(cv.languages.join('  •  '), mainW, st.bodySize, st.boldBody)) {
          ensureSpace(lh);
          doc.drawText(mainX, y, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
          y += lh;
        }
      }
    }
  }

  function renderTerrainPdf(doc, cv, st) {
    const margin = 30;
    const contentW = PAGE_W - margin * 2;
    const accent = st.accentRgb;
    const darkText = st.textRgb;
    const mutedText = [0.39, 0.45, 0.54];
    const white = [1, 1, 1];
    const softTint = mixWithWhite(accent, 0.9);
    const headerH = 104;
    const permitText = formatPermitsLabel(cv);
    const g = st.gap;
    const lh = st.bodySize * 1.4;

    doc.fillRect(0, 0, PAGE_W, headerH, accent);
    let tx = margin;
    if (cv.photoDataUrl) {
      const img = doc.addJpegImage(cv.photoDataUrl);
      if (img) {
        const box = 70;
        doc.fillRect(margin - 2, 16, box + 4, box + 4, white);
        doc.drawJpeg(img, margin, 18, box, box);
        tx = margin + box + 16;
      }
    }
    doc.drawText(tx, 38, cv.fullName || 'Votre Nom', { size: st.nameSize, bold: st.boldName, color: white });
    if (cv.jobTitle) {
      doc.drawText(tx, 41 + st.nameSize, cv.jobTitle, { size: st.titleSize, bold: st.boldTitle, color: [0.92, 0.97, 0.98] });
    }
    const baseContacts = [
      cv.phone ? `Tél : ${cv.phone}` : '',
      cv.email ? `Email : ${cv.email}` : '',
      cv.location ? `Ville : ${cv.location}` : '',
    ]
      .filter(Boolean)
      .join('   •   ');
    if (baseContacts) {
      doc.drawText(tx, Math.min(46 + st.nameSize + st.titleSize, headerH - 14), baseContacts, { size: 9, color: white });
    }

    let y = headerH + Math.round(16 * g);
    const ensureSpace = (needed) => {
      if (y + needed > PAGE_H - 34) {
        doc.addPage();
        y = 34;
      }
    };

    if (permitText) {
      const lines = wrapLines(permitText, contentW - 22, st.bodySize, true);
      const boxH = lines.length * lh + 24;
      doc.fillRect(margin, y, contentW, boxH, softTint);
      doc.strokeRect(margin, y, contentW, boxH, accent, 1.1);
      doc.drawText(margin + 10, y + 13, 'PERMIS & HABILITATIONS', { size: 8.2, bold: true, color: accent });
      let py = y + 27;
      for (const l of lines) {
        doc.drawText(margin + 10, py, l, { size: st.bodySize, bold: true, color: darkText });
        py += lh;
      }
      y += boxH + Math.round(14 * g);
    }

    const drawHeading = (title) => {
      ensureSpace(30);
      doc.fillRect(margin, y - 9, 4, 13, accent);
      doc.drawText(margin + 10, y, title.toUpperCase(), { size: st.sectionSize, bold: st.boldSection, color: st.sectionRgb });
      doc.drawLine(margin, y + 5, PAGE_W - margin, y + 5, [0.85, 0.88, 0.92], 0.7);
      y += Math.round(17 * g);
    };

    if (cv.summary && cv.summary.trim()) {
      drawHeading('Profil operationnel');
      for (const l of wrapLines(cv.summary, contentW, st.bodySize, st.boldBody)) {
        ensureSpace(lh);
        doc.drawText(margin, y, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
        y += lh;
      }
      y += Math.round(12 * g);
    }

    if (cv.jobs && cv.jobs.length) {
      drawHeading('Experiences terrain & postes');
      for (const job of cv.jobs) {
        ensureSpace(46);
        doc.fillRect(margin, y - 8, 3, 24, accent);
        doc.drawText(margin + 10, y, job.role || 'Poste', { size: st.bodySize + 1, bold: st.boldJobRole, color: darkText });
        const period = renderJobPeriod(job);
        if (period) doc.drawTextRight(PAGE_W - margin, y, period, { size: st.bodySize - 0.6, bold: true, color: accent });
        y += st.bodySize + 4;
        const sub = [job.company, job.city].filter(Boolean).join(' • ');
        if (sub) {
          doc.drawText(margin + 10, y, sub, { size: st.bodySize - 0.4, italic: true, color: mutedText });
          y += st.bodySize + 4;
        }
        if (job.description && job.description.trim()) {
          for (const l of wrapLines(job.description, contentW - 14, st.bodySize - 0.3, st.boldBody)) {
            ensureSpace(lh);
            doc.drawText(margin + 10, y, l, { size: st.bodySize - 0.3, bold: st.boldBody, color: darkText });
            y += lh * 0.95;
          }
        }
        y += Math.round(11 * g);
      }
    }

    if (cv.education && cv.education.length) {
      drawHeading('Formations, CACES & Diplomes');
      for (const ed of cv.education) {
        ensureSpace(36);
        doc.drawText(margin + 10, y, ed.degree || 'Formation', { size: st.bodySize + 0.6, bold: st.boldJobRole, color: darkText });
        if (ed.period) doc.drawTextRight(PAGE_W - margin, y, ed.period, { size: st.bodySize - 0.6, bold: true, color: accent });
        y += st.bodySize + 4;
        if (ed.school) {
          doc.drawText(margin + 10, y, ed.school, { size: st.bodySize - 0.4, italic: true, color: mutedText });
          y += st.bodySize + 3.5;
        }
        if (ed.description && ed.description.trim()) {
          for (const l of wrapLines(ed.description, contentW - 14, st.bodySize - 0.4, st.boldBody)) {
            ensureSpace(lh);
            doc.drawText(margin + 10, y, l, { size: st.bodySize - 0.4, bold: st.boldBody, color: darkText });
            y += lh * 0.92;
          }
        }
        y += Math.round(8 * g);
      }
    }

    if (cv.skills && cv.skills.length) {
      drawHeading('Competences cles');
      const ref = { y };
      drawPdfChips(doc, cv.skills, margin, contentW, ref, st, softTint, accent, ensureSpace);
      y = ref.y;
    }

    if (cv.languages && cv.languages.length) {
      drawHeading('Langues');
      for (const l of wrapLines(cv.languages.join('   •   '), contentW, st.bodySize, st.boldBody)) {
        ensureSpace(lh);
        doc.drawText(margin, y, l, { size: st.bodySize, bold: st.boldBody, color: darkText });
        y += lh;
      }
    }
  }

  function renderPdfAtsFooter(doc, cv, tpl) {
    const kws = Array.isArray(cv && cv.atsKeywords) ? cv.atsKeywords.filter(Boolean) : [];
    if (!kws.length || cv.atsVisibleFooter === false) return;
    const xStart = tpl === 'modern' ? 222 : 34;
    const maxW = PAGE_W - xStart - 30;
    const text = `Mots-cles : ${kws.join('  •  ')}`;
    const lines = wrapLines(text, maxW, 7.4, false).slice(0, 3);
    if (!lines.length) return;
    const startY = PAGE_H - 18 - (lines.length - 1) * 9.5;
    doc.drawLine(xStart, startY - 7, PAGE_W - 30, startY - 7, [0.87, 0.89, 0.93], 0.5);
    let fy = startY + 2;
    for (const l of lines) {
      doc.drawText(xStart, fy, l, { size: 7.4, color: [0.55, 0.6, 0.68] });
      fy += 9.5;
    }
  }

  const VALID_TPLS = ['modern', 'classic', 'creative', 'executive', 'minimal', 'terrain'];

  function renderCvIntoDoc(doc, cvData) {
    const cv = cvData && typeof cvData === 'object' ? cvData : {};
    const st = resolveCvStyle(cv);
    const tpl = VALID_TPLS.includes(cv.template) ? cv.template : 'modern';

    if (tpl === 'classic') renderClassicPdf(doc, cv, st);
    else if (tpl === 'creative') renderCreativePdf(doc, cv, st);
    else if (tpl === 'executive') renderExecutivePdf(doc, cv, st);
    else if (tpl === 'minimal') renderMinimalPdf(doc, cv, st);
    else if (tpl === 'terrain') renderTerrainPdf(doc, cv, st);
    else renderModernPdf(doc, cv, st);

    renderPdfAtsFooter(doc, cv, tpl);
    return cv;
  }

  function generateCvPdfBytes(cvData) {
    const doc = new PdfDoc();
    const cv = renderCvIntoDoc(doc, cvData);

    const allMetaKeywords = [
      ...(Array.isArray(cv.atsKeywords) ? cv.atsKeywords : []),
      ...(Array.isArray(cv.skills) ? cv.skills : []),
      ...(Array.isArray(cv.permits) ? cv.permits.map((p) => `Permis ${p}`) : []),
    ].filter(Boolean);

    return doc.toUint8Array({
      title: `CV - ${cv.fullName || 'Candidat'}`,
      author: cv.fullName || '',
      subject: cv.jobTitle || 'Curriculum Vitae',
      keywords: allMetaKeywords.join(', '),
    });
  }

  function generateCvPdfDataUrl(cvData) {
    const bytes = generateCvPdfBytes(cvData);
    return `data:application/pdf;base64,${uint8ArrayToBase64(bytes)}`;
  }

  function escHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderCvHtmlPreview(cvData) {
    const cv = cvData && typeof cvData === 'object' ? cvData : {};
    const st = resolveCvStyle(cv);
    const accent = st.accentHex;
    const secColor = st.sectionColorHex;
    const tpl = VALID_TPLS.includes(cv.template) ? cv.template : 'modern';
    const permitText = formatPermitsLabel(cv);

    // Map PDF pt to 794px A4 preview scale (~1.333px per pt)
    const pt2px = 1.333;
    const styleVars = [
      `--cv-accent:${accent}`,
      `--cv-sec-color:${secColor}`,
      `--cv-text-color:${st.textColorHex}`,
      `--cv-name-size:${(st.nameSize * pt2px).toFixed(1)}px`,
      `--cv-title-size:${(st.titleSize * pt2px).toFixed(1)}px`,
      `--cv-sec-size:${(st.sectionSize * pt2px).toFixed(1)}px`,
      `--cv-body-size:${(st.bodySize * pt2px).toFixed(1)}px`,
      `--cv-name-weight:${st.boldName ? 800 : 400}`,
      `--cv-title-weight:${st.boldTitle ? 700 : 400}`,
      `--cv-sec-weight:${st.boldSection ? 800 : 500}`,
      `--cv-job-weight:${st.boldJobRole ? 700 : 500}`,
      `--cv-body-weight:${st.boldBody ? 600 : 400}`,
      `--cv-sec-gap:${Math.round(16 * st.gap)}px`,
      `--cv-item-gap:${Math.round(11 * st.gap)}px`,
      `--cv-lh:${(st.spacing === 'airy' ? 1.55 : st.spacing === 'normal' ? 1.45 : 1.35)}`,
    ].join(';');

    const photoTag = cv.photoDataUrl
      ? `<img class="cvp-photo" src="${cv.photoDataUrl}" alt="Photo" />`
      : '';

    const contactArr = buildLabeledContacts(cv);
    const jobsHtml = (cv.jobs || [])
      .map(
        (j) => `
        <div class="cvp-item">
          <div class="cvp-item-top">
            <span class="cvp-job-role">${escHtml(j.role || 'Poste')}</span>
            <span class="cvp-date" style="color:${accent};">${escHtml(renderJobPeriod(j))}</span>
          </div>
          ${j.company || j.city ? `<div class="cvp-sub">${escHtml([j.company, j.city].filter(Boolean).join(' • '))}</div>` : ''}
          ${j.description ? `<p class="cvp-desc">${escHtml(j.description)}</p>` : ''}
        </div>
      `
      )
      .join('');

    const eduHtml = (cv.education || [])
      .map(
        (e) => `
        <div class="cvp-item">
          <div class="cvp-item-top">
            <span class="cvp-job-role">${escHtml(e.degree || 'Formation')}</span>
            <span class="cvp-date" style="color:${accent};">${escHtml(e.period || '')}</span>
          </div>
          ${e.school ? `<div class="cvp-sub">${escHtml(e.school)}</div>` : ''}
          ${e.description ? `<p class="cvp-desc">${escHtml(e.description)}</p>` : ''}
        </div>
      `
      )
      .join('');

    const skillsHtml = (cv.skills || []).map((s) => `<span class="cvp-chip">${escHtml(s)}</span>`).join('');
    const langsHtml = (cv.languages || []).map((l) => `<span class="cvp-lang-pill">${escHtml(l)}</span>`).join('');
    const atsList = Array.isArray(cv.atsKeywords) ? cv.atsKeywords.filter(Boolean) : [];
    const atsFooterHtml =
      atsList.length && cv.atsVisibleFooter !== false
        ? `<div class="cvp-ats-footer"><strong>Mots-clés :</strong> ${escHtml(atsList.join('  •  '))}</div>`
        : '';

    if (tpl === 'modern') {
      return `
        <div class="cvp-sheet cvp-a4 cvp-modern cvp-sp-${st.spacing}" style="${styleVars}">
          <aside class="cvp-sidebar" style="background:${accent};">
            ${photoTag}
            ${contactArr.length ? `<div class="cvp-side-sec"><h4>Contact</h4>${contactArr.map((c) => `<div class="cvp-side-line">${escHtml(c)}</div>`).join('')}</div>` : ''}
            ${skillsHtml ? `<div class="cvp-side-sec"><h4>Compétences</h4><div class="cvp-side-chips">${(cv.skills || []).map((s) => `<span class="cvp-side-chip">${escHtml(s)}</span>`).join('')}</div></div>` : ''}
            ${cv.languages && cv.languages.length ? `<div class="cvp-side-sec"><h4>Langues</h4><ul class="cvp-side-list">${cv.languages.map((l) => `<li>${escHtml(l)}</li>`).join('')}</ul></div>` : ''}
          </aside>
          <div class="cvp-main">
            <h2 class="cvp-name">${escHtml(cv.fullName || 'Votre Nom')}</h2>
            ${cv.jobTitle ? `<div class="cvp-role" style="color:${accent};">${escHtml(cv.jobTitle)}</div>` : ''}
            <hr class="cvp-rule" style="border-color:${accent};" />
            ${cv.summary ? `<div class="cvp-sec"><h4 style="color:${secColor};">Profil</h4><p class="cvp-desc">${escHtml(cv.summary)}</p></div>` : ''}
            ${jobsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Expériences professionnelles</h4>${jobsHtml}</div>` : ''}
            ${eduHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Formations</h4>${eduHtml}</div>` : ''}
            ${atsFooterHtml}
          </div>
        </div>
      `;
    }

    if (tpl === 'classic') {
      return `
        <div class="cvp-sheet cvp-a4 cvp-classic cvp-sp-${st.spacing}" style="${styleVars}">
          <div class="cvp-classic-head">
            <div>
              <h2 class="cvp-name">${escHtml(cv.fullName || 'Votre Nom')}</h2>
              ${cv.jobTitle ? `<div class="cvp-role" style="color:${accent};">${escHtml(cv.jobTitle)}</div>` : ''}
            </div>
            ${photoTag}
          </div>
          ${contactArr.length ? `<div class="cvp-contact-ribbon" style="border-left:4px solid ${accent};">${contactArr.map((c) => `<span>${escHtml(c)}</span>`).join('')}</div>` : ''}
          ${cv.summary ? `<div class="cvp-sec"><h4 style="color:${secColor};border-color:${accent};">Profil</h4><p class="cvp-desc">${escHtml(cv.summary)}</p></div>` : ''}
          ${jobsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};border-color:${accent};">Expériences professionnelles</h4>${jobsHtml}</div>` : ''}
          ${eduHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};border-color:${accent};">Formations &amp; Diplômes</h4>${eduHtml}</div>` : ''}
          ${
            skillsHtml || langsHtml
              ? `<div class="cvp-two-footer">
                  ${skillsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};border-color:${accent};">Compétences</h4><div class="cvp-chips">${skillsHtml}</div></div>` : ''}
                  ${langsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};border-color:${accent};">Langues</h4><div class="cvp-chips">${langsHtml}</div></div>` : ''}
                </div>`
              : ''
          }
          ${atsFooterHtml}
        </div>
      `;
    }

    if (tpl === 'executive') {
      return `
        <div class="cvp-sheet cvp-a4 cvp-executive cvp-sp-${st.spacing}" style="${styleVars}">
          <div class="cvp-exec-header" style="border-bottom:3px double ${accent};">
            ${photoTag}
            <div>
              <h2 class="cvp-name">${escHtml((cv.fullName || 'Votre Nom').toUpperCase())}</h2>
              ${cv.jobTitle ? `<div class="cvp-role" style="color:${accent};">${escHtml(cv.jobTitle)}</div>` : ''}
              ${contactArr.length ? `<div class="cvp-contact-line">${escHtml(contactArr.join('  |  '))}</div>` : ''}
            </div>
          </div>
          <div class="cvp-exec-cols">
            <div class="cvp-exec-left">
              ${jobsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};border-color:${accent};">Parcours professionnel</h4>${jobsHtml}</div>` : ''}
              ${eduHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};border-color:${accent};">Formations &amp; Diplômes</h4>${eduHtml}</div>` : ''}
              ${atsFooterHtml}
            </div>
            <aside class="cvp-exec-right">
              ${contactArr.length ? `<div class="cvp-sec"><h4 style="color:${secColor};">Coordonnées</h4>${contactArr.map((c) => `<div class="cvp-desc">${escHtml(c)}</div>`).join('')}</div>` : ''}
              ${cv.summary ? `<div class="cvp-sec"><h4 style="color:${secColor};">Profil</h4><p class="cvp-desc">${escHtml(cv.summary)}</p></div>` : ''}
              ${cv.skills && cv.skills.length ? `<div class="cvp-sec"><h4 style="color:${secColor};">Atouts clés</h4><ul class="cvp-plain-list">${cv.skills.map((s) => `<li>${escHtml(s)}</li>`).join('')}</ul></div>` : ''}
              ${cv.languages && cv.languages.length ? `<div class="cvp-sec"><h4 style="color:${secColor};">Langues</h4><ul class="cvp-plain-list">${cv.languages.map((l) => `<li>${escHtml(l)}</li>`).join('')}</ul></div>` : ''}
            </aside>
          </div>
        </div>
      `;
    }

    if (tpl === 'minimal') {
      const minJobsHtml = (cv.jobs || [])
        .map(
          (j) => `
          <div class="cvp-min-row">
            <div class="cvp-min-date">${escHtml(renderJobPeriod(j) || '—')}</div>
            <div class="cvp-min-detail">
              <span class="cvp-job-role">${escHtml(j.role || 'Poste')}</span>
              ${j.company || j.city ? `<div class="cvp-sub" style="color:${accent};font-style:normal;">${escHtml([j.company, j.city].filter(Boolean).join(' • '))}</div>` : ''}
              ${j.description ? `<p class="cvp-desc">${escHtml(j.description)}</p>` : ''}
            </div>
          </div>
        `
        )
        .join('');
      const minEduHtml = (cv.education || [])
        .map(
          (e) => `
          <div class="cvp-min-row">
            <div class="cvp-min-date">${escHtml(e.period || '—')}</div>
            <div class="cvp-min-detail">
              <span class="cvp-job-role">${escHtml(e.degree || 'Formation')}</span>
              ${e.school ? `<div class="cvp-sub">${escHtml(e.school)}</div>` : ''}
              ${e.description ? `<p class="cvp-desc">${escHtml(e.description)}</p>` : ''}
            </div>
          </div>
        `
        )
        .join('');
      return `
        <div class="cvp-sheet cvp-a4 cvp-minimal cvp-sp-${st.spacing}" style="${styleVars}">
          <div class="cvp-min-head">
            <div>
              <h2 class="cvp-name">${escHtml(cv.fullName || 'Votre Nom')}</h2>
              ${cv.jobTitle ? `<div class="cvp-role" style="color:${accent};">${escHtml(cv.jobTitle)}</div>` : ''}
              ${contactArr.length ? `<div class="cvp-contact-line">${escHtml(contactArr.join('  •  '))}</div>` : ''}
            </div>
            ${photoTag}
          </div>
          ${cv.summary ? `<div class="cvp-sec"><h4 style="color:${secColor};">Profil</h4><p class="cvp-desc">${escHtml(cv.summary)}</p></div>` : ''}
          ${minJobsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Expériences</h4>${minJobsHtml}</div>` : ''}
          ${minEduHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Formations</h4>${minEduHtml}</div>` : ''}
          ${
            (cv.skills && cv.skills.length) || (cv.languages && cv.languages.length)
              ? `<div class="cvp-sec"><h4 style="color:${secColor};">Compétences &amp; Langues</h4>${
                  cv.skills && cv.skills.length ? `<div class="cvp-min-row"><div class="cvp-min-date">Compétences</div><div class="cvp-min-detail cvp-chips">${skillsHtml}</div></div>` : ''
                }${
                  cv.languages && cv.languages.length ? `<div class="cvp-min-row"><div class="cvp-min-date">Langues</div><div class="cvp-min-detail cvp-chips">${langsHtml}</div></div>` : ''
                }</div>`
              : ''
          }
          ${atsFooterHtml}
        </div>
      `;
    }

    if (tpl === 'terrain') {
      const baseContacts = [
        cv.phone ? `Tél : ${cv.phone}` : '',
        cv.email ? `Email : ${cv.email}` : '',
        cv.location ? `Ville : ${cv.location}` : '',
      ].filter(Boolean);
      const permitBadges = [
        ...(Array.isArray(cv.permits) ? cv.permits : []),
        ...(cv.drivingLicense ? [cv.drivingLicense] : []),
      ];
      return `
        <div class="cvp-sheet cvp-a4 cvp-terrain cvp-sp-${st.spacing}" style="${styleVars}">
          <div class="cvp-terrain-head" style="background:${accent};">
            ${photoTag}
            <div>
              <h2 class="cvp-name" style="color:#fff;">${escHtml(cv.fullName || 'Votre Nom')}</h2>
              ${cv.jobTitle ? `<div class="cvp-role" style="color:rgba(255,255,255,0.94);">${escHtml(cv.jobTitle)}</div>` : ''}
              ${baseContacts.length ? `<div class="cvp-contact-line" style="color:#fff;">${escHtml(baseContacts.join('  •  '))}</div>` : ''}
            </div>
          </div>
          <div class="cvp-terrain-body">
            ${
              permitBadges.length
                ? `<div class="cvp-terrain-permits" style="border-color:${accent};"><span class="cvp-terrain-plabel" style="color:${accent};">Permis &amp; Habilitations</span><div class="cvp-chips">${permitBadges.map((p) => `<span class="cvp-chip cvp-chip-strong" style="border-color:${accent};color:${accent};">${escHtml(p)}</span>`).join('')}</div></div>`
                : ''
            }
            ${cv.summary ? `<div class="cvp-sec"><h4 style="color:${secColor};">Profil opérationnel</h4><p class="cvp-desc">${escHtml(cv.summary)}</p></div>` : ''}
            ${jobsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Expériences terrain</h4><div class="cvp-terrain-jobs">${jobsHtml}</div></div>` : ''}
            ${eduHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Formations, CACES &amp; Diplômes</h4>${eduHtml}</div>` : ''}
            ${
              skillsHtml || langsHtml
                ? `<div class="cvp-two-footer">
                    ${skillsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Compétences</h4><div class="cvp-chips">${skillsHtml}</div></div>` : ''}
                    ${langsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Langues</h4><div class="cvp-chips">${langsHtml}</div></div>` : ''}
                  </div>`
                : ''
            }
            ${atsFooterHtml}
          </div>
        </div>
      `;
    }

    return `
      <div class="cvp-sheet cvp-a4 cvp-creative cvp-sp-${st.spacing}" style="${styleVars}">
        <div class="cvp-creative-banner" style="border-bottom:5px solid ${accent};">
          ${photoTag}
          <div>
            <h2 class="cvp-name" style="color:#fff;">${escHtml(cv.fullName || 'Votre Nom')}</h2>
            ${cv.jobTitle ? `<div class="cvp-role" style="color:#99f6e4;">${escHtml(cv.jobTitle)}</div>` : ''}
            ${contactArr.length ? `<div class="cvp-contact-line" style="color:#e2e8f0;">${escHtml(contactArr.join('  |  '))}</div>` : ''}
          </div>
        </div>
        <div class="cvp-creative-body">
          ${cv.summary ? `<div class="cvp-creative-summary" style="border-left:4px solid ${accent};">${escHtml(cv.summary)}</div>` : ''}
          ${jobsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Expériences professionnelles</h4><div class="cvp-creative-tl">${jobsHtml}</div></div>` : ''}
          ${eduHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Formations</h4>${eduHtml}</div>` : ''}
          ${
            skillsHtml || langsHtml
              ? `<div class="cvp-two-footer">
                  ${skillsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Compétences</h4><div class="cvp-chips">${skillsHtml}</div></div>` : ''}
                  ${langsHtml ? `<div class="cvp-sec"><h4 style="color:${secColor};">Langues</h4><div class="cvp-chips">${langsHtml}</div></div>` : ''}
                </div>`
              : ''
          }
          ${atsFooterHtml}
        </div>
      </div>
    `;
  }

  function generateScannedDocumentPdfBytes(jpegDataUrls, title = 'Document scanné') {
    const pages = Array.isArray(jpegDataUrls) ? jpegDataUrls.filter(Boolean) : [];
    const doc = new PdfDoc();
    const margin = 18;
    const maxW = PAGE_W - margin * 2;
    const maxH = PAGE_H - margin * 2;
    let addedPages = 0;

    for (const dataUrl of pages) {
      const img = doc.addJpegImage(dataUrl);
      if (!img) continue;
      if (addedPages > 0) doc.addPage();
      const ratio = Math.min(maxW / img.width, maxH / img.height);
      const drawW = img.width * ratio;
      const drawH = img.height * ratio;
      const x = (PAGE_W - drawW) / 2;
      const yTop = (PAGE_H - drawH) / 2;
      doc.drawJpeg(img, x, yTop, drawW, drawH);
      addedPages += 1;
    }

    if (addedPages === 0) {
      throw new Error('Aucune page JPEG valide à convertir en PDF.');
    }

    return doc.toUint8Array({
      title: String(title || 'Document scanné').slice(0, 100),
      subject: 'Document numérisé dans Mon Coffre Privé',
    });
  }

  function generateScannedDocumentPdfDataUrl(jpegDataUrls, title = 'Document scanné') {
    const bytes = generateScannedDocumentPdfBytes(jpegDataUrls, title);
    return `data:application/pdf;base64,${uint8ArrayToBase64(bytes)}`;
  }

  function buildCoverLetterBodyDraft(cvData, letterMeta) {
    const cv = cvData && typeof cvData === 'object' ? cvData : {};
    const cl = letterMeta && typeof letterMeta === 'object' ? letterMeta : {};
    const company = String(cl.company || '').trim() || 'votre entreprise';
    const targetRole = String(cl.jobTitle || cv.jobTitle || '').trim() || 'le poste proposé';
    const tpl = ['formelle', 'dynamique', 'courte'].includes(cl.template) ? cl.template : 'formelle';

    const latestJob = Array.isArray(cv.jobs) && cv.jobs.length ? cv.jobs[0] : null;
    const permitsText = formatPermitsLabel(cv);
    const topSkills = Array.isArray(cv.skills) && cv.skills.length ? cv.skills.slice(0, 4).join(', ') : '';
    const recipient = String(cl.recipient || 'Madame, Monsieur').trim() || 'Madame, Monsieur';

    if (tpl === 'courte') {
      const lines = [
        `${recipient},`,
        '',
        `Actuellement à la recherche d'un nouveau défi professionnel, je vous soumets ma candidature pour le poste de ${targetRole} au sein de ${company}.`,
        latestJob
          ? `Mon expérience récente en tant que ${latestJob.role || 'collaborateur'}${latestJob.company ? ` chez ${latestJob.company}` : ''} m'a permis de développer rigueur, autonomie et sens des responsabilités.`
          : `Sérieux(se), motivé(e) et immédiatement opérationnel(le), je saurai m'investir pleinement dans les missions confiées.`,
        topSkills || permitsText
          ? `Je dispose notamment des atouts suivants : ${[topSkills, permitsText].filter(Boolean).join(' • ')}.`
          : '',
        '',
        `Disponible pour un entretien à votre convenance, je vous prie d'agréer mes salutations distinguées.`,
      ].filter((line, i, arr) => !(line === '' && arr[i - 1] === ''));
      return lines.join('\n');
    }

    if (tpl === 'dynamique') {
      const p1 = cv.summary
        ? cv.summary.trim()
        : `Fort(e) d'un parcours solide sur le terrain et animé(e) par le goût du travail bien fait, je souhaite mettre mon énergie et mon professionnalisme au service de ${company} pour le poste de ${targetRole}.`;
      const p2 = latestJob
        ? `Lors de mon expérience comme ${latestJob.role || 'professionnel'}${latestJob.company ? ` chez ${latestJob.company}` : ''}, j'ai démontré ma capacité à respecter les délais, la sécurité et les exigences de qualité.${topSkills ? ` Mes points forts : ${topSkills}.` : ''}`
        : `Polyvalent(e) et réactif(ve), je m'adapte rapidement aux outils et aux méthodes de travail de votre équipe.${topSkills ? ` Compétences clés : ${topSkills}.` : ''}`;
      const p3 = permitsText
        ? `Titulaire de : ${permitsText}, je suis immédiatement mobile et disponible pour échanger lors d'un entretien.`
        : `Je serais ravi(e) d'échanger avec vous lors d'un prochain entretien afin de vous présenter ma motivation.`;
      return [
        `${recipient},`,
        '',
        p1,
        '',
        p2,
        '',
        p3,
        '',
        `Dans l'attente de votre retour, je vous prie d'agréer mes salutations respectueuses.`,
      ].join('\n');
    }

    // Formelle
    const expSentence = latestJob
      ? `Au cours de mon expérience en tant que ${latestJob.role || 'salarié'}${latestJob.company ? ` au sein de ${latestJob.company}` : ''}, j'ai acquis une solide maîtrise opérationnelle ainsi qu'un fort esprit d'équipe.`
      : `Doté(e) d'un grand sens de l'organisation et d'une réelle fiabilité professionnelle, je souhaite aujourd'hui m'engager durablement dans une structure reconnue telle que ${company}.`;
    const skillSentence = [
      topSkills ? `Compétences principales : ${topSkills}.` : '',
      permitsText ? `Qualifications et mobilité : ${permitsText}.` : '',
    ]
      .filter(Boolean)
      .join(' ');

    return [
      `${recipient},`,
      '',
      `C'est avec un vif intérêt que je vous adresse ma candidature pour le poste de ${targetRole} au sein de ${company}.`,
      '',
      cv.summary ? cv.summary.trim() : expSentence,
      skillSentence ? `\n${skillSentence}` : '',
      '',
      `Sérieux(se), ponctuel(le) et attaché(e) à la qualité du travail accompli, je reste à votre entière disposition pour convenir d'un entretien au cours duquel je pourrai vous exposer plus en détail mes motivations.`,
      '',
      `Je vous prie d'agréer, ${recipient}, l'expression de mes salutations distinguées.`,
    ]
      .join('\n')
      .replace(/\n{3,}/g, '\n\n');
  }

  function renderCoverLetterIntoDoc(doc, cvData, letterMeta) {
    const cv = cvData && typeof cvData === 'object' ? cvData : {};
    const cl = letterMeta && typeof letterMeta === 'object' ? letterMeta : {};
    const st = resolveCvStyle(cv);
    const tpl = ['formelle', 'dynamique', 'courte'].includes(cl.template) ? cl.template : 'formelle';

    const dark = st.textRgb;
    const muted = [0.38, 0.45, 0.54];
    const white = [1, 1, 1];
    const margin = 48;
    const contentW = PAGE_W - margin * 2;
    const fullName = String(cv.fullName || 'Votre Nom').trim();
    const senderContacts = buildLabeledContacts(cv);
    const company = String(cl.company || '').trim();
    const recipient = String(cl.recipient || 'Madame, Monsieur').trim();
    const role = String(cl.jobTitle || cv.jobTitle || '').trim();
    const locDate =
      String(cl.locationDate || '').trim() ||
      `${cv.location ? cv.location.trim() + ', le ' : 'Le '}${new Date().toLocaleDateString('fr-FR')}`;
    const bodyText = String(cl.body || '').trim() || buildCoverLetterBodyDraft(cv, cl);

    let y = 52;
    if (tpl === 'dynamique') {
      doc.fillRect(0, 0, PAGE_W, 118, st.accentRgb);
      doc.drawText(margin, 44, fullName, { size: 20, bold: true, color: white });
      if (role) {
        doc.drawText(margin, 66, `Candidature : ${role}`, { size: 11.5, bold: true, color: [0.92, 0.97, 0.99] });
      }
      const inlineContacts = senderContacts.slice(0, 3).join('   •   ');
      if (inlineContacts) {
        doc.drawText(margin, 90, inlineContacts, { size: 8.8, color: [0.95, 0.98, 1] });
      }
      y = 148;
    } else if (tpl === 'courte') {
      doc.fillRect(0, 0, 8, PAGE_H, st.accentRgb);
      doc.drawText(margin, 48, fullName, { size: 19, bold: true, color: dark });
      let sy = 66;
      for (const line of senderContacts.slice(0, 4)) {
        doc.drawText(margin, sy, line, { size: 8.8, color: muted });
        sy += 12;
      }
      y = Math.max(sy + 14, 128);
      doc.drawLine(margin, y - 6, PAGE_W - margin, y - 6, st.accentRgb, 1.4);
    } else {
      // formelle
      doc.fillRect(0, 0, PAGE_W, 8, st.accentRgb);
      doc.drawText(margin, 46, fullName, { size: 17.5, bold: true, color: dark });
      let sy = 64;
      for (const line of senderContacts.slice(0, 4)) {
        doc.drawText(margin, sy, line, { size: 9, color: muted });
        sy += 12.5;
      }
      y = Math.max(sy + 12, 122);
    }

    // Recipient block (right aligned column)
    const rightColX = PAGE_W - margin - 210;
    let ry = tpl === 'dynamique' ? 148 : 54;
    if (company) {
      doc.drawText(rightColX, ry, `À l'attention de : ${company}`, { size: 10, bold: true, color: dark });
      ry += 14;
    }
    if (recipient) {
      doc.drawText(rightColX, ry, recipient, { size: 9.5, color: muted });
      ry += 14;
    }
    doc.drawText(rightColX, ry + 6, locDate, { size: 9.2, italic: true, color: muted });
    y = Math.max(y, ry + 34);

    // Objet
    const objetLine = `Objet : Candidature au poste de ${role || 'collaborateur'}${company ? ` — ${company}` : ''}`;
    if (tpl === 'dynamique') {
      doc.fillRect(margin, y - 13, contentW, 24, [0.95, 0.97, 0.99]);
      doc.fillRect(margin, y - 13, 3.5, 24, st.accentRgb);
      doc.drawText(margin + 10, y + 2, objetLine, { size: 10.5, bold: true, color: st.accentRgb });
    } else {
      doc.drawText(margin, y, objetLine, { size: 10.8, bold: true, color: st.accentRgb });
    }
    y += 32;

    // Body paragraphs
    const fontSize = tpl === 'courte' ? 10.6 : 10.2;
    const lineHeight = tpl === 'courte' ? 15.8 : 15;
    const paragraphs = bodyText.split('\n');
    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        y += 10;
        continue;
      }
      const wrapped = wrapLines(trimmed, contentW, fontSize, false);
      for (const line of wrapped) {
        if (y > PAGE_H - 72) {
          doc.addPage();
          if (tpl === 'courte') doc.fillRect(0, 0, 8, PAGE_H, st.accentRgb);
          y = 54;
        }
        doc.drawText(margin, y, line, { size: fontSize, color: dark });
        y += lineHeight;
      }
    }

    // Signature
    if (y > PAGE_H - 90) {
      doc.addPage();
      y = 64;
    } else {
      y += 24;
    }
    doc.drawText(PAGE_W - margin - 170, y, fullName, { size: 11.2, bold: true, color: st.accentRgb });
    return { fullName, objetLine };
  }

  function generateCoverLetterPdfBytes(cvData, letterMeta) {
    const doc = new PdfDoc();
    const info = renderCoverLetterIntoDoc(doc, cvData, letterMeta);
    return doc.toUint8Array({
      title: `${info.fullName} - Lettre de motivation`,
      subject: info.objetLine,
    });
  }

  function generateCoverLetterPdfDataUrl(cvData, letterMeta) {
    const bytes = generateCoverLetterPdfBytes(cvData, letterMeta);
    return `data:application/pdf;base64,${uint8ArrayToBase64(bytes)}`;
  }

  function generateCombinedCvAndCoverPdfBytes(cvData, letterMeta) {
    const doc = new PdfDoc();
    const cv = renderCvIntoDoc(doc, cvData);
    doc.addPage();
    renderCoverLetterIntoDoc(doc, cv, letterMeta);

    const allMetaKeywords = [
      ...(Array.isArray(cv.atsKeywords) ? cv.atsKeywords : []),
      ...(Array.isArray(cv.skills) ? cv.skills : []),
      ...(Array.isArray(cv.permits) ? cv.permits.map((p) => `Permis ${p}`) : []),
    ].filter(Boolean);

    return doc.toUint8Array({
      title: `Dossier Candidature - ${cv.fullName || 'Candidat'}`,
      author: cv.fullName || '',
      subject: `CV + Lettre de motivation (${(letterMeta && letterMeta.jobTitle) || cv.jobTitle || 'Candidature'})`,
      keywords: allMetaKeywords.join(', '),
    });
  }

  function generateCombinedCvAndCoverPdfDataUrl(cvData, letterMeta) {
    const bytes = generateCombinedCvAndCoverPdfBytes(cvData, letterMeta);
    return `data:application/pdf;base64,${uint8ArrayToBase64(bytes)}`;
  }

  function renderCoverLetterHtmlPreview(cvData, letterMeta) {
    const cv = cvData && typeof cvData === 'object' ? cvData : {};
    const cl = letterMeta && typeof letterMeta === 'object' ? letterMeta : {};
    const st = resolveCvStyle(cv);
    const tpl = ['formelle', 'dynamique', 'courte'].includes(cl.template) ? cl.template : 'formelle';
    const accent = st.accentHex;
    const fullName = escHtml(cv.fullName || 'Votre Nom');
    const contacts = buildLabeledContacts(cv);
    const company = String(cl.company || '').trim();
    const recipient = String(cl.recipient || 'Madame, Monsieur').trim();
    const role = String(cl.jobTitle || cv.jobTitle || '').trim();
    const locDate =
      String(cl.locationDate || '').trim() ||
      `${cv.location ? cv.location.trim() + ', le ' : 'Le '}${new Date().toLocaleDateString('fr-FR')}`;
    const bodyText = String(cl.body || '').trim() || buildCoverLetterBodyDraft(cv, cl);
    const bodyHtml = bodyText
      .split(/\n{2,}/)
      .map((para) => `<p class="cl-para">${escHtml(para).replace(/\n/g, '<br/>')}</p>`)
      .join('');
    const objetText = `Objet : Candidature au poste de ${role || 'collaborateur'}${company ? ` — ${company}` : ''}`;

    return `
      <div class="cvp-sheet cvp-a4 cl-sheet cl-tpl-${tpl}" style="--cv-accent:${accent};--cv-text-color:${st.textColorHex};">
        ${
          tpl === 'dynamique'
            ? `<div class="cl-dyn-banner" style="background:${accent};">
                 <div class="cl-dyn-name">${fullName}</div>
                 ${role ? `<div class="cl-dyn-role">Candidature : ${escHtml(role)}</div>` : ''}
                 ${contacts.length ? `<div class="cl-dyn-contacts">${contacts.slice(0, 3).map(escHtml).join(' &nbsp;•&nbsp; ')}</div>` : ''}
               </div>`
            : `<div class="cl-top-bar" style="${tpl === 'formelle' ? `border-top:8px solid ${accent};` : `border-left:8px solid ${accent};`}"></div>`
        }
        <div class="cl-inner">
          <div class="cl-header-cols">
            ${
              tpl !== 'dynamique'
                ? `<div class="cl-sender">
                     <div class="cl-sender-name">${fullName}</div>
                     ${contacts.map((c) => `<div class="cl-sender-line">${escHtml(c)}</div>`).join('')}
                   </div>`
                : '<div></div>'
            }
            <div class="cl-recipient">
              ${company ? `<div class="cl-rec-company">À l'attention de : ${escHtml(company)}</div>` : ''}
              ${recipient ? `<div class="cl-rec-person">${escHtml(recipient)}</div>` : ''}
              <div class="cl-rec-date">${escHtml(locDate)}</div>
            </div>
          </div>
          <div class="cl-objet" style="color:${accent};${tpl === 'dynamique' ? `border-left:4px solid ${accent};background:#f1f5f9;` : ''}">${escHtml(objetText)}</div>
          <div class="cl-body">${bodyHtml}</div>
          <div class="cl-signature" style="color:${accent};">${fullName}</div>
        </div>
      </div>
    `;
  }

  return {
    generateCvPdfBytes,
    generateCvPdfDataUrl,
    generateCoverLetterPdfBytes,
    generateCoverLetterPdfDataUrl,
    generateCombinedCvAndCoverPdfBytes,
    generateCombinedCvAndCoverPdfDataUrl,
    buildCoverLetterBodyDraft,
    renderCoverLetterHtmlPreview,
    generateScannedDocumentPdfBytes,
    generateScannedDocumentPdfDataUrl,
    renderCvHtmlPreview,
    formatPermitsLabel,
    buildLabeledContacts,
  };
}));
