import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField
} from '@mui/material';

interface CreateFolderDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (folderName: string) => void;
}

const CreateFolderDialog: React.FC<CreateFolderDialogProps> = ({ open, onClose, onConfirm }) => {
  const [folderName, setFolderName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setFolderName('');
      setError('');
    }
  }, [open]);

  const handleConfirm = () => {
    if (!folderName.trim()) {
      setError('文件夹名称不能为空');
      return;
    }
    onConfirm(folderName.trim());
  };

  return (
    <Dialog open={open} onClose={onClose} aria-labelledby="create-folder-dialog-title">
      <DialogTitle id="create-folder-dialog-title">新建文件夹</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          margin="dense"
          label="文件夹名称"
          type="text"
          fullWidth
          value={folderName}
          onChange={e => setFolderName(e.target.value)}
          error={!!error}
          helperText={error}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="primary">
          取消
        </Button>
        <Button onClick={handleConfirm} color="primary" variant="contained">
          创建
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CreateFolderDialog; 