/**
 * 页面布局组件 - 仿照百度网盘设计
 */
import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Drawer,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  ListItemButton,
  Toolbar,
  Typography,


  Avatar,
  Chip,
} from '@mui/material';
import {
  
  Share as ShareIcon,
  Logout as LogoutIcon,
  CloudCircle as CloudIcon,
  Delete as DeleteIcon,
  Home as HomeIcon,
  Storage as StorageIcon,
  Person as PersonIcon,
  CloudUpload as CloudUploadIcon,
} from '@mui/icons-material';
import { Badge } from '@mui/material';
import { subscribe } from '../utils/transferBus';

const drawerWidth = 220;

interface LayoutProps {
  children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();


  const menuItems = [
    { text: '全部文件', icon: <HomeIcon />, path: '/files', color: '#2D7FF9' },
    { text: '文件传输', icon: <CloudUploadIcon />, path: '/transfer', color: '#52C41A' },
    { text: '我的分享', icon: <ShareIcon />, path: '/shared', color: '#FF6B35' },
    { text: '回收站', icon: <DeleteIcon />, path: '/recycle-bin', color: '#FF4757' },
  ];

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const [transferCount, setTransferCount] = React.useState(0);
  React.useEffect(() => {
    const unsub = subscribe((count) => setTransferCount(count));
    return unsub;
  }, []);

  return (
    <Box sx={{ display: 'flex', bgcolor: 'background.default' }}>
      <Drawer
        variant="permanent"
        sx={{
          width: drawerWidth,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: drawerWidth,
            boxSizing: 'border-box',
            borderRight: 'none',
            bgcolor: 'background.paper',
            boxShadow: '2px 0 8px rgba(0, 0, 0, 0.06)',
          },
        }}
      >
        {/* Logo区域 */}
        <Toolbar 
          sx={{ 
            px: 3, 
            py: 3, 
            display: 'flex', 
            alignItems: 'center',
            justifyContent: 'flex-start',
            borderBottom: '1px solid',
            borderColor: 'grey.200',
          }}
        >
          <Avatar 
            sx={{ 
              bgcolor: 'primary.main', 
              mr: 2, 
              width: 40, 
              height: 40,
              boxShadow: '0 4px 12px rgba(45, 127, 249, 0.3)',
            }}
          >
            <CloudIcon sx={{ fontSize: 24 }} />
          </Avatar>
          <Box>
            <Typography 
              variant="h6" 
              noWrap 
              component="div" 
              sx={{ 
                fontWeight: 700,
                color: 'primary.main',
                fontSize: '18px',
                lineHeight: 1.2,
              }}
            >
              云盘系统
            </Typography>
            <Typography 
              variant="caption" 
              sx={{ 
                color: 'text.secondary',
                fontSize: '12px',
              }}
            >
              安全可靠的云端存储
            </Typography>
          </Box>
        </Toolbar>

        {/* 存储信息 */}
        <Box sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'grey.200' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            <StorageIcon sx={{ color: 'text.secondary', mr: 1, fontSize: 16 }} />
            <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '12px' }}>
              存储空间
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>
              已使用 2.5GB
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              共 100GB
            </Typography>
          </Box>
          <Box sx={{ mt: 1, width: '100%', bgcolor: 'grey.200', borderRadius: 1, height: 4 }}>
            <Box 
              sx={{ 
                width: '25%', 
                height: '100%', 
                bgcolor: 'primary.main', 
                borderRadius: 1,
                transition: 'width 0.3s ease',
              }} 
            />
          </Box>
        </Box>

        {/* 导航菜单 */}
        <Box sx={{ flexGrow: 1, py: 2 }}>
          <List sx={{ px: 2 }}>
            {menuItems.map((item) => (
              <ListItem key={item.text} disablePadding sx={{ mb: 1 }}>
                <ListItemButton
                  selected={location.pathname === item.path}
                  onClick={() => navigate(item.path)}
                  sx={{
                    borderRadius: 2,
                    px: 2,
                    py: 1.5,
                    '&.Mui-selected': {
                      backgroundColor: `${item.color}15`,
                      '&:hover': {
                        backgroundColor: `${item.color}20`,
                      },
                      '& .MuiListItemIcon-root': {
                        color: item.color,
                      },
                      '& .MuiListItemText-primary': {
                        color: item.color,
                        fontWeight: 600,
                      },
                    },
                    '&:hover': {
                      backgroundColor: 'grey.50',
                    },
                    transition: 'all 0.2s ease-in-out',
                  }}
                >
                  <ListItemIcon 
                    sx={{ 
                      color: location.pathname === item.path ? item.color : 'text.secondary',
                      minWidth: 36,
                      mr: 1,
                    }}
                  >
                    {item.text === '文件传输' ? (
                      <Badge data-transfer-badge-target color="error" max={99} badgeContent={transferCount} sx={{ '& .MuiBadge-badge': { right: -2, top: 2 } }}>
                        {item.icon}
                      </Badge>
                    ) : (
                      item.icon
                    )}
                  </ListItemIcon>
                  <ListItemText 
                    primary={item.text} 
                    primaryTypographyProps={{ 
                      fontSize: '14px',
                      fontWeight: location.pathname === item.path ? 600 : 500,
                      color: location.pathname === item.path ? item.color : 'text.primary',
                    }}
                  />
                  {location.pathname === item.path && (
                    <Chip 
                      label="当前" 
                      size="small" 
                      sx={{ 
                        height: 20, 
                        fontSize: '10px',
                        bgcolor: `${item.color}20`,
                        color: item.color,
                        fontWeight: 500,
                      }} 
                    />
                  )}
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </Box>

        {/* 用户信息和退出 */}
        <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'grey.200' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
            <Avatar 
              sx={{ 
                bgcolor: 'secondary.main', 
                mr: 2, 
                width: 32, 
                height: 32,
                fontSize: '14px',
              }}
            >
              <PersonIcon sx={{ fontSize: 18 }} />
            </Avatar>
            <Box sx={{ flex: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary' }}>
                用户
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '11px' }}>
                user@example.com
              </Typography>
            </Box>
          </Box>
          
          <ListItemButton 
            onClick={handleLogout}
            sx={{
              borderRadius: 2,
              px: 2,
              py: 1,
              '&:hover': {
                backgroundColor: 'error.light',
                color: 'error.main',
              },
              transition: 'all 0.2s ease-in-out',
            }}
          >
            <ListItemIcon sx={{ color: 'error.main', minWidth: 36, mr: 1 }}>
              <LogoutIcon sx={{ fontSize: 18 }} />
            </ListItemIcon>
            <ListItemText 
              primary="退出登录" 
              primaryTypographyProps={{ 
                fontSize: '13px',
                fontWeight: 500,
                color: 'error.main'
              }}
            />
          </ListItemButton>
        </Box>
      </Drawer>

      {/* 主内容区域 */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          bgcolor: 'background.default',
          minHeight: '100vh',
          overflow: 'auto',
          width: '100%',
          p: 0,
        }}
      >
        {children}
      </Box>
    </Box>
  );
};

export default Layout; 