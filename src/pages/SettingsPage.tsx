import React, { Suspense } from 'react';
const AccountSettings = React.lazy(() => import('../components/AccountSettings'));
const AccessibilitySettings = React.lazy(() => import('../components/AccessibilitySettings'));
import { Box, Typography, Divider, Tabs, Tab } from '@mui/material';

function TabPanel({ children, value, index }: { children?: React.ReactNode; value: number; index: number }) {
  return (
    <div role="tabpanel" hidden={value !== index} aria-labelledby={`tab-${index}`}>
      {value === index && <Box sx={{ pt: 2 }}>{children}</Box>}
    </div>
  );
}

export default function SettingsPage() {
  const [tab, setTab] = React.useState(0);

  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 'bold' }}>
        設定
      </Typography>
      <Divider sx={{ mb: 2 }} />

      <Tabs value={tab} onChange={(_, v) => setTab(v)} aria-label="settings-tabs">
        <Tab label="アカウント設定" id="tab-0" />
        <Tab label="アクセシビリティ" id="tab-1" />
      </Tabs>

      <Suspense fallback={<div>読み込み中...</div>}>
        <TabPanel value={tab} index={0}>
          <AccountSettings />
        </TabPanel>
        <TabPanel value={tab} index={1}>
          <AccessibilitySettings />
        </TabPanel>
      </Suspense>
    </Box>
  );
}
