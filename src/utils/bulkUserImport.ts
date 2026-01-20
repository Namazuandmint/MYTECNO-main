// 一括ユーザー登録用のヘルパー関数とロジック

/**
 * 役職から役割へのマッピング
 */
export function mapJobTitleToRole(jobTitle: string): '社員' | '承認者' | '管理者' {
    const title = jobTitle.toLowerCase();

    // 管理者: 会長、社長、副社長、専務、常務、部長など
    if (title.includes('会長') || title.includes('社長') || title.includes('副社長') ||
        title.includes('専務') || title.includes('常務') || title.includes('部長')) {
        return '管理者';
    }

    // 承認者: 課長、マネージャー、リーダーなど
    if (title.includes('課長') || title.includes('マネージャー') || title.includes('リーダー') ||
        title.includes('主任') || title.includes('係長')) {
        return '承認者';
    }

    // デフォルトは社員
    return '社員';
}

/**
 * Excelの行データからユーザーオブジェクトを生成
 * 
 * Excel構造:
 * - 列0: 社員番号
 * - 列1: 姓
 * - 列2: 名
 * - 列3: 部署
 * - 列4: グループ (スキップ)
 * - 列5: 役職
 * - 列6: 入社年
 */
export function parseExcelRowToUser(row: any[]): {
    employeeId: string;
    display_name: string;
    email: string;
    password: string;
    departmentName: string;
    role: string;
} | null {
    // セルの値を文字列に変換し、トリム
    const getString = (val: any): string => {
        if (val === null || val === undefined) return '';
        return String(val).trim();
    };

    const employeeId = getString(row[0]);      // 社員番号
    const lastName = getString(row[1]);        // 姓
    const firstName = getString(row[2]);       // 名
    const departmentName = getString(row[3]);  // 部署
    // row[4] is グループ, skip
    const jobTitle = getString(row[5]);        // 役職
    const joinYear = getString(row[6]);        // 入社年

    // 必須項目チェック（役職は任意、デフォルトは社員）
    if (!employeeId || !lastName || !firstName || !departmentName) {
        return null;
    }

    // 姓名を結合
    const display_name = `${lastName} ${firstName}`.trim();

    // メールアドレスを生成（プレースホルダー）
    const email = `${employeeId.toLowerCase()}@placeholder.local`;

    // 初期パスワードを生成（社員番号 + 入社年）
    // 入社年が空の場合は社員番号のみ
    const password = joinYear ? `${employeeId}${joinYear}` : employeeId;

    // 役職を役割にマッピング（役職が空の場合はデフォルトで社員）
    const role = jobTitle ? mapJobTitleToRole(jobTitle) : '社員';

    return {
        employeeId,
        display_name,
        email,
        password,
        departmentName,
        role,
    };
}
