// Writes a small, real .xlsx file (one sheet, header, total row, formulas). No library.
const enc = new TextEncoder();
const x = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); // eslint-disable-line no-control-regex
const col = (i) => String.fromCharCode(65 + i); // up to 26 columns

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i += 1) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(files) {
  const parts = [], dir = []; let at = 0;
  const rec = (sig, body) => { const b = new Uint8Array(4 + body.length * 2); const v = new DataView(b.buffer); v.setUint32(0, sig, true); body.forEach((n, i) => v.setUint16(4 + i * 2, n, true)); return b; };
  const w = (n) => [n & 0xffff, n >>> 16];
  files.forEach(([name, text]) => {
    const n = enc.encode(name), d = enc.encode(text), c = w(crc32(d)), s = w(d.length);
    const common = [20, 0x0800, 0, 0, 0x5c21, ...c, ...s, ...s, n.length, 0]; // stored, dated 1 Jan 2026
    parts.push(rec(0x04034b50, common), n, d);
    dir.push(rec(0x02014b50, [20, ...common, 0, 0, 0, 0, 0, ...w(at)]), n);
    at += 30 + n.length + d.length;
  });
  const size = dir.reduce((s, b) => s + b.length, 0);
  const all = [...parts, ...dir, rec(0x06054b50, [0, 0, files.length, files.length, ...w(size), ...w(at), 0])];
  const out = new Uint8Array(all.reduce((s, b) => s + b.length, 0)); let p = 0;
  all.forEach((b) => { out.set(b, p); p += b.length; });
  return out;
}

/** sheet = { name, head[], rows[][], total[], widths[], center[] }; a cell is text, a number or { f: formula, v: value }. */
export function xlsxBytes(sheet) {
  const { head, rows, total, widths, center = [] } = sheet;
  // styles: 1 header, 2 text, 3 centred, 4 money, 5 total text, 6 total centred, 7 total money
  const cell = (v, c, r, st) => {
    const ref = `${col(c)}${r}`;
    if (v && typeof v === 'object') return `<c r="${ref}" s="${st}"><f>${x(v.f)}</f><v>${v.v}</v></c>`;
    if (typeof v === 'number') return `<c r="${ref}" s="${st}"><v>${v}</v></c>`;
    return v === '' || v == null ? `<c r="${ref}" s="${st}"/>` : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  };
  const line = (vals, r, styles) => `<row r="${r}"${r === 1 ? ' ht="24" customHeight="1"' : ''}>${vals.map((v, c) => cell(v, c, r, styles(c))).join('')}</row>`;
  const lastCol = head.length - 1;
  const body = [line(head, 1, () => 1), ...rows.map((r, i) => line(r, i + 2, (c) => (c === lastCol ? 4 : center.includes(c) ? 3 : 2)))];
  if (total) body.push(line(total, rows.length + 2, (c) => (c === lastCol ? 7 : center.includes(c) ? 6 : 5)));
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006';
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const xf = (font, fill, num, h) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"${h ? ` horizontal="${h}"` : ''}/></xf>`;
  const side = (s) => `<${s} style="thin"><color rgb="FFD5DCE8"/></${s}>`;
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${x(sheet.name || 'Sheet1').slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${H}<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0D1B3E"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3EBD6"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${side('left')}${side('right')}${side('top')}${side('bottom')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(1, 2, 0, 'center')}${xf(0, 0, 0)}${xf(0, 0, 0, 'center')}${xf(0, 0, 164, 'right')}${xf(2, 3, 0)}${xf(2, 3, 0, 'center')}${xf(2, 3, 164, 'right')}</cellXfs></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${H}<worksheet xmlns="${main}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body.join('')}</sheetData><autoFilter ref="A1:${col(lastCol)}${rows.length + 1}"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`],
  ]);
}

export function downloadXlsx(name, sheet) {
  const url = URL.createObjectURL(new Blob([xlsxBytes(sheet)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
