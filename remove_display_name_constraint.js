// display_nameのユニーク制約を削除するスクリプト
require('dotenv').config();
const mysql = require('mysql2/promise');

(async () => {
    try {
        const conn = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_DATABASE || 'mytec'
        });

        console.log('データベースに接続しました');

        // ユニーク制約を削除
        await conn.execute('ALTER TABLE users DROP INDEX UQ_users_username');
        console.log('✅ display_nameのユニーク制約を削除しました');

        // 確認
        const [rows] = await conn.execute('SHOW INDEX FROM users WHERE Key_name = "UQ_users_username"');
        if (rows.length === 0) {
            console.log('✅ 制約が正常に削除されました');
        }

        await conn.end();
    } catch (error) {
        console.error('エラー:', error.message);
        if (error.errno === 1091) {
            console.log('ℹ️ 制約は既に存在しません');
        }
    }
})();
