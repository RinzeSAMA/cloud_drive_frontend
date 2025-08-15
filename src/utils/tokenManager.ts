/**
 * Token管理工具
 * 统一处理token的验证、清除和跳转逻辑
 */

/**
 * 清除token并跳转到登录页面
 */
export const clearTokenAndRedirect = () => {
  console.log('Token已过期，清除token并跳转到登录页面');
  localStorage.removeItem('token');
  window.location.href = '/login';
};

/**
 * 验证token是否有效
 * @returns Promise<boolean> token是否有效
 */
export const validateToken = async (): Promise<boolean> => {
  try {
    const token = localStorage.getItem('token');
    if (!token) {
      console.log('Token不存在');
      return false;
    }
    
    console.log('正在验证token有效性...');
    // 调用文件列表API来验证token，这个接口需要认证
    const response = await fetch('/api/files', {
      method: 'GET',
      headers: {
        'Authorization': token
      }
    });
    
    const data = await response.json();
    const isValid = data.code === 200;
    console.log('Token验证结果:', isValid, data.code, data.message);
    return isValid;
  } catch (error) {
    console.error('Token validation error:', error);
    return false;
  }
};

/**
 * 处理401错误响应
 * @param response API响应对象
 * @returns boolean 是否为401错误
 */
export const handleUnauthorized = (response: any): boolean => {
  if (response.code === 401) {
    console.log('检测到401错误，清除token并跳转登录');
    clearTokenAndRedirect();
    return true;
  }
  return false;
};

/**
 * 定期检查token有效性
 * @param interval 检查间隔（毫秒），默认5分钟
 * @returns intervalId 定时器ID，用于清理
 */
export const startTokenValidation = (interval: number = 5 * 60 * 1000): NodeJS.Timeout => {
  console.log('启动token定期验证，间隔:', interval / 1000, '秒');
  return setInterval(async () => {
    const isValid = await validateToken();
    if (!isValid) {
      clearTokenAndRedirect();
    }
  }, interval);
};
