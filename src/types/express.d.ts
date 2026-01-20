// このファイルでExpressの型定義を拡張します
declare namespace Express {
  export interface User {
    id: number;
    username: string; // This will now be employeeId
    role: string;
    departmentName: string;
    employeeId?: string;
    name?: string; // This will now be display_name
    needsProfileSetup?: boolean;
    email?: string;
  }
}
