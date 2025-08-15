import React from 'react';
import { Fab, Tooltip } from '@mui/material';
import { CloudUpload as UploadIcon } from '@mui/icons-material';

interface FileUploadButtonProps {
  onUpload: (files: FileList, parentId?: number) => void;
  uploading?: boolean;
  parentId?: number;
}
/* 文件上传按钮组件（仅支持多文件，不支持文件夹） */
const FileUploadButton: React.FC<FileUploadButtonProps> = ({ onUpload, parentId }) => {
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      onUpload(files, parentId);
      event.target.value = '';
    }
  };

  return (
    <>
      <input
        accept="*/*"
        style={{ display: "none" }}
        id="upload-file-button"
        type="file"
        multiple
        onChange={handleFileChange}
      />
      <label htmlFor="upload-file-button">
        <Tooltip title="上传文件" arrow>
          <Fab
            color="primary"
            component="span"
            aria-label="upload-files"
            sx={{
              position: "fixed",
              bottom: 24,
              right: 90,
            }}
          >
            <UploadIcon />
          </Fab>
        </Tooltip>
      </label>
    </>
  );
};

export default FileUploadButton; 