/**
 * 文件搜索栏组件 - 百度网盘风格
 */
import React, { useState } from 'react';
import { 
  Box, 
  TextField, 
  Button, 
  InputAdornment, 
  IconButton,
  Chip,
  Tooltip,
} from '@mui/material';
import { 
  Search as SearchIcon, 
  Clear as ClearIcon,
  FilterList as FilterIcon,
} from '@mui/icons-material';

interface FileSearchBarProps {
  onSearch: (keyword: string) => void;
}

const FileSearchBar: React.FC<FileSearchBarProps> = ({ onSearch }) => {
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = () => {
    if (searchQuery.trim()) {
      onSearch(searchQuery.trim());
    }
  };

  const handleClear = () => {
    setSearchQuery('');
    onSearch('');
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      handleSearch();
    }
  };

  const quickFilters = [
    { label: '图片', value: 'type:image' },
    { label: '文档', value: 'type:document' },
    { label: '视频', value: 'type:video' },
    { label: '音频', value: 'type:audio' },
  ];

  const handleQuickFilter = (filterValue: string) => {
    setSearchQuery(filterValue);
    onSearch(filterValue);
  };

  return (
    <Box sx={{ width: '100%' }}>
      {/* 搜索输入框 */}
      <Box sx={{ 
        display: "flex", 
        gap: 1, 
        alignItems: 'center',
        mb: 1,
      }}>
        <TextField
          fullWidth
          placeholder="搜索我的网盘文件..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          variant="outlined"
          size="small"
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ color: 'text.secondary', fontSize: 18 }} />
              </InputAdornment>
            ),
            endAdornment: searchQuery && (
              <InputAdornment position="end">
                <Tooltip title="清空搜索">
                  <IconButton
                    size="small"
                    onClick={handleClear}
                    sx={{ color: 'text.secondary' }}
                  >
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </InputAdornment>
            ),
            sx: {
              borderRadius: 1,
              '& .MuiOutlinedInput-root': {
                height: 32,
                fontSize: '14px',
                '&:hover fieldset': {
                  borderColor: 'primary.main',
                },
                '&.Mui-focused fieldset': {
                  borderColor: 'primary.main',
                  borderWidth: '1px',
                },
              },
            },
          }}
        />
        
        <Button
          variant="contained"
          onClick={handleSearch}
          disabled={!searchQuery.trim()}
          sx={{ 
            minWidth: "60px",
            height: 32,
            borderRadius: 1,
            fontWeight: 500,
            fontSize: '13px',
            px: 1.5,
          }}
        >
          搜索
        </Button>
      </Box>

      {/* 快速筛选标签 */}
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
        {quickFilters.map((filter) => (
          <Chip
            key={filter.value}
            label={filter.label}
            size="small"
            variant="outlined"
            clickable
            onClick={() => handleQuickFilter(filter.value)}
            sx={{
              fontSize: '11px',
              height: 20,
              '&:hover': {
                bgcolor: 'primary.light',
                borderColor: 'primary.main',
                color: 'primary.main',
              },
              transition: 'all 0.2s ease',
            }}
          />
        ))}
      </Box>
    </Box>
  );
};

export default FileSearchBar; 