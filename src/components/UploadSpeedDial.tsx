import React, { useRef } from 'react';
import { 
  SpeedDial, 
  SpeedDialAction, 
  SpeedDialIcon
} from '@mui/material';
import {
  
  Add as AddIcon,
  InsertDriveFile as InsertDriveFileIcon,
  FolderOpen as FolderOpenIcon,
} from '@mui/icons-material';

interface UploadSpeedDialProps {
  onFilesUpload: (files: FileList) => void;
  onFoldersUpload: (files: FileList) => void;
  parentId?: number;
}

const UploadSpeedDial: React.FC<UploadSpeedDialProps> = ({ onFilesUpload, onFoldersUpload }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleFileClick = () => fileInputRef.current?.click();
  const handleFolderClick = () => folderInputRef.current?.click();

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={e => {
          if (e.target.files) {
            onFilesUpload(e.target.files);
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
    </>
  );
};

export default UploadSpeedDial; 