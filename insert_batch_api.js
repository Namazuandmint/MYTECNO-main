fs.writeFileSync(serverPath, newContent, 'utf8');

console.log(`✅ バックエンドAPIを ${insertIndex} 行目に挿入しました。`);
console.log('次のステップ: npm run build を実行してください。');
