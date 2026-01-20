import { readFile } from 'fs/promises';
import * as XLSX from 'xlsx';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'testdata', '国際理工カレッジ_進級制作_テストデータ.xlsx');

try {
    const buffer = await readFile(filePath);
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    // raw: false で読み込み（日付などを文字列に変換）
    const jsonDataFormatted = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' });

    console.log('=== Headers (Formatted) ===');
    console.log(jsonDataFormatted[0]);
    console.log('\n=== First 3 Data Rows (Formatted) ===');
    for (let i = 1; i <= 3 && i < jsonDataFormatted.length; i++) {
        console.log(`\nRow ${i}:`);
        jsonDataFormatted[i].forEach((cell, idx) => {
            console.log(`  [${idx}]: "${cell}" (type: ${typeof cell})`);
        });
    }
} catch (error) {
    console.error('Error:', error);
}
