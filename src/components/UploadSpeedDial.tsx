import React, { useRef, useState } from 'react';
import { SpeedDial, SpeedDialAction, SpeedDialIcon, Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, Box, LinearProgress, Chip } from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import AddIcon from '@mui/icons-material/Add';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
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
        webkitdirectory="true"
        directory="true"
        style={{ display: 'none' }}
        onChange={e => {
          if (e.target.files) onFoldersUpload(e.target.files);
          e.target.value = '';
        }}
      />
      
      {/* 分片上传对话框 */}
      <Dialog 
        open={showChunkUploadDialog} 
        onClose={handleCancelChunkUpload}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          大文件分片上传
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            检测到以下大文件，将使用分片上传以提高稳定性：
          </Typography>
          <Box sx={{ mb: 2 }}>
            {selectedFiles.map((file, index) => (
              <Box key={index} sx={{ mb: 1, p: 1, border: '1px solid #e0e0e0', borderRadius: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                  {file.name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {(file.size / (1024 * 1024)).toFixed(2)} MB
                </Typography>
              </Box>
            ))}
          </Box>
          
          {/* 显示正在进行的上传任务 */}
          {tasks.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                上传进度：
              </Typography>
              {tasks.map(task => (
                <Box key={task.taskId} sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                    <Typography variant="body2" noWrap sx={{ flex: 1, mr: 1 }}>
                      {task.filename}
                    </Typography>
                    <Chip 
                      label={task.status} 
                      size="small"
                      color={
                        task.status === 'completed' ? 'success' :
                        task.status === 'error' ? 'error' :
                        task.status === 'paused' ? 'warning' : 'primary'
                      }
                    />
                  </Box>
                  <LinearProgress 
                    variant="determinate" 
                    value={task.totalProgress} 
                    sx={{ height: 6, borderRadius: 3 }}
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5 }}>
                    <Typography variant="caption" color="text.secondary">
                      {task.totalProgress}%
                    </Typography>
                    <Box>
                      {task.status === 'uploading' && (
                        <Button size="small" onClick={() => pauseUpload(task.taskId)}>
                          暂停
                        </Button>
                      )}
                      {task.status === 'paused' && (
                        <Button size="small" onClick={() => resumeUpload(task.taskId)}>
                          继续
                        </Button>
                      )}
                      <Button size="small" color="error" onClick={() => cancelUpload(task.taskId)}>
                        取消
                      </Button>
                    </Box>
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelChunkUpload}>
            取消
          </Button>
          <Button 
            onClick={handleStartChunkUpload} 
            variant="contained"
            disabled={selectedFiles.length === 0}
          >
            开始上传
          </Button>
        </DialogActions>
      </Dialog>

      <SpeedDial
        ariaLabel="上传"
        sx={{ position: 'fixed', bottom: 24, right: 24 }}
        icon={<SpeedDialIcon icon={<CloudUploadIcon />} openIcon={<AddIcon />} />}
      >
        <SpeedDialAction
          icon={<InsertDriveFileIcon />}
          tooltipTitle="上传文件"
          onClick={handleFileClick}
        />
        <SpeedDialAction
          icon={<FolderOpenIcon />}
          tooltipTitle="上传文件夹"
          onClick={handleFolderClick}
        />
      </SpeedDial>
    </>
  );
};

export default UploadSpeedDial; 