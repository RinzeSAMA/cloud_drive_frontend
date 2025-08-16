import React, { useRef, useState } from 'react';
import { 
  SpeedDial, 
  SpeedDialAction, 
  SpeedDialIcon, 
  Dialog, 
  DialogTitle, 
  DialogContent, 
  DialogActions, 
  Button, 
  Typography, 
  Box, 
  LinearProgress, 
  Chip,
  Paper,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  CloudUpload as CloudUploadIcon,
  Add as AddIcon,
  InsertDriveFile as InsertDriveFileIcon,
  FolderOpen as FolderOpenIcon,
  Close as CloseIcon,
  Upload as UploadIcon,
} from '@mui/icons-material';
import { useChunkUpload } from '../hooks/useChunkUpload';

interface UploadSpeedDialProps {
  onFilesUpload: (files: FileList) => void;
  onFoldersUpload: (files: FileList) => void;
  parentId?: number;
}

const UploadSpeedDial: React.FC<UploadSpeedDialProps> = ({ onFilesUpload, onFoldersUpload, parentId }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [showChunkUploadDialog, setShowChunkUploadDialog] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  // 分片上传相关
  const { tasks, startUpload, pauseUpload, resumeUpload, cancelUpload } = useChunkUpload({
    onComplete: (taskId, result) => {
      console.log('分片上传完成:', taskId, result);
      // 可以在这里添加成功提示
    },
    onError: (taskId, error) => {
      console.error('分片上传失败:', taskId, error);
      // 可以在这里添加错误提示
    }
  });

  const handleFileClick = () => fileInputRef.current?.click();
  const handleFolderClick = () => folderInputRef.current?.click();

  // 处理文件选择，判断是否需要分片上传
  const handleFileSelect = (files: FileList) => {
    const fileArray = Array.from(files);
    const largeFiles: File[] = [];
    const normalFiles: File[] = [];

    // 判断文件大小，超过50MB使用分片上传
    const CHUNK_THRESHOLD = 50 * 1024 * 1024; // 50MB

    fileArray.forEach(file => {
      if (file.size > CHUNK_THRESHOLD) {
        largeFiles.push(file);
      } else {
        normalFiles.push(file);
      }
    });

    if (largeFiles.length > 0) {
      // 有大文件，显示分片上传对话框
      setSelectedFiles(largeFiles);
      setShowChunkUploadDialog(true);
    }

    if (normalFiles.length > 0) {
      // 普通文件使用原有上传方式
      const normalFileList = new DataTransfer();
      normalFiles.forEach(file => normalFileList.items.add(file));
      onFilesUpload(normalFileList.files);
    }
  };

  // 开始分片上传
  const handleStartChunkUpload = async () => {
    for (const file of selectedFiles) {
      await startUpload(file, parentId);
    }
    setShowChunkUploadDialog(false);
    setSelectedFiles([]);
  };

  // 取消分片上传对话框
  const handleCancelChunkUpload = () => {
    setShowChunkUploadDialog(false);
    setSelectedFiles([]);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={e => {
          if (e.target.files) {
            handleFileSelect(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        // @ts-ignore
        webkitdirectory=""
        style={{ display: 'none' }}
        onChange={e => {
          if (e.target.files) {
            onFoldersUpload(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* 主上传按钮 */}
      <SpeedDial
        ariaLabel="上传文件"
        sx={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          '& .MuiFab-primary': {
            width: 52,
            height: 52,
            bgcolor: 'primary.main',
            '&:hover': {
              bgcolor: 'primary.dark',
              transform: 'scale(1.05)',
            },
            transition: 'all 0.2s ease',
            boxShadow: '0 4px 16px rgba(45, 127, 249, 0.3)',
          },
          '& .MuiSpeedDialAction-fab': {
            width: 44,
            height: 44,
            bgcolor: 'background.paper',
            color: 'text.primary',
            border: '1px solid',
            borderColor: 'grey.200',
            '&:hover': {
              bgcolor: 'primary.light',
              color: 'primary.main',
              transform: 'scale(1.02)',
            },
            transition: 'all 0.2s ease',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
          },
        }}
        icon={<SpeedDialIcon openIcon={<AddIcon />} />}
      >
        <SpeedDialAction
          icon={<InsertDriveFileIcon />}
          tooltipTitle="上传文件"
          onClick={handleFileClick}
          sx={{
            '& .MuiSpeedDialAction-staticTooltip': {
              bgcolor: 'background.paper',
              color: 'text.primary',
              border: '1px solid',
              borderColor: 'grey.200',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
              '& .MuiTooltip-tooltip': {
                bgcolor: 'background.paper',
                color: 'text.primary',
                fontSize: '12px',
                fontWeight: 500,
              },
            },
          }}
        />
        <SpeedDialAction
          icon={<FolderOpenIcon />}
          tooltipTitle="上传文件夹"
          onClick={handleFolderClick}
          sx={{
            '& .MuiSpeedDialAction-staticTooltip': {
              bgcolor: 'background.paper',
              color: 'text.primary',
              border: '1px solid',
              borderColor: 'grey.200',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
              '& .MuiTooltip-tooltip': {
                bgcolor: 'background.paper',
                color: 'text.primary',
                fontSize: '12px',
                fontWeight: 500,
              },
            },
          }}
        />
      </SpeedDial>

      {/* 分片上传对话框 */}
      <Dialog
        open={showChunkUploadDialog}
        onClose={handleCancelChunkUpload}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
          },
        }}
      >
        <DialogTitle sx={{ 
          pb: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <UploadIcon sx={{ color: 'primary.main' }} />
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              大文件分片上传
            </Typography>
          </Box>
          <IconButton
            onClick={handleCancelChunkUpload}
            sx={{ color: 'text.secondary' }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        
        <DialogContent sx={{ pt: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            检测到以下文件超过50MB，建议使用分片上传以获得更好的上传体验：
          </Typography>
          
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {selectedFiles.map((file, index) => (
              <Paper
                key={index}
                sx={{
                  p: 2,
                  border: '1px solid',
                  borderColor: 'grey.200',
                  borderRadius: 1,
                  bgcolor: 'grey.50',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary' }}>
                    {file.name}
                  </Typography>
                  <Chip
                    label={formatFileSize(file.size)}
                    size="small"
                    variant="outlined"
                    sx={{
                      fontSize: '11px',
                      height: 18,
                      bgcolor: 'background.paper',
                    }}
                  />
                </Box>
                <Typography variant="caption" color="text.secondary">
                  文件类型: {file.type || '未知'}
                </Typography>
              </Paper>
            ))}
          </Box>
        </DialogContent>
        
        <DialogActions sx={{ px: 3, pb: 3, gap: 2 }}>
          <Button
            onClick={handleCancelChunkUpload}
            variant="outlined"
            sx={{
              borderRadius: 1,
              px: 2,
              fontWeight: 500,
            }}
          >
            取消
          </Button>
          <Button
            onClick={handleStartChunkUpload}
            variant="contained"
            startIcon={<UploadIcon />}
            sx={{
              borderRadius: 1,
              px: 2,
              fontWeight: 500,
            }}
          >
            开始上传
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default UploadSpeedDial; 