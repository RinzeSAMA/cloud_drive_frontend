import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  CircularProgress,
  Box,
  Typography
} from '@mui/material';
import { FileInfo } from '../types/file';

interface FilePreviewDialogProps {
  open: boolean;
  file: FileInfo | null;
  onClose: () => void;
}

const getFileType = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (!ext) return 'unknown';
  if (["png", "jpg", "jpeg", "gif", "bmp", "webp"].includes(ext)) return 'image';
  if (["txt", "md", "log", "json", "js", "ts", "css", "html"].includes(ext)) return 'text';
  if (["pdf"].includes(ext)) return 'pdf';
  if (["mp4", "webm", "ogg"].includes(ext)) return 'video';
  return 'unknown';
};

const FilePreviewDialog: React.FC<FilePreviewDialogProps> = ({ open, file, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [content, setContent] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !file) return;
    setLoading(true);
    setContent(null);
    setUrl(null);
    setError('');
    const type = getFileType(file.filename);
    // 假设后端 /api/files/{id}/content 支持 Range 或直接预览
    const fetchUrl = `/api/files/${file.id}/content`;
    if (type === 'text') {
      fetch(fetchUrl)
        .then(res => res.ok ? res.text() : Promise.reject('无法获取文件内容'))
        .then(text => setContent(text))
        .catch(() => setError('无法加载文件内容'))
        .finally(() => setLoading(false));
    } else if (type === 'image' || type === 'pdf' || type === 'video') {
      setUrl(fetchUrl);
      setLoading(false);
    } else {
      setError('暂不支持该类型文件预览');
      setLoading(false);
    }
  }, [open, file]);

  const type = file ? getFileType(file.filename) : 'unknown';

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>文件预览：{file?.filename}</DialogTitle>
      <DialogContent dividers sx={{ minHeight: 300 }}>
        {loading && <CircularProgress />}
        {error && <Typography color="error">{error}</Typography>}
        {!loading && !error && type === 'text' && (
          <Box component="pre" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontFamily: 'monospace', fontSize: 15, p: 1, bgcolor: 'background.paper', borderRadius: 1, maxHeight: 500, overflow: 'auto' }}>
            {content}
          </Box>
        )}
        {!loading && !error && type === 'image' && url && (
          <Box sx={{ textAlign: 'center' }}>
            <img src={url} alt={file?.filename} style={{ maxWidth: '100%', maxHeight: 480, borderRadius: 8 }} />
          </Box>
        )}
        {!loading && !error && type === 'pdf' && url && (
          <Box sx={{ textAlign: 'center' }}>
            <iframe src={url} title="pdf" width="100%" height="500px" style={{ border: 0 }} />
          </Box>
        )}
        {!loading && !error && type === 'video' && url && (
          <Box sx={{ textAlign: 'center' }}>
            <video src={url} controls style={{ maxWidth: '100%', maxHeight: 480, borderRadius: 8 }} />
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="primary">关闭</Button>
      </DialogActions>
    </Dialog>
  );
};

export default FilePreviewDialog; 