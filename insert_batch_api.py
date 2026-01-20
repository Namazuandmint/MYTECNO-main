# -*- coding: utf-8 -*-
import os

# ファイルパス
server_path = 'server.ts'
api_code_path = 'batch_user_api_complete.txt'

# ファイルを読み込む
with open(server_path, 'r', encoding='utf-8') as f:
    server_content = f.read()

with open(api_code_path, 'r', encoding='utf-8') as f:
    api_code = f.read()

# 挿入位置を見つける
lines = server_content.split('\n')
insert_index = -1

for i, line in enumerate(lines):
    if "app.post('/api/users'" in line:
        # その後の最初の "});" を探す
        for j in range(i + 1, len(lines)):
            if lines[j].strip() == '});':
                insert_index = j + 1
                break
        break

if insert_index == -1:
    print('❌ 挿入位置が見つかりませんでした。')
    exit(1)

# APIコードを挿入
lines.insert(insert_index, '')
lines.insert(insert_index + 1, api_code)

# ファイルに書き込む
new_content = '\n'.join(lines)
with open(server_path, 'w', encoding='utf-8') as f:
    f.write(new_content)

print(f'✅ バックエンドAPIを {insert_index} 行目に挿入しました。')
print('次のステップ: npm run build を実行してください。')
