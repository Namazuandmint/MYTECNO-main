import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Box } from '@mui/material';
const Sidebar = lazy(() => import('./components/Sidebar'));
const Header = lazy(() => import('./components/Header'));
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';

// Page Components (lazy-loaded for code-splitting)
const LoginPage = lazy(() => import('./pages/LoginPage'));
const ApplicationForm = lazy(() => import('./pages/ApplicationForm'));
const ApplicationList = lazy(() => import('./pages/ApplicationList'));
const ApprovalPage = lazy(() => import('./pages/ApprovalPage'));
const ManagementPage = lazy(() => import('./pages/ManagementPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const AuthCallbackPage = lazy(() => import('./pages/AuthCallbackPage'));
const ProfileSetupModal = lazy(() => import('./components/ProfileSetupModal'));

interface DecodedToken {
  id: number;
  username: string; // This is now the employeeId
  role: string;
  departmentName: string;
  employeeId?: string;
  name?: string; // This is now the display_name
  email?: string;
  needsProfileSetup?: boolean;
  iat: number;
  exp: number;
}

import { SnackbarProvider } from './contexts/SnackbarContext';

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [departmentName, setDepartmentName] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showProfileSetupModal, setShowProfileSetupModal] = useState(false); // New state for modal
  const [isInitialized, setIsInitialized] = useState(false); // Track if initial token check is done

  const handleSidebarToggle = () => {
    setSidebarOpen(!sidebarOpen);
  };

  const handleLogin = (token?: string) => { // token is optional, will read from localStorage if not provided
    const currentToken = token || localStorage.getItem('token');
    if (currentToken) {
      const decodedToken: DecodedToken = jwtDecode(currentToken);
      setIsLoggedIn(true);
      setUserRole(decodedToken.role);
      setUsername(decodedToken.name); // Now 'name' directly holds the display name
      setDepartmentName(decodedToken.departmentName);
      if (decodedToken.needsProfileSetup) {
        setShowProfileSetupModal(true);
      } else {
        setShowProfileSetupModal(false);
      }
    }
  };

  useEffect(() => {
    console.log('[App] Initial token check starting...');
    const token = localStorage.getItem('token');
    console.log('[App] Token found in localStorage:', !!token);
    
    if (token) {
      try {
        const decodedToken: DecodedToken = jwtDecode(token);
        console.log('[App] Token decoded successfully:', { exp: decodedToken.exp, now: Date.now() / 1000 });
        // トークンの有効期限をチェック
        if (decodedToken.exp * 1000 > Date.now()) {
          console.log('[App] Token is valid, setting isLoggedIn to true');
          setIsLoggedIn(true);
          setUserRole(decodedToken.role);
          setUsername(decodedToken.name); // Now 'name' directly holds the display name
          setDepartmentName(decodedToken.departmentName);
          if (decodedToken.needsProfileSetup) {
            setShowProfileSetupModal(true);
          }
        } else {
          // トークン有効期限切れ
          console.log('[App] Token expired, removing from localStorage');
          localStorage.removeItem('token');
          setIsLoggedIn(false);
        }
      } catch (error) {
        console.error('[App] Invalid token:', error);
        localStorage.removeItem('token');
        setIsLoggedIn(false);
      }
    } else {
      console.log('[App] No token in localStorage');
      setIsLoggedIn(false);
    }
    // 初期化完了
    console.log('[App] Setting isInitialized to true');
    setIsInitialized(true);
  }, []);

  console.log('[App] Render - isInitialized:', isInitialized, 'isLoggedIn:', isLoggedIn);

  const handleLogout = async () => {
    const token = localStorage.getItem('token');
    try {
      const response = await fetch('http://localhost:3001/api/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        console.log('Successfully logged out from server');
      } else {
        console.error('Failed to logout from server:', await response.json());
      }
    } catch (error) {
      console.error('Error during logout:', error);
    } finally {
      // サーバーでのログアウト成否に関わらず、クライアント側の状態をクリア
      localStorage.removeItem('token');
      setIsLoggedIn(false);
      setUserRole(null);
      setUsername(null);
      setDepartmentName(null);
      setShowProfileSetupModal(false); // Ensure modal is hidden on logout
      // ログインページにリダイレクト
      window.location.href = '/login';
    }
  };

  const drawerWidth = 220;
  const drawerWidthClosed = 60;

  return (
    <Router>
      <SnackbarProvider>
        <Box>
          <Suspense fallback={null}>
            {isLoggedIn && (
              <Header
                displayName={username}
                departmentName={departmentName}
                handleLogout={handleLogout}
                onToggle={handleSidebarToggle}
              />
            )}
            {isLoggedIn && (
              <Sidebar
                isLoggedIn={isLoggedIn}
                userRole={userRole}
                open={sidebarOpen}
              />
            )}
          </Suspense>
          <Box
            component="main"
            sx={{
              flexGrow: 1,
              mt: isLoggedIn ? '56px' : 0,
              ml: isLoggedIn ? `${sidebarOpen ? drawerWidth : drawerWidthClosed}px` : 0,
              minHeight: '100vh',
              p: 2,
              transition: (theme) => theme.transitions.create('margin', {
                easing: theme.transitions.easing.sharp,
                duration: theme.transitions.duration.enteringScreen,
              }),
            }}
          >
            <Suspense fallback={<div>読み込み中...</div>}>
              <Routes>
              <Route
                path="/login"
                element={!isLoggedIn ? <LoginPage handleLogin={handleLogin} /> : <Navigate to="/home" />}
              />
              <Route
                path="/auth/callback"
                element={<AuthCallbackPage handleLogin={handleLogin} />}
              />
              <Route
                path="/"
                element={isLoggedIn ? <Navigate to="/home" /> : <Navigate to="/login" />}
              />
                <Route
                  path="/home"
                  element={isLoggedIn ? <HomePage /> : <Navigate to="/login" />}
                />
                <Route
                  path="/application/new"
                  element={isLoggedIn ? <ApplicationForm /> : <Navigate to="/login" />}
                />
                <Route
                  path="/application/list"
                  element={isLoggedIn ? <ApplicationList /> : <Navigate to="/login" />}
                />
                <Route
                  path="/approve"
                  element={isLoggedIn && (userRole === '承認者' || userRole === '管理者') ? <ApprovalPage /> : <Navigate to="/application/list" />}
                />
                <Route
                  path="/manage"
                  element={isLoggedIn && userRole === '管理者' ? <ManagementPage handleLogout={handleLogout} /> : <Navigate to="/application/list" />}
                />
                  <Route
                    path="/settings"
                    element={isLoggedIn ? <SettingsPage /> : <Navigate to="/login" />}
                  />
              </Routes>
            </Suspense>
          </Box>
          <Suspense fallback={null}>
            <ProfileSetupModal
              open={showProfileSetupModal}
              onClose={() => setShowProfileSetupModal(false)}
              onProfileSetupComplete={handleLogin}
            />
          </Suspense>
        </Box>
      </SnackbarProvider>
    </Router>
  );
}

export default App;
