import { TextEncoder } from 'util';
import fs from 'fs';
test('writes a file with the zip signature', () => {
  global.TextEncoder = TextEncoder;
  const { xlsxBytes } = require('./xlsx');
  const b = xlsxBytes({ name: 'A & B', head: ['Name', 'N'], rows: [['ਅਮਨ <x> ✓', { f: '1+1', v: 2 }]], total: ['Total', { f: 'SUM(B2:B2)', v: 2 }], widths: [20, 10] });
  expect(Array.from(b.slice(0, 4))).toEqual([80, 75, 3, 4]);
  if (process.env.XLSX_OUT) fs.writeFileSync(process.env.XLSX_OUT, Buffer.from(b));
});
