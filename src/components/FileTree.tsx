import React, { useEffect, useState } from 'react';
import { TreeView, TreeItem } from '@mui/lab';
import { Box, Typography } from '@mui/material';
import { ExpandMore, ChevronRight, InsertDriveFile, Folder as FolderIcon } from '@mui/icons-material';
import { FileInfo } from '../types/file';

interface FileTreeProps {
  fetchChildren: (parentId?: number) => Promise<FileInfo[]>;
  onSelectFile: (file: FileInfo) => void;
  onSelectFolder: (folderId?: number) => void;
  rootId?: number;
}

const FileTree: React.FC<FileTreeProps> = ({ fetchChildren, onSelectFile, onSelectFolder, rootId }) => {
  const [treeData, setTreeData] = useState<Record<number, FileInfo[]>>({});
  const [expanded, setExpanded] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>('root');

  useEffect(() => {
    // 加载根目录
    loadChildren(rootId);
    // eslint-disable-next-line
  }, [rootId]);

  const loadChildren = async (parentId?: number) => {
    const id = parentId ?? 0;
    if (treeData[id]) return;
    const children = await fetchChildren(parentId);
    setTreeData(prev => ({ ...prev, [id]: children }));
  };

  const handleToggle = async (_: React.SyntheticEvent, nodeIds: string[]) => {
    setExpanded(nodeIds);
    // 只加载新展开的节点
    for (const nodeId of nodeIds) {
      const id = Number(nodeId);
      if (!isNaN(id)) {
        await loadChildren(id);
      }
    }
  };

  const handleSelect = (_: React.SyntheticEvent, nodeId: string) => {
    setSelected(nodeId);
    if (nodeId === 'root') {
      onSelectFolder(undefined);
      return;
    }
    const id = Number(nodeId);
    const all = Object.values(treeData).flat();
    const file = all.find(f => f.id === id);
    if (file) {
      if (file.isFolder) {
        onSelectFolder(file.id);
      } else {
        onSelectFile(file);
      }
    }
  };

  // 递归渲染树节点
  const renderTree = (items: FileInfo[] = []) =>
    items.map((item) => (
      <TreeItem
        key={item.id}
        nodeId={item.id.toString()}
        label={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {item.isFolder ? <FolderIcon color="primary" /> : <InsertDriveFile color="action" />}
            <Typography variant="body2" noWrap>{item.filename}</Typography>
          </Box>
        }
      >
        {item.isFolder && treeData[item.id] && renderTree(treeData[item.id])}
      </TreeItem>
    ));

  return (
    <TreeView
      defaultCollapseIcon={<ExpandMore />}
      defaultExpandIcon={<ChevronRight />}
      expanded={expanded}
      selected={selected}
      onNodeToggle={handleToggle}
      onNodeSelect={handleSelect}
      sx={{ flexGrow: 1, overflowY: 'auto', minWidth: 220, bgcolor: 'background.paper', borderRadius: 2, p: 1 }}
    >
      <TreeItem nodeId="root" label={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><FolderIcon color="primary" /><Typography variant="body2" noWrap>全部文件</Typography></Box>}>
        {renderTree(treeData[0])}
      </TreeItem>
    </TreeView>
  );
};

export default FileTree; 