/**
 * 文件网格显示组件 - 百度网盘风格
 */
import React, { useState } from 'react';
import {
  Box,

  Typography,
  Checkbox,
  CircularProgress,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  IconButton,
  Paper,
  Card,
} from '@mui/material';
import {
  Download as DownloadIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Share as ShareIcon,
  Visibility as VisibilityIcon,
  Folder as FolderIcon,
} from '@mui/icons-material';
import { FileInfo } from '../types/file';
import { formatFileSize, formatDate } from '../utils/formatters';
import { getFileIcon } from '../utils/fileIcons.tsx';

interface FileGridProps {
  files: FileInfo[];
  loading: boolean;
  onDownload: (file: FileInfo) => void;
  onDeleteClick: (file: FileInfo) => void;
  onRenameClick: (file: FileInfo) => void;
  onShareClick: (file: FileInfo) => void;
  onPreview?: (file: FileInfo) => void;
  onEnterFolder?: (file: FileInfo) => void;
  selectedFiles?: Set<number>;
  onSelectFile?: (fileId: number, checked: boolean) => void;
}

const FileGrid: React.FC<FileGridProps> = ({
  files,
  loading,
  onDownload,
  onDeleteClick,
  onRenameClick,
  onShareClick,
  onPreview,
  onEnterFolder,
  selectedFiles,
  onSelectFile,
}) => {
  const [contextMenu, setContextMenu] = useState<{
    mouseX: number;
    mouseY: number;
    file: FileInfo | null;
  } | null>(null);

  const [hoveredFile, setHoveredFile] = useState<FileInfo | null>(null);
  const [hoverPosition, setHoverPosition] = useState<{ x: number; y: number } | null>(null);

  const handleContextMenu = (event: React.MouseEvent, file: FileInfo) => {
    event.preventDefault();
    setContextMenu({
      mouseX: event.clientX + 2,
      mouseY: event.clientY - 6,
      file,
    });
  };

  const handleCloseContextMenu = () => {
    setContextMenu(null);
  };

  const handleContextMenuAction = (action: string, file: FileInfo) => {
    handleCloseContextMenu();
    switch (action) {
      case 'download':
        onDownload(file);
        break;
      case 'delete':
        onDeleteClick(file);
        break;
      case 'rename':
        onRenameClick(file);
        break;
      case 'share':
        onShareClick(file);
        break;
      case 'preview':
        onPreview && onPreview(file);
        break;
    }
  };

  const handleMouseEnter = (event: React.MouseEvent, file: FileInfo) => {
    setHoveredFile(file);
    setHoverPosition({ x: event.clientX, y: event.clientY });
  };

  const handleMouseLeave = () => {
    setHoveredFile(null);
    setHoverPosition(null);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <CircularProgress size={32} />
          <Typography variant="body2" color="text.secondary">
            加载中...
          </Typography>
        </Box>
      </Box>
    );
  }

  if (!Array.isArray(files) || files.length === 0) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <FolderIcon sx={{ fontSize: 48, color: 'grey.400' }} />
          <Typography variant="body1" color="text.secondary" sx={{ fontWeight: 500 }}>
            暂无文件
          </Typography>
          <Typography variant="body2" color="text.secondary">
            点击上方按钮上传文件或创建文件夹
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)', lg: 'repeat(6, 1fr)' }, gap: 1, p: 0.5 }}>
         {files.map((file) => (
           <Box key={file.id} sx={{ minWidth: 0, width: '200px', flex: '0 0 200px' }}>
                             <Card
                 sx={{
                   width: '100%',
                   height: 160, // 增加高度
                   display: 'flex',
                   flexDirection: 'column',
                   alignItems: 'center',
                   cursor: 'pointer',
                   position: 'relative',
                   bgcolor: selectedFiles?.has(file.id) ? 'primary.light' : 'transparent',
                   borderRadius: 0,
                   p: 2,
                   minWidth: 0,
                   flexShrink: 0,
                   '&:hover': {
                     bgcolor: 'grey.50',
                     '& .file-actions': {
                       opacity: 1,
                       visibility: 'visible',
                     },
                   },
                   transition: 'background-color 0.2s ease',
                 }}
              onClick={() => {
                if (file.isFolder && onEnterFolder) {
                  onEnterFolder(file);
                } else if (!!onPreview && !file.isFolder) {
                  onPreview(file);
                }
              }}
              onMouseEnter={(e) => handleMouseEnter(e, file)}
              onMouseLeave={handleMouseLeave}
              onContextMenu={(e) => handleContextMenu(e, file)}
            >
                             {/* 选择框 */}
               {onSelectFile && (
                 <Box sx={{ position: 'absolute', top: 4, left: 4, zIndex: 1 }}>
                   <Checkbox
                     checked={selectedFiles?.has(file.id) || false}
                     onChange={(e) => {
                       e.stopPropagation();
                       onSelectFile(file.id, e.target.checked);
                     }}
                     sx={{
                       color: 'grey.600',
                       '&.Mui-checked': {
                         color: 'primary.main',
                       },
                     }}
                   />
                 </Box>
               )}

              {/* 文件图标 */}
              <Box sx={{ mb: 1, mt: 2, flexShrink: 0 }}>
                {getFileIcon(file.originalFilename, file.isFolder, { 
                  fontSize: 'large',
                  sx: { color: file.isFolder ? '#FFB74D' : 'grey.600' },
                })}
              </Box>

                             {/* 文件名 - 强制省略号显示 */}
               <Box
                 sx={{
                   width: '100%',
                   textAlign: 'center',
                   mb: 0.5,
                   flexShrink: 0,
                   px: 1,
                   maxWidth: '140px', // 增加最大宽度
                   overflow: 'hidden',
                 }}
               >
                 <Typography
                   variant="body2"
                   sx={{
                     overflow: 'hidden',
                     textOverflow: 'ellipsis',
                     whiteSpace: 'nowrap',
                     fontSize: '12px',
                     color: file.isFolder ? 'primary.main' : 'text.primary',
                     fontWeight: 400,
                     lineHeight: 1.2,
                     width: '100%',
                     display: 'block',
                   }}
                 >
                   {file.filename}
                 </Typography>
               </Box>

              {/* 文件信息 */}
              <Typography
                variant="caption"
                sx={{
                  textAlign: 'center',
                  fontSize: '10px',
                  color: 'text.secondary',
                  flexShrink: 0,
                }}
              >
                {file.isFolder ? formatDate(file.createdAt) : formatFileSize(file.fileSize)}
              </Typography>

                             {/* 操作栏 - 悬停时显示在右上角 */}
               <Box
                 className="file-actions"
                 sx={{
                   position: 'absolute',
                   top: 4,
                   right: 4,
                   display: 'flex',
                   gap: 0.5,
                   opacity: 0,
                   visibility: 'hidden',
                   transition: 'opacity 0.2s ease, visibility 0.2s ease',
                   bgcolor: 'rgba(255, 255, 255, 0.95)',
                   borderRadius: 1,
                   p: 0.5,
                   border: '1px solid',
                   borderColor: 'grey.200',
                 }}
               >
                {!file.isFolder && (
                  <IconButton
                    size="small"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreview && onPreview(file);
                    }}
                    sx={{
                      width: 24,
                      height: 24,
                      p: 0,
                      '&:hover': {
                        bgcolor: 'grey.200',
                      },
                    }}
                  >
                    <VisibilityIcon sx={{ fontSize: 14, color: 'grey.600' }} />
                  </IconButton>
                )}
                
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDownload(file);
                  }}
                  sx={{
                    width: 24,
                    height: 24,
                    p: 0,
                    '&:hover': {
                      bgcolor: 'grey.200',
                    },
                  }}
                >
                  <DownloadIcon sx={{ fontSize: 14, color: 'grey.600' }} />
                </IconButton>
                
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onShareClick(file);
                  }}
                  sx={{
                    width: 24,
                    height: 24,
                    p: 0,
                    '&:hover': {
                      bgcolor: 'grey.200',
                    },
                  }}
                >
                  <ShareIcon sx={{ fontSize: 14, color: 'grey.600' }} />
                </IconButton>
                
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteClick(file);
                  }}
                  sx={{
                    width: 24,
                    height: 24,
                    p: 0,
                    '&:hover': {
                      bgcolor: 'grey.200',
                    },
                  }}
                >
                  <DeleteIcon sx={{ fontSize: 14, color: 'grey.600' }} />
                </IconButton>
              </Box>
            </Card>
          </Box>
        ))}
      </Box>

      {/* 详细信息面板 - 悬停时显示 */}
      {hoveredFile && hoverPosition && (
        <Paper
          sx={{
            position: 'fixed',
            top: hoverPosition.y + 10,
            left: hoverPosition.x + 10,
            zIndex: 1000,
            p: 2,
            minWidth: 200,
            bgcolor: 'grey.100',
            borderRadius: 1,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            border: '1px solid',
            borderColor: 'grey.300',
          }}
        >
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                名称:
              </Typography>
                             <Typography variant="caption" sx={{ color: 'text.primary', maxWidth: 200, wordBreak: 'break-all' }}>
                 {hoveredFile.filename}
               </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                大小:
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.primary' }}>
                {hoveredFile.isFolder ? '-' : formatFileSize(hoveredFile.fileSize)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                修改日期:
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.primary' }}>
                {formatDate(hoveredFile.createdAt)}
              </Typography>
            </Box>
          </Box>
        </Paper>
      )}

      {/* 右键菜单 */}
      <Menu
        open={contextMenu !== null}
        onClose={handleCloseContextMenu}
        anchorReference="anchorPosition"
        anchorPosition={
          contextMenu !== null
            ? { top: contextMenu.mouseY, left: contextMenu.mouseX }
            : undefined
        }
        PaperProps={{
          sx: {
            borderRadius: 1,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            minWidth: 120,
            bgcolor: 'white',
          }
        }}
      >
        {contextMenu?.file && !contextMenu.file.isFolder && (
          <MenuItem onClick={() => handleContextMenuAction('preview', contextMenu.file!)}>
            <ListItemIcon>
              <VisibilityIcon fontSize="small" sx={{ color: 'grey.600' }} />
            </ListItemIcon>
            <ListItemText sx={{ '& .MuiTypography-root': { fontSize: '13px' } }}>预览</ListItemText>
          </MenuItem>
        )}
        
        <MenuItem onClick={() => handleContextMenuAction('download', contextMenu?.file!)}>
          <ListItemIcon>
            <DownloadIcon fontSize="small" sx={{ color: 'grey.600' }} />
          </ListItemIcon>
          <ListItemText sx={{ '& .MuiTypography-root': { fontSize: '13px' } }}>下载</ListItemText>
        </MenuItem>
        
        <MenuItem onClick={() => handleContextMenuAction('delete', contextMenu?.file!)}>
          <ListItemIcon>
            <DeleteIcon fontSize="small" sx={{ color: 'grey.600' }} />
          </ListItemIcon>
          <ListItemText sx={{ '& .MuiTypography-root': { fontSize: '13px' } }}>删除</ListItemText>
        </MenuItem>
        
        <MenuItem onClick={() => handleContextMenuAction('rename', contextMenu?.file!)}>
          <ListItemIcon>
            <EditIcon fontSize="small" sx={{ color: 'grey.600' }} />
          </ListItemIcon>
          <ListItemText sx={{ '& .MuiTypography-root': { fontSize: '13px' } }}>重命名</ListItemText>
        </MenuItem>
        
        <MenuItem onClick={() => handleContextMenuAction('share', contextMenu?.file!)}>
          <ListItemIcon>
            <ShareIcon fontSize="small" sx={{ color: 'grey.600' }} />
          </ListItemIcon>
          <ListItemText sx={{ '& .MuiTypography-root': { fontSize: '13px' } }}>分享</ListItemText>
        </MenuItem>
      </Menu>
    </>
  );
};

export default FileGrid;
