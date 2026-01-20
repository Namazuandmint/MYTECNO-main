# BulkUserImport.tsx 修正手順

## 問題
1. 1000件以上のデータが処理されてしまう
2. プログレスバーが0/1000で止まっている

## 修正箇所

### 1. 1000件制限の追加 (Line 145付近)

**場所**: `console.log('Valid users after filtering:', usersToImport.length);` の直後

**追加するコード**:
```typescript
                // 1000件制限のチェック
                if (usersToImport.length > 1000) {
                    setError(`データ件数が1000件を超えています(${usersToImport.length}件)。最初の1000件のみ処理します。`);
                    usersToImport.splice(1000); // 1000件以降を削除
                }
```

### 2. プログレス更新の追加 (Line 181付近)

**場所**: `allResults.push(...data.results);` の直後

**現在**:
```typescript
                            allResults.push(...data.results);
                        } catch (err: any) {
```

**修正後**:
```typescript
                            allResults.push(...data.results);
                        } catch (err: any) {
```

の間に以下を挿入:

```typescript
                        }
                        setImportProgress({ current: Math.min(i + batchSize, users.length), total: users.length });
                    } catch (err: any) {
```

**注意**: `}` の位置を調整して、`setImportProgress`が`try-catch`ブロックの外側に来るようにしてください。

## 完成形のコード構造

```typescript
for (let i = 0; i < users.length; i += batchSize) {
    const batch = users.slice(i, i + batchSize);
    try {
        // ... fetch処理 ...
        allResults.push(...data.results);
    } catch (err: any) {
        // ... エラー処理 ...
    }
    setImportProgress({ current: Math.min(i + batchSize, users.length), total: users.length });
}
```
