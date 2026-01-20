import React, { useState } from 'react';
import { Button, Modal, Box, Typography, LinearProgress, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Dialog, DialogTitle, DialogContent, DialogActions, List, ListItem, ListItemText } from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import * as XLSX from 'xlsx';
import { parseExcelRowToUser } from '../utils/bulkUserImport';

interface BulkUserImportProps {
    onImportComplete: () => void;
}

interface ImportResult {
    employeeId: string;
    status: 'success' | 'error';
    message: string;
}

const modalStyle = {
    position: 'absolute' as 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: '80%',
    maxWidth: 800,
    maxHeight: '80vh',
    bgcolor: 'background.paper',
    border: '2px solid #000',
    boxShadow: 24,
    p: 4,
    overflow: 'auto',
};

export default function BulkUserImport({ onImportComplete }: BulkUserImportProps) {
    const [importModalOpen, setImportModalOpen] = useState(false);
    const [importResults, setImportResults] = useState<ImportResult[]>([]);
    const [importProgress, setImportProgress] = useState<{ current: number; total: number } | null>(null);
    const [error, setError] = useState('');

    // 新規部署確認用の状態
    const [departmentConfirmOpen, setDepartmentConfirmOpen] = useState(false);
    const [newDepartments, setNewDepartments] = useState<string[]>([]);
    const [pendingUsers, setPendingUsers] = useState<any[]>([]);

    // 登録前確認用の状態
    const [preConfirmOpen, setPreConfirmOpen] = useState(false);
    const [parsedUsers, setParsedUsers] = useState<any[]>([]);
    const [newDepartmentsFound, setNewDepartmentsFound] = useState<string[]>([]);

    // バッチ登録を実行する共通関数
    const executeBatchRegistration = async (users: any[], approvedDepts: string[] = []) => {
        setImportModalOpen(true);
        setImportResults([]);
        setImportProgress({ current: 0, total: users.length });

        const batchSize = 100; // UIの進捗更新のために小分けにする
        const allResults: ImportResult[] = [];

        for (let i = 0; i < users.length; i += batchSize) {
            const batch = users.slice(i, i + batchSize);
            try {
                const token = localStorage.getItem('token');
                const response = await fetch('http://localhost:3001/api/admin/users/batch', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        users: batch,
                        approvedNewDepartments: approvedDepts
                    }),
                });

                if (!response.ok) throw new Error('Batch request failed');

                const data = await response.json();

                // 新規部署の承認が必要な場合
                if (data.requiresApproval) {
                    setNewDepartments(data.newDepartments);
                    setPendingUsers(users); // 全ユーザーをpendingにする
                    setDepartmentConfirmOpen(true);
                    setImportModalOpen(false);
                    return;
                }

                allResults.push(...data.results);
            } catch (err: any) {
                // バッチ全体が失敗した場合、そのバッチのユーザーを全てエラーとして記録
                batch.forEach(u => {
                    if (u) {
                        allResults.push({ employeeId: u.employeeId, status: 'error', message: '通信エラーまたはサーバーエラー' });
                    }
                });
            }
            setImportProgress({ current: Math.min(i + batchSize, users.length), total: users.length });
        }

        setImportResults(allResults);
        setImportProgress(null);
        onImportComplete();
    };

    // 部署承認ハンドラー
    const handleApproveDepartments = async () => {
        setDepartmentConfirmOpen(false);
        // 承認された部署で再実行
        await executeBatchRegistration(pendingUsers, newDepartments);
    };

    // 部署承認キャンセルハンドラー
    const handleCancelDepartments = () => {
        setDepartmentConfirmOpen(false);
        setNewDepartments([]);
        setPendingUsers([]);
    };

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setError('');
        const reader = new FileReader();

        reader.onload = async (e) => {
            try {
                const data = new Uint8Array(e.target?.result as ArrayBuffer);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const jsonData: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' });

                console.log('Excel Headers:', jsonData[0]);
                console.log('Total rows (including header):', jsonData.length);

                // ヘッダー行を除外してデータ行のみ抽出
                const rows = jsonData.slice(1);
                const usersToImport = rows
                    .map((row) => {
                        const user = parseExcelRowToUser(row);
                        return user;
                    })
                    .filter(u => u !== null);

                console.log('Valid users after filtering:', usersToImport.length);

                // 1000件制限のチェック
                if (usersToImport.length > 1000) {
                    setError(`データ件数が1000件を超えています(${usersToImport.length}件)。最初の1000件のみ処理します。`);
                    usersToImport.splice(1000); // 1000件以降を削除
                }

                if (usersToImport.length === 0) {
                    setError('有効なデータが見つかりませんでした。');
                    return;
                }

                // 既存の部署を取得して新規部署をチェック
                const token = localStorage.getItem('token');
                const deptResponse = await fetch('http://localhost:3001/api/admin/departments', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                let newDepts: string[] = [];
                if (deptResponse.ok) {
                    const existingDepts: string[] = await deptResponse.json();
                    const existingDeptSet = new Set(existingDepts);
                    const importDeptSet = new Set(usersToImport.map(u => u.departmentName).filter(Boolean));

                    importDeptSet.forEach(dept => {
                        if (!existingDeptSet.has(dept)) {
                            newDepts.push(dept);
                        }
                    });
                }

                // 確認画面を表示
                setParsedUsers(usersToImport);
                setNewDepartmentsFound(newDepts);
                setPreConfirmOpen(true);

                // ファイル入力をリセット
                event.target.value = '';
            } catch (err: any) {
                setError(`ファイルの読み込みに失敗しました: ${err.message}`);
            }
        };

        reader.readAsArrayBuffer(file);
    };

    // 登録開始ハンドラー
    const handleStartRegistration = () => {
        setPreConfirmOpen(false);
        // 事前チェックで承認された新規部署を渡す
        executeBatchRegistration(parsedUsers, newDepartmentsFound);
    };

    const successCount = importResults.filter(r => r.status === 'success').length;
    const errorCount = importResults.filter(r => r.status === 'error').length;

    return (
        <>
            <Button
                variant="contained"
                component="label"
                startIcon={<UploadFileIcon />}
                sx={{ mr: 2 }}
            >
                一括登録
                <input
                    type="file"
                    hidden
                    accept=".xlsx,.xls"
                    onChange={handleFileUpload}
                />
            </Button>

            {error && (
                <Typography color="error" sx={{ mt: 2 }}>
                    {error}
                </Typography>
            )}

            <Modal open={importModalOpen} onClose={() => setImportModalOpen(false)}>
                <Box sx={modalStyle}>
                    <Typography variant="h6" component="h2" gutterBottom>
                        一括登録結果
                    </Typography>

                    {importProgress && (
                        <Box sx={{ mb: 3 }}>
                            <Typography variant="body2" gutterBottom>
                                処理中: {importProgress.current} / {importProgress.total}
                            </Typography>
                            <LinearProgress
                                variant="determinate"
                                value={(importProgress.current / importProgress.total) * 100}
                            />
                        </Box>
                    )}

                    {!importProgress && importResults.length > 0 && (
                        <>
                            <Box sx={{ mb: 2 }}>
                                <Typography variant="body1">
                                    成功: {successCount} 件 / 失敗: {errorCount} 件
                                </Typography>
                            </Box>

                            <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
                                <Table stickyHeader size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>社員番号</TableCell>
                                            <TableCell>ステータス</TableCell>
                                            <TableCell>メッセージ</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {importResults.map((result, index) => (
                                            <TableRow key={index}>
                                                <TableCell>{result.employeeId}</TableCell>
                                                <TableCell>
                                                    <Typography color={result.status === 'success' ? 'success.main' : 'error.main'}>
                                                        {result.status === 'success' ? '成功' : '失敗'}
                                                    </Typography>
                                                </TableCell>
                                                <TableCell>{result.message}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>

                            <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
                                <Button onClick={() => setImportModalOpen(false)} variant="contained">
                                    閉じる
                                </Button>
                            </Box>
                        </>
                    )}
                </Box>
            </Modal>

            {/* 登録前確認ダイアログ */}
            <Dialog open={preConfirmOpen} onClose={() => setPreConfirmOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle>一括登録の確認</DialogTitle>
                <DialogContent>
                    <Typography variant="body1" gutterBottom>
                        以下の {parsedUsers.length} 件のユーザーデータを登録します。内容を確認してください。
                    </Typography>

                    {newDepartmentsFound.length > 0 && (
                        <Box sx={{ mb: 2, p: 2, bgcolor: '#fff3e0', borderRadius: 1 }}>
                            <Typography variant="subtitle1" color="warning.main" fontWeight="bold">
                                ⚠️ 以下の部署は新規作成されます:
                            </Typography>
                            <List dense>
                                {newDepartmentsFound.map((dept, index) => (
                                    <ListItem key={index}>
                                        <ListItemText primary={`・ ${dept}`} />
                                    </ListItem>
                                ))}
                            </List>
                            <Typography variant="body2" color="text.secondary">
                                「登録開始」をクリックすると、これらの部署も自動的に作成されます。
                            </Typography>
                        </Box>
                    )}

                    <TableContainer component={Paper} sx={{ maxHeight: 400, mt: 2 }}>
                        <Table stickyHeader size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell>社員番号</TableCell>
                                    <TableCell>氏名</TableCell>
                                    <TableCell>部署</TableCell>
                                    <TableCell>役割</TableCell>
                                    <TableCell>メールアドレス</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {parsedUsers.map((user, index) => (
                                    <TableRow key={index}>
                                        <TableCell>{user.employeeId}</TableCell>
                                        <TableCell>{user.display_name}</TableCell>
                                        <TableCell
                                            sx={{
                                                color: newDepartmentsFound.includes(user.departmentName) ? 'warning.main' : 'inherit',
                                                fontWeight: newDepartmentsFound.includes(user.departmentName) ? 'bold' : 'normal'
                                            }}
                                        >
                                            {user.departmentName}
                                            {newDepartmentsFound.includes(user.departmentName) && ' (新規)'}
                                        </TableCell>
                                        <TableCell>{user.role}</TableCell>
                                        <TableCell>{user.email}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setPreConfirmOpen(false)} color="inherit">
                        キャンセル
                    </Button>
                    <Button onClick={handleStartRegistration} variant="contained" color="primary">
                        登録開始
                    </Button>
                </DialogActions>
            </Dialog>

            {/* 新規部署確認ダイアログ */}
            <Dialog open={departmentConfirmOpen} onClose={handleCancelDepartments}>
                <DialogTitle>新しい部署が検出されました</DialogTitle>
                <DialogContent>
                    <Typography variant="body1" gutterBottom>
                        以下の部署がデータベースに存在しません。これらの部署を作成して登録を続行しますか?
                    </Typography>
                    <List>
                        {newDepartments.map((dept, index) => (
                            <ListItem key={index}>
                                <ListItemText primary={dept} />
                            </ListItem>
                        ))}
                    </List>
                </DialogContent>
                <DialogActions>
                    <Button onClick={handleCancelDepartments} color="inherit">
                        キャンセル
                    </Button>
                    <Button onClick={handleApproveDepartments} variant="contained" color="primary">
                        承認して登録
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
}
