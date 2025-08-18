/**
 * 文件列表表格组件
 */
import React, { useState } from 'react';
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
//
import { increment as incTransferCount } from '../utils/transferBus';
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
  onEnterFolder?: (file: FileInfo) => void;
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

  const [hoveredRow, setHoveredRow] = useState<number | null>(null);

  console.log('TablePagination参数', pagination.page, pagination.rowsPerPage, pagination.count);

  return (
    <Paper>
      <TableContainer>
        <Table sx={{ minWidth: 700 }}>
          <TableHead>
            <TableRow sx={{ 
              height: 40,
              bgcolor: 'grey.100',
              '& .MuiTableCell-head': {
                borderBottom: '1px solid',
                borderColor: 'grey.200',
                fontWeight: 600,
                fontSize: '13px',
                color: 'text.primary',
                py: 1,
              }
            }}>
              <TableCell padding="checkbox">
                {onSelectAll && (
                  <Checkbox
                    checked={!!isAllSelected}
                    indeterminate={!!isIndeterminate}
                    onChange={e => onSelectAll(e.target.checked)}
                  />
                )}
              </TableCell>
              <TableCell align="left">文件名</TableCell>
              <TableCell align="center">类型</TableCell>
              <TableCell align="center">大小</TableCell>
              <TableCell align="center">修改时间</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} align="center">
                  <CircularProgress />
                </TableCell>
              </TableRow>
            ) : (Array.isArray(files) && files.length === 0) ? (
              <TableRow>
                <TableCell colSpan={5} align="center">
                  暂无文件
                </TableCell>
              </TableRow>
            ) : Array.isArray(files) ? (
              files.map((file) => (
                <TableRow 
                  key={file.id} 
                  hover 
                  sx={{ 
                    cursor: 'default',
                    height: 56,
                    '&:hover': {
                      bgcolor: 'grey.50',
                    },
                    '& .MuiTableCell-root': {
                      borderBottom: '1px solid',
                      borderColor: 'grey.100',
                      py: 1.5,
                    }
                  }}
                  onMouseEnter={() => setHoveredRow(file.id)}
                  onMouseLeave={() => setHoveredRow(null)}
                >
                  <TableCell padding="checkbox">
                    {onSelectFile && (
                      <Checkbox
                        checked={selectedFiles?.has(file.id) || false}
                        onChange={e => onSelectFile(file.id, e.target.checked)}
                      />
                    )}
                  </TableCell>
                  <TableCell align="left">
                    <Box sx={{ display: "flex", alignItems: "center" }}>
                      <Box sx={{ mr: 1, display: 'flex', alignItems: 'center' }}>
                        {getFileIcon(file.originalFilename, file.isFolder, { 
                          fontSize: 'medium',
                          sx: { 
                            color: file.isFolder ? '#FFB74D' : 'grey.600',
                            fontSize: '20px'
                          }
                        })}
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
                          fontWeight: file.isFolder ? 600 : 400,
                          fontSize: '13px'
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
                    </Box>
                  </TableCell>
                  <TableCell align="center" sx={{ fontSize: '13px', color: 'text.secondary' }}>
                    {file.isFolder ? '文件夹' : file.fileType || '未知'}
                  </TableCell>
                  <TableCell align="center" sx={{ fontSize: '13px', color: 'text.secondary' }}>
                    {file.isFolder ? '-' : formatFileSize(file.fileSize)}
                  </TableCell>
                  <TableCell align="center" sx={{ position: 'relative' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {/* 修改时间 - 悬停时隐藏 */}
                      <Typography 
                        sx={{ 
                          fontSize: '13px',
                          color: 'text.secondary',
                          opacity: hoveredRow === file.id ? 0 : 1,
                          transition: 'opacity 0.2s ease',
                          position: 'absolute',
                          left: '50%',
                          transform: 'translateX(-50%)'
                        }}
                      >
                        {formatDate(file.createdAt)}
                      </Typography>
                      
                      {/* 操作按钮 - 悬停时显示 */}
                      <Box 
                        sx={{ 
                          display: 'flex', 
                          gap: 0.5,
                          opacity: hoveredRow === file.id ? 1 : 0,
                          visibility: hoveredRow === file.id ? 'visible' : 'hidden',
                          transition: 'opacity 0.2s ease, visibility 0.2s ease',
                          position: 'absolute',
                          left: '50%',
                          transform: 'translateX(-50%)'
                        }}
                      >
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            // 飞行动画到侧边栏“文件传输”
                            const start = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            const target = document.querySelector('[data-transfer-badge-target]');
                            if (target) {
                              const end = (target as HTMLElement).getBoundingClientRect();
                              const dot = document.createElement('div');
                              dot.style.position = 'fixed';
                              dot.style.left = `${start.left + start.width / 2}px`;
                              dot.style.top = `${start.top + start.height / 2}px`;
                              dot.style.width = '8px';
                              dot.style.height = '8px';
                              dot.style.borderRadius = '50%';
                              dot.style.background = '#FF4757';
                              dot.style.zIndex = '2000';
                              document.body.appendChild(dot);
                              const dx = end.left + 16 - (start.left + start.width / 2);
                              const dy = end.top + 8 - (start.top + start.height / 2);
                              dot.animate([
                                { transform: 'translate(0,0)', opacity: 1 },
                                { transform: `translate(${dx}px, ${dy}px)`, opacity: 0.2 }
                              ], { duration: 500, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }).onfinish = () => {
                                dot.remove();
                              };
                            }
                            // 数量+1提前反馈
                            incTransferCount(1);
                            onDownload(file);
                          }}
                          sx={{
                            width: 24,
                            height: 24,
                            bgcolor: 'grey.200',
                            color: 'grey.600',
                            '&:hover': {
                              bgcolor: 'grey.300',
                            },
                          }}
                        >
                          <DownloadIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => onShareClick(file)}
                          sx={{
                            width: 24,
                            height: 24,
                            bgcolor: 'grey.200',
                            color: 'grey.600',
                            '&:hover': {
                              bgcolor: 'grey.300',
                            },
                          }}
                        >
                          <ShareIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => onRenameClick(file)}
                          sx={{
                            width: 24,
                            height: 24,
                            bgcolor: 'grey.200',
                            color: 'grey.600',
                            '&:hover': {
                              bgcolor: 'grey.300',
                            },
                          }}
                        >
                          <EditIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => onDeleteClick(file)}
                          sx={{
                            width: 24,
                            height: 24,
                            bgcolor: 'grey.200',
                            color: 'grey.600',
                            '&:hover': {
                              bgcolor: 'grey.300',
                            },
                          }}
                        >
                          <DeleteIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </Box>
                    </Box>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} align="center">
                  数据加载中...
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <TablePagination
          rowsPerPageOptions={[20]}
          component="div"
          count={count}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handlePageChange}
          onRowsPerPageChange={handleRowsPerPageChange}
          labelDisplayedRows={({ from, to }) => `当前页 ${to - from + 1} 个文件`}
          labelRowsPerPage=""
          sx={{
            '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows': {
              fontSize: '13px',
              color: 'text.secondary',
            },
            '& .MuiTablePagination-actions': {
              '& .MuiIconButton-root': {
                color: 'text.secondary',
                '&:hover': {
                  bgcolor: 'grey.100',
                },
              },
            },
          }}
        />
      </TableContainer>
    </Paper>
  );
};

export default FileListTable;