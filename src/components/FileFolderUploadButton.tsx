import React from 'react';
import { Fab, Tooltip } from '@mui/material';
import { FolderOpen as FolderOpenIcon } from '@mui/icons-material';

interface FileFolderUploadButtonProps {
  onUpload: (files: FileList, parentId?: number) => void;
  uploading?: boolean;
  parentId?: number;
}
/* 文件夹上传按钮组件（仅支持文件夹，递归所有文件） */
const FileFolderUploadButton: React.FC<FileFolderUploadButtonProps> = ({ onUpload, parentId }) => {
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
        id="upload-folder-button"
        type="file"
        multiple
        // @ts-ignore: webkitdirectory 非标准属性
        webkitdirectory="true"
        directory="true"
        onChange={handleFileChange}
      />
      <label htmlFor="upload-folder-button">
        <Tooltip title="上传文件夹" arrow>
          <Fab
            color="secondary"
            component="span"
            aria-label="upload-folder"
            sx={{
              position: "fixed",
              bottom: 24,
              right: 24,
            }}
          >
            <FolderOpenIcon />
          </Fab>
        </Tooltip>
      </label>
    </>
  );
};

export default FileFolderUploadButton; 