import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import FilesPage from './pages/FilesPage';
import SharedFilesPage from './pages/SharedFilesPage';
import ShareAccessPage from './pages/ShareAccessPage';
import RecycleBinPage from './pages/RecycleBinPage';
import FileTransferPage from './pages/FileTransferPage';
import PrivateRoute from './components/PrivateRoute';
import Layout from './components/Layout';
import './App.css';
import { useEffect } from 'react';
import { ThemeProvider, CssBaseline } from '@mui/material';
import theme from './theme';
import { startTokenValidation } from './utils/tokenManager';
import { TransferProvider } from './contexts/TransferContext';

// 将路由内容移到 AppContent 组件中
const AppContent = () => {
  const navigate = useNavigate();

  // 立即设置 navigate 函数
  useEffect(() => {
    // 检查是否有 token
    const token = localStorage.getItem('token');
    if (!token && window.location.pathname !== '/login' && window.location.pathname !== '/register' && !window.location.pathname.startsWith('/share/')) {
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  // 启动全局token验证
  useEffect(() => {
    // 只有在用户已登录时才启动token验证
    const token = localStorage.getItem('token');
    if (token) {
      const intervalId = startTokenValidation();
      return () => {
        if (intervalId) {
          clearInterval(intervalId);
        }
      };
    }
  }, []);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/share/:shareCode" element={<ShareAccessPage />} />
      <Route
        path="/files"
        element={
          <PrivateRoute>
            <Layout>
              <FilesPage />
            </Layout>
          </PrivateRoute>
        }
      />
      <Route
        path="/shared"
        element={
          <PrivateRoute>
            <Layout>
              <SharedFilesPage />
            </Layout>
          </PrivateRoute>
        }
      />
      <Route
        path="/recycle-bin"
        element={
          <PrivateRoute>
            <Layout>
              <RecycleBinPage />
            </Layout>
          </PrivateRoute>
        }
      />
      <Route
        path="/transfer"
        element={
          <PrivateRoute>
            <Layout>
              <FileTransferPage />
            </Layout>
          </PrivateRoute>
        }
      />

      <Route path="/" element={<Navigate to="/files" replace />} />
    </Routes>
  );
};

// App 组件只负责提供 Router 上下文
const App = () => {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <TransferProvider>
        <BrowserRouter>
          <AppContent />
        </BrowserRouter>
      </TransferProvider>
    </ThemeProvider>
  );
};

export default App;
