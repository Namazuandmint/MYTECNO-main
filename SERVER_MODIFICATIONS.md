# server.ts 修正手順 (簡易版)

## 必要な修正

`server.ts`の自動編集ツールが正しく動作しないため、以下の3つの修正を手動で行ってください。

### 1. ボディパーサーの制限を増やす (Line 18-19)

**場所**: Line 18付近

**現在:**
```typescript
app.use(express.json());
```

**修正後:**
```typescript
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
```

### 2. approvedNewDepartmentsの宣言を追加 (Line 1359)

**場所**: Line 1359付近 (`const results` の直後)

**現在:**
```typescript
const results: Array<{ employeeId: string; status: 'success' | 'error'; message: string }> = [];
```

**修正後:**
```typescript
const results: Array<{ employeeId: string; status: 'success' | 'skipped' | 'error'; message: string }> = [];
const approvedNewDepartments: string[] = req.body.approvedNewDepartments || [];
```

### 3. 新規部署検出ロジックを追加 (Line 1370)

**場所**: `// 各ユーザーを処理` のコメントの**直前**に以下を挿入

```typescript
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
        console.log(`新しい部署を作成しました: ${deptName} (ID: ${newDeptId})`);
      }
    }

```

### 4. 自動部署作成ロジックを削除 (Line 1388-1398)

**場所**: Line 1388付近

**現在:**
```typescript
        // 部署名から部署IDを取得、存在しない場合は新規作成
        let departmentId = departmentMap.get(departmentName);
        if (!departmentId) {
          const [insertResult]: [any, any] = await connection.execute(
            'INSERT INTO departments (name) VALUES (?)',
            [departmentName]
          );
          departmentId = insertResult.insertId as number;
          departmentMap.set(departmentName, departmentId);
          console.log(`新しい部署を作成しました: ${departmentName} (ID: ${departmentId})`);
        }
```

**修正後:**
```typescript
        // 部署名から部署IDを取得
        let departmentId = departmentMap.get(departmentName);
        if (!departmentId) {
          // 承認されていない新規部署の場合はエラー
          results.push({ employeeId, status: 'error', message: `部署「${departmentName}」が承認されていません。` });
          continue;
        }
```

## 修正後

サーバーを再起動して、エラーがないことを確認してください。
