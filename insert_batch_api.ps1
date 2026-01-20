# PowerShellスクリプト: バックエンドAPIコードをserver.tsに挿入

$serverPath = "server.ts"
$apiCodePath = "batch_user_api_complete.txt"

# ファイルを読み込む
$serverContent = Get-Content $serverPath -Raw -Encoding UTF8
$apiCode = Get-Content $apiCodePath -Raw -Encoding UTF8

# 行に分割
$lines = $serverContent -split "`n"
$insertIndex = -1

# 挿入位置を見つける
for ($i = 0; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match "app\.post\('/api/users'") {
        # その後の最初の "});" を探す
        for ($j = $i + 1; $j -lt $lines.Length; $j++) {
            if ($lines[$j].Trim() -eq '});') {
                $insertIndex = $j + 1
                break
            }
        }
        break
    }
}

if ($insertIndex -eq -1) {
    Write-Host "❌ 挿入位置が見つかりませんでした。" -ForegroundColor Red
    exit 1
}

# APIコードを挿入
$newLines = @()
$newLines += $lines[0..($insertIndex-1)]
$newLines += ""
$newLines += $apiCode
$newLines += $lines[$insertIndex..($lines.Length-1)]

# ファイルに書き込む
$newContent = $newLines -join "`n"
[System.IO.File]::WriteAllText($serverPath, $newContent, [System.Text.Encoding]::UTF8)

Write-Host "✅ バックエンドAPIを $insertIndex 行目に挿入しました。" -ForegroundColor Green
Write-Host "次のステップ: npm run build を実行してください。" -ForegroundColor Cyan
