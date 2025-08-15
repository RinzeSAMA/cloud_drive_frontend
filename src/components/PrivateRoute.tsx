/* 
 * 用于保护路由，只有已认证的用户才能访问。
 * 若未认证，则重定向到登录页面。
 */

import { Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { validateToken } from '../utils/tokenManager';

interface PrivateRouteProps {
  children: React.ReactNode;
}

// 全局token验证状态
let tokenValidationPromise: Promise<boolean> | null = null;

// 获取token验证结果，使用缓存避免重复请求
const getTokenValidation = (): Promise<boolean> => {
  if (!tokenValidationPromise) {
    tokenValidationPromise = validateToken();
    // 清除缓存，下次重新验证
    tokenValidationPromise.finally(() => {
      tokenValidationPromise = null;
    });
  }
  return tokenValidationPromise;
};

const PrivateRoute: React.FC<PrivateRouteProps> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    const checkAuthentication = async () => {
      const isValid = await getTokenValidation();
      setIsAuthenticated(isValid);
      
      // 如果token无效，清除本地存储
      if (!isValid) {
        localStorage.removeItem('token');
      }
    };

    checkAuthentication();
  }, []);

  // 如果还在检查认证状态，显示加载状态
  if (isAuthenticated === null) {
    return (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="100vh"
      >
        <CircularProgress />
      </Box>
    );
  }

  // 如果未认证，重定向到登录页面
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // 如果已认证，渲染子组件
  return <>{children}</>;
};

export default PrivateRoute; 