# Read the file
$content = Get-Content -Path "c:\Users\S065\Desktop\進級制作関連フォルダ\MYTEC\server.ts" -Raw -Encoding UTF8

# 1. Update body parser limit
$content = $content -replace 'app\.use\(express\.json\(\)\);', 'app.use(express.json({ limit: ''50mb'' }));
app.use(express.urlencoded({ limit: ''50mb'', extended: true }));'

# 2. Update existing employee check to use 'skipped' status  
$content = $content -replace "results\.push\(\{ employeeId, status: 'error', message: 'この社員番号は既に登録されています。' \}\);", "results.push({ employeeId, status: 'skipped', message: '既に登録済みの社員です' });"

# 3. Remove duplicate batch endpoints (lines 1447-1653)
# Split by lines
$lines = $content -split "`r`n"

# Find all occurrences of the batch endpoint
$batchEndpointLines = @()
for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match "app\.post\('/api/admin/users/batch'") {
        $batchEndpointLines += $i
    }
}

Write-Host "Found batch endpoints at lines: $($batchEndpointLines -join ', ')"

if ($batchEndpointLines.Count -eq 3) {
    # Remove lines from second endpoint (index 1) to before third endpoint (index 2)
    # And remove lines from third endpoint to its end
    
    # Find the end of the second endpoint (look for the next app.post)
    $secondStart = $batchEndpointLines[1]
    $thirdStart = $batchEndpointLines[2]
    
    # Remove from second start to just before password change endpoint
    # Find "// パスワード変更リクエスト"
    $passwordChangeCommentLine = -1
    for ($i = $secondStart; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match "// パスワード変更リクエスト") {
            $passwordChangeCommentLine = $i
            break
        }
    }
    
    if ($passwordChangeCommentLine -gt 0) {
        # Remove lines from secondStart to passwordChangeCommentLine-1
        $linesToKeep = @()
        $linesToKeep += $lines[0..($secondStart-1)]
        $linesToKeep += $lines[$passwordChangeCommentLine..($lines.Count-1)]
        
        $content = $linesToKeep -join "`r`n"
    }
}

# Write the file
$content | Out-File -FilePath "c:\Users\S065\Desktop\進級制作関連フォルダ\MYTEC\server.ts" -Encoding UTF8 -NoNewline

Write-Host "✅ server.ts updated successfully"
