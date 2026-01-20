import * as XLSX from 'xlsx';
import path from 'path';

const filePath = path.join('testdata', '国際理工カレッジ_進級制作_テストデータ.xlsx');
const workbook = XLSX.readFile(filePath);
const sheetName = workbook.SheetNames[0];
const worksheet = workbook.Sheets[sheetName];
const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

console.log('Headers:', jsonData[0]);
console.log('First Row:', jsonData[1]);
