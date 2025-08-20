import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  IconButton,
  Tooltip,
  CircularProgress,
  Alert
} from '@mui/material';
import {
  Close as CloseIcon,
  Download as DownloadIcon,
  OpenInNew as OpenInNewIcon
} from '@mui/icons-material';
import { FileInfo } from '../types/file';

interface FilePreviewDialogProps {
  open: boolean;
  file: FileInfo | null;
  onClose: () => void;
  onDownload?: (file: FileInfo) => void;
}

// 缓存已预览的文件内容
const previewCache = new Map<string, string>();

const getFileType = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (!ext) return 'unknown';
  
  // 图片文件
  if (["png", "jpg", "jpeg", "gif", "bmp", "webp", "svg", "ico"].includes(ext)) return 'image';
  
  // 文本文件
  if (["txt", "md", "log", "json", "js", "ts", "jsx", "tsx", "css", "scss", "html", "htm", "xml", "yaml", "yml", "ini", "conf", "config", "sh", "bat", "cmd", "ps1"].includes(ext)) return 'text';
  
  // PDF文件
  if (["pdf"].includes(ext)) return 'pdf';
  
  // 视频文件
  if (["mp4", "webm", "ogg", "avi", "mov", "wmv", "flv", "mkv", "m4v", "3gp"].includes(ext)) return 'video';
  
  // 音频文件
  if (["mp3", "wav", "ogg", "flac", "aac", "wma", "m4a"].includes(ext)) return 'audio';
  
  // 代码文件
  if (["py", "java", "cpp", "c", "h", "hpp", "cs", "php", "rb", "go", "rs", "swift", "kt", "scala", "r", "m", "pl", "lua", "sql", "asm"].includes(ext)) return 'code';
  
  return 'unknown';
};

const getFileTypeName = (type: string): string => {
  const typeNames: Record<string, string> = {
    'image': '图片',
    'text': '文本',
    'pdf': 'PDF文档',
    'video': '视频',
    'audio': '音频',
    'code': '代码',
    'unknown': '未知类型'
  };
  return typeNames[type] || '未知类型';
};

const resolvePreviewUrl = (file: FileInfo): string => {
  const candidate = (file as any)?.path as string | undefined;
  if (candidate && /^https?:\/\//i.test(candidate)) return candidate;
  return `/api/files/download/${file.id}`;
};

const FilePreviewDialog: React.FC<FilePreviewDialogProps> = ({ 
  open, 
  file, 
  onClose, 
  onDownload 
}) => {
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');

  const type = file ? getFileType(file.filename) : 'unknown';

  useEffect(() => {
    if (open && file) {
      setLoading(true);
      setError('');

      // 检查缓存
      const cacheKey = `${(file as any)?.path || file.id}_${file.filename}`;
      if (previewCache.has(cacheKey)) {
        setContent(previewCache.get(cacheKey)!);
        setLoading(false);
        return;
      }

      // 根据文件类型处理预览
      if (type === 'image' || type === 'video' || type === 'audio') {
        // 媒体文件直接显示，不需要获取内容
        setLoading(false);
      } else if (type === 'text' || type === 'code') {
        // 文本和代码文件获取内容并缓存
        const url = resolvePreviewUrl(file);
        fetch(url)
        .then(response => {
          if (!response.ok) {
            throw new Error('获取文件内容失败');
          }
          return response.text();
        })
        .then(text => {
          setContent(text);
          // 缓存内容
          previewCache.set(cacheKey, text);
          setLoading(false);
        })
        .catch(err => {
          setError(err.message);
          setLoading(false);
        });
      } else {
        // 其他类型文件
        setLoading(false);
      }
    }
  }, [open, file, type]);

  const handleDownload = () => {
    if (onDownload && file) {
      onDownload(file);
    }
  };

  const handleOpenInNewTab = () => {
    if (file) {
      const url = resolvePreviewUrl(file);
      window.open(url, '_blank');
    }
  };

  const renderPreview = () => {
    if (loading) {
      return (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}>
          <CircularProgress />
        </Box>
      );
    }

    if (error) {
      return (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      );
    }

    switch (type) {
      case 'image':
        return (
          <Box sx={{ textAlign: 'center' }}>
            <img 
              src={file ? resolvePreviewUrl(file) : ''}
              alt={file?.filename}
              style={{ 
                maxWidth: '100%', 
                maxHeight: '400px', 
                objectFit: 'contain' 
              }}
            />
          </Box>
        );
      
      case 'text':
      case 'code':
        return (
          <Box sx={{ 
            maxHeight: '400px', 
            overflow: 'auto',
            backgroundColor: '#f5f5f5',
            p: 2,
            borderRadius: 1,
            fontFamily: 'monospace',
            fontSize: '14px',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all'
          }}>
            {content}
          </Box>
        );
      
      case 'video':
        return (
          <Box sx={{ textAlign: 'center' }}>
            <video 
              controls 
              style={{ maxWidth: '100%', maxHeight: '400px' }}
              src={file ? resolvePreviewUrl(file) : ''}
            >
              您的浏览器不支持视频播放
            </video>
          </Box>
        );
      
      case 'audio':
        return (
          <Box sx={{ textAlign: 'center' }}>
            <audio controls style={{ width: '100%' }} src={file ? resolvePreviewUrl(file) : ''}>
              您的浏览器不支持音频播放
            </audio>
          </Box>
        );
      
      case 'pdf':
        return (
          <Box sx={{ textAlign: 'center' }}>
            <iframe
              src={file ? resolvePreviewUrl(file) : ''}
              style={{ 
                width: '100%', 
                height: '400px', 
                border: 'none',
                borderRadius: '4px'
              }}
              title={file?.filename}
            />
          </Box>
        );
      
      default:
        return (
          <Box sx={{ textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              此文件类型不支持预览
            </Typography>
            <Button 
              variant="contained" 
              onClick={handleOpenInNewTab}
              startIcon={<OpenInNewIcon />}
            >
              在新标签页打开
            </Button>
          </Box>
        );
    }
  };

  return (
    <Dialog 
      open={open} 
      onClose={onClose} 
      maxWidth="md" 
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2,
          maxHeight: '80vh'
        }
      }}
    >
      <DialogTitle sx={{ 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'space-between',
        pb: 1
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            文件预览
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {file?.filename}
          </Typography>
        </Box>
        <Tooltip title="关闭">
          <IconButton onClick={onClose} size="small">
            <CloseIcon />
          </IconButton>
        </Tooltip>
      </DialogTitle>
      
      <DialogContent sx={{ p: 3 }}>
        <Box sx={{ mb: 2 }}>
          <Typography variant="body1" sx={{ mb: 1 }}>
            文件类型: {getFileTypeName(type)}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            文件大小: {file ? (file.fileSize / 1024 / 1024).toFixed(2) + ' MB' : ''}
          </Typography>
        </Box>
        
        {renderPreview()}
      </DialogContent>
      
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose} variant="outlined">
          关闭
        </Button>
        {onDownload && (
          <Button onClick={handleDownload} variant="contained" startIcon={<DownloadIcon />}>
            下载
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default FilePreviewDialog;
