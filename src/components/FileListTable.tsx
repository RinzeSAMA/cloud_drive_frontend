/**
 * 文件列表表格组件 - 百度网盘风格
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
  Chip,
  Tooltip,
} from '@mui/material';
import {
  Download as DownloadIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Share as ShareIcon,
  Visibility as VisibilityIcon,
  Folder as FolderIcon,
  InsertDriveFile as FileIcon,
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
    <Box>
      <TableContainer>
        <Table sx={{ minWidth: 700 }}>
          <TableHead>
            <TableRow sx={{ 
              bgcolor: 'grey.100',
              '& th': {
                borderBottom: '1px solid',
                borderColor: 'grey.300',
                fontWeight: 500,
                fontSize: '13px',
                color: 'text.primary',
                py: 1.5,
                px: 2,
              }
            }}>
              <TableCell padding="checkbox" sx={{ width: 50 }}>
                {onSelectAll && (
                  <Checkbox
                    checked={!!isAllSelected}
                    indeterminate={!!isIndeterminate}
                    onChange={e => onSelectAll(e.target.checked)}
                    sx={{
                      color: 'grey.600',
                      '&.Mui-checked': {
                        color: 'primary.main',
                      },
                    }}
                  />
                )}
              </TableCell>
              <TableCell align="left" sx={{ width: '45%' }}>
                文件名
              </TableCell>
              <TableCell align="left" sx={{ width: '25%' }}>
                修改时间
              </TableCell>
              <TableCell align="left" sx={{ width: '15%' }}>
                类型
              </TableCell>
              <TableCell align="left" sx={{ width: '15%' }}>
                大小
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 8 }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <CircularProgress size={32} />
                    <Typography variant="body2" color="text.secondary">
                      加载中...
                    </Typography>
                  </Box>
                </TableCell>
              </TableRow>
            ) : (Array.isArray(files) && files.length === 0) ? (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 8 }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <FolderIcon sx={{ fontSize: 48, color: 'grey.400' }} />
                    <Typography variant="body1" color="text.secondary" sx={{ fontWeight: 500 }}>
                      暂无文件
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      点击上方按钮上传文件或创建文件夹
                    </Typography>
                  </Box>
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
                      '& .file-actions': {
                        opacity: 1,
                      },
                      '& .file-time': {
                        opacity: 0,
                      },
                    },
                    transition: 'background-color 0.2s ease',
                    '& td': {
                      borderBottom: '1px solid',
                      borderColor: 'grey.200',
                      py: 1.5,
                      px: 2,
                    }
                  }}
                >
                  <TableCell padding="checkbox" sx={{ width: 50 }}>
                    {onSelectFile && (
                      <Checkbox
                        checked={selectedFiles?.has(file.id) || false}
                        onChange={e => onSelectFile(file.id, e.target.checked)}
                        sx={{
                          color: 'grey.600',
                          '&.Mui-checked': {
                            color: 'primary.main',
                          },
                        }}
                      />
                    )}
                  </TableCell>
                  <TableCell align="left" sx={{ width: '45%' }}>
                    <Box sx={{ display: "flex", alignItems: "center" }}>
                      <Box sx={{ mr: 2, display: 'flex', alignItems: 'center' }}>
                        {getFileIcon(file.originalFilename, file.isFolder, { 
                          fontSize: 'medium',
                          color: file.isFolder ? '#FFB74D' : 'grey.600',
                        })}
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography 
                          variant="body2" 
                          component="div" 
                          sx={{ 
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            maxWidth: { xs: '120px', sm: '180px', md: '350px' },
                            cursor: file.isFolder || !!onPreview ? 'pointer' : 'default',
                            color: 'text.primary',
                            fontWeight: 400,
                            fontSize: '13px',
                            '&:hover': {
                              color: 'primary.main',
                            },
                            transition: 'color 0.2s ease',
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
                    </Box>
                  </TableCell>
                  <TableCell align="left" sx={{ width: '25%', position: 'relative' }}>
                    {/* 修改时间 - 悬停时隐藏 */}
                    <Typography 
                      className="file-time"
                      variant="body2" 
                      color="text.secondary" 
                      sx={{ 
                        fontSize: '13px',
                        transition: 'opacity 0.2s ease',
                      }}
                    >
                      {formatDate(file.createdAt)}
                    </Typography>
                    
                    {/* 操作按钮 - 只在悬停时显示 */}
                    <Box 
                      className="file-actions"
                      sx={{ 
                        display: 'flex', 
                        gap: 1, 
                        opacity: 0,
                        transition: 'opacity 0.2s ease',
                        position: 'absolute',
                        left: 0,
                        top: '50%',
                        transform: 'translateY(-50%)',
                      }}
                    >
                      {!file.isFolder && (
                        <Tooltip title="预览" placement="top">
                          <IconButton
                            size="small"
                            onClick={() => onPreview && onPreview(file)}
                            sx={{
                              width: 24,
                              height: 24,
                              bgcolor: 'grey.200',
                              '&:hover': {
                                bgcolor: 'grey.300',
                              },
                            }}
                          >
                            <VisibilityIcon sx={{ fontSize: 14, color: 'grey.600' }} />
                          </IconButton>
                        </Tooltip>
                      )}
                      
                      <Tooltip title="下载" placement="top">
                        <IconButton
                          size="small"
                          onClick={() => onDownload(file)}
                          sx={{
                            width: 24,
                            height: 24,
                            bgcolor: 'grey.200',
                            '&:hover': {
                              bgcolor: 'grey.300',
                            },
                          }}
                        >
                          <DownloadIcon sx={{ fontSize: 14, color: 'grey.600' }} />
                        </IconButton>
                      </Tooltip>
                      
                      <Tooltip title="分享" placement="top">
                        <IconButton
                          size="small"
                          onClick={() => onShareClick(file)}
                          sx={{
                            width: 24,
                            height: 24,
                            bgcolor: 'grey.200',
                            '&:hover': {
                              bgcolor: 'grey.300',
                            },
                          }}
                        >
                          <ShareIcon sx={{ fontSize: 14, color: 'grey.600' }} />
                        </IconButton>
                      </Tooltip>
                      
                      <Tooltip title="删除" placement="top">
                        <IconButton
                          size="small"
                          onClick={() => onDeleteClick(file)}
                          sx={{
                            width: 24,
                            height: 24,
                            bgcolor: 'grey.200',
                            '&:hover': {
                              bgcolor: 'grey.300',
                            },
                          }}
                        >
                          <DeleteIcon sx={{ fontSize: 14, color: 'grey.600' }} />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </TableCell>
                  <TableCell align="left" sx={{ width: '15%' }}>
                    <Typography variant="body2" color="text.secondary" sx={{ fontSize: '13px' }}>
                      {file.isFolder ? '文件夹' : (file.fileType || '未知')}
                    </Typography>
                  </TableCell>
                  <TableCell align="left" sx={{ width: '15%' }}>
                    <Typography variant="body2" color="text.secondary" sx={{ fontSize: '13px' }}>
                      {file.isFolder ? '-' : formatFileSize(file.fileSize)}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 4 }}>
                  <Typography variant="body2" color="text.secondary">
                    数据加载中...
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        
        {/* 简化的分页控件 */}
        {count > 0 && (
          <Box sx={{ 
            borderTop: '1px solid', 
            borderColor: 'grey.200',
            bgcolor: 'grey.50',
            py: 1,
            px: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontSize: '12px' }}>
              当前页 {files.length} 个文件
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2" color="text.secondary" sx={{ fontSize: '12px' }}>
                {page + 1} {Math.ceil(count / rowsPerPage) > 1 ? `2 › 共${Math.ceil(count / rowsPerPage)}页` : ''}
              </Typography>
            </Box>
          </Box>
        )}
      </TableContainer>
    </Box>
  );
};

export default FileListTable;