// src/types/ApplicationData.ts

export interface ApplicationData {
  id: number;
  employeeId?: string | null;
  username: string;
  departmentName: string;
  applicationDate: string;
  requestedDate: string;
  reason: string;
  denialReason?: string; // 否認理由を追加
  status: '承認' | '否認' | '申請中';
  approverUsername: string | null;
  approverDepartmentName: string | null;
  processedAt: string | null;
  isSpecialApproval: boolean | number;
  startTime: string | null;
  endTime: string | null;
}
