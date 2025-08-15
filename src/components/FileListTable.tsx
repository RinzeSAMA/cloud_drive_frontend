/**
 * 确认对话框组件
 */
import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  CircularProgress,
  TablePagination,
  Box,
  Typography,
  Checkbox,
} from '@mui/material';
import {
  Download as DownloadIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Share as ShareIcon,
} from '@mui/icons-material';
import { FileInfo, PaginationState, PaginationHandlers } from '../types/file';
import { formatFileSize, formatDate } from '../utils/formatters';
import { getFileIcon } from '../utils/fileIcons.tsx';

interface FileListTableProps {
  files: FileInfo[];
  loading: boolean;
  pagination: PaginationState & PaginationHandlers;
  onDownload: (file: FileInfo) => void;
  onDeleteClick: (file: FileInfo) => void;
  onRenameClick: (file: FileInfo) => void;
  onShareClick: (file: FileInfo) => void;
  onPreview?: (file: FileInfo) => void;
  onEnterFolder?: (file: FileInfo) => void; // 新增：点击文件夹回调
  selectedFiles?: Set<number>;
  onSelectFile?: (fileId: number, checked: boolean) => void;
  isAllSelected?: boolean;
  isIndeterminate?: boolean;
  onSelectAll?: (checked: boolean) => void;
}

const FileListTable: React.FC<FileListTableProps> = ({
  files,
  loading,
  pagination,
  onDownload,
  onDeleteClick,
  onRenameClick,
  onShareClick,
  onPreview,
  onEnterFolder,
  selectedFiles,
  onSelectFile,
  isAllSelected,
  isIndeterminate,
  onSelectAll,
}) => {
  const {
    page,
    rowsPerPage,
    count,
    handlePageChange,
    handleRowsPerPageChange,
  } = pagination;

  console.log('TablePagination参数', pagination.page, pagination.rowsPerPage, pagination.count);

  return (
    <Paper>
      <TableContainer>
        <Table sx={{ minWidth: 700 }}>
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                {onSelectAll && (
                  <Checkbox
                    checked={!!isAllSelected}
                    indeterminate={!!isIndeterminate}
                    onChange={e => onSelectAll(e.target.checked)}
                  />
                )}
              </TableCell>
              <TableCell align="center">文件名</TableCell>
              <TableCell align="center">类型</TableCell>
              <TableCell align="center">大小</TableCell>
              <TableCell align="center">修改时间</TableCell>
              <TableCell align="center">操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} align="center">
                  <CircularProgress />
                </TableCell>
              </TableRow>
            ) : (Array.isArray(files) && files.length === 0) ? (
              <TableRow>
                <TableCell colSpan={6} align="center">
                  暂无文件
                </TableCell>
              </TableRow>
            ) : Array.isArray(files) ? (
              files.map((file) => (
                <TableRow key={file.id} hover sx={{ cursor: 'default' }}>
                  <TableCell padding="checkbox">
                    {onSelectFile && (
                      <Checkbox
                        checked={selectedFiles?.has(file.id) || false}
                        onChange={e => onSelectFile(file.id, e.target.checked)}
                      />
                    )}
                  </TableCell>
                  <TableCell align="center">
                    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Box sx={{ mr: 1, display: 'flex', alignItems: 'center' }}>
                        {getFileIcon(file.originalFilename, file.isFolder, { fontSize: 'medium' })}
                      </Box>
                      <Typography 
                        variant="body2" 
                        component="span" 
                        sx={{ 
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          maxWidth: { xs: '100px', sm: '150px', md: '200px' },
                          display: 'inline-block',
                          cursor: file.isFolder || !!onPreview ? 'pointer' : 'default',
                          color: file.isFolder ? 'primary.main' : 'inherit',
                          fontWeight: file.isFolder ? 600 : 400
                        }}
                        onClick={() => {
                          if (file.isFolder && onEnterFolder) {
                            onEnterFolder(file);
                          } else if (!!onPreview && !file.isFolder) {
                            onPreview && onPreview(file);
                          }
                        }}
                      >
                        {file.filename}
                      </Typography>
                      <IconButton
                        size="small"
                        onClick={() => onRenameClick(file)}
                        sx={{ ml: 1 }}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </TableCell>
                  <TableCell align="center">{file.isFolder ? '文件夹' : file.fileType || '未知'}</TableCell>
                  <TableCell align="center">{file.isFolder ? '-' : formatFileSize(file.fileSize)}</TableCell>
                  <TableCell align="center">{formatDate(file.createdAt)}</TableCell>
                  <TableCell align="center">
                    <Box display="flex" gap={1} justifyContent="center">
                      <IconButton
                        color="primary"
                        onClick={() => onDownload(file)}
                      >
                        <DownloadIcon />
                      </IconButton>
                      <IconButton
                        color="primary"
                        onClick={() => onShareClick(file)}
                      >
                        <ShareIcon />
                      </IconButton>
                      <IconButton
                        color="error"
                        onClick={() => onDeleteClick(file)}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Box>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} align="center">
                  数据加载中...
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <TablePagination
          rowsPerPageOptions={[5, 10, 25]}
          component="div"
          count={count}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handlePageChange}
          onRowsPerPageChange={handleRowsPerPageChange}
          labelRowsPerPage="每页行数:"
          labelDisplayedRows={({ from, to, count }) => `${from}-${to} / 共${count}条`}
        />
      </TableContainer>
    </Paper>
  );
};

export default FileListTable;