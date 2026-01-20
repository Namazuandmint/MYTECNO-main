-- 既存の 'username' カラムを 'email' にリネーム
ALTER TABLE users RENAME COLUMN username TO email;

-- 既存の 'name' カラムを 'display_name' にリネーム
-- 注意: 'name' カラムが存在しない場合はエラーになります。
-- また、'name' カラムのデータが新しい 'display_name' カラムとして一意である必要はありません（ログインには使用しないため）。
-- もし 'name' カラムが存在しない場合は、このスクリプトを調整する必要があります。
ALTER TABLE users RENAME COLUMN name TO display_name;

-- 必要に応じて、既存のユーザーの 'display_name' が NULL の場合にデフォルト値を設定
-- 例: UPDATE users SET display_name = '未設定' WHERE display_name IS NULL;