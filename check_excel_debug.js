import { readFile } from 'fs/promises';
import * as XLSX from 'xlsx';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'testdata', '国際理工カレッジ_進級制作_テストデータ.xlsx');
console.log('Target path:', filePath);

try {
    const buffer = await readFile(filePath);
    console.log('File read successfully. Size:', buffer.length);

    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

    console.log('Headers:', jsonData[0]);
    console.log('First Row:', jsonData[1]);
} catch (error) {
    console.error('Error:', error);
}
