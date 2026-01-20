// server.tsに新規部署確認ロジックを追加するスクリプト
const fs = require('fs');
const path = require('path');

const serverPath = path.join(__dirname, 'server.ts');
let content = fs.readFileSync(serverPath, 'utf8');

// 1. Line 1370の後に新規部署検出ロジックを挿入
const insertionPoint = content.indexOf('    // 各ユーザーを処理');
if (insertionPoint === -1) {
    console.error('❌ 挿入ポイントが見つかりません');
    process.exit(1);
}

const newDepartmentDetectionCode = `
    // 新規部署を検出
    const allDepartmentNames = new Set<string>();
    usersToRegister.forEach(user => {
      if (user.departmentName) {
        allDepartmentNames.add(user.departmentName);
      }
    });

    const newDepartments: string[] = [];
    allDepartmentNames.forEach(deptName => {
      if (!departmentMap.has(deptName)) {
        newDepartments.push(deptName);
      }
    });

    // 新規部署があり、まだ承認されていない場合は承認を求める
    if (newDepartments.length > 0 && approvedNewDepartments.length === 0) {
      await connection.end();
      return res.status(200).json({
        requiresApproval: true,
        newDepartments: newDepartments,
        message: '新しい部署が検出されました。承認してください。'
      });
    }

    // 承認された新規部署を作成
    for (const deptName of approvedNewDepartments) {
      if (!departmentMap.has(deptName)) {
        const [insertResult]: [any, any] = await connection.execute(
          'INSERT INTO departments (name) VALUES (?)',
          [deptName]
        );
        const newDeptId = insertResult.insertId as number;
        departmentMap.set(deptName, newDeptId);
        console.log(\`新しい部署を作成しました: \${deptName} (ID: \${newDeptId})\`);
      }
    }

`;

content = content.slice(0, insertionPoint) + newDepartmentDetectionCode + content.slice(insertionPoint);

// 2. 自動部署作成ロジックを削除(Line 1388-1398付近)
const autoCreatePattern = /\/\/ 部署名から部署IDを取得、存在しない場合は新規作成[\s\S]*?console\.log\(`新しい部署を作成しました: \${departmentName} \(ID: \${departmentId}\)`\);[\s\S]*?}/;
content = content.replace(autoCreatePattern, `// 部署名から部署IDを取得
        let departmentId = departmentMap.get(departmentName);
        if (!departmentId) {
          // 承認されていない新規部署の場合はエラー
          results.push({ employeeId, status: 'error', message: \`部署「\${departmentName}」が承認されていません。\` });
          continue;
        }`);

// ファイルを保存
fs.writeFileSync(serverPath, content, 'utf8');
console.log('✅ server.tsを更新しました');
