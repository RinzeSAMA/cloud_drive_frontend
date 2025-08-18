import { apiRequest, ApiResponse } from '../utils/apiClient';

export interface FileUploadInfo {
  uploadId?: string;
  originFileName: string;
  size: number;
  chunkCount: number;
  chunkSize: number;
  md5: string;
  contentType?: string;
  url?: string;
  listParts?: number[];
}

export interface UploadUrls {
  uploadId: string;
  urls: string[];
}

export const checkFileByMd5 = async (md5: string): Promise<ApiResponse<FileUploadInfo>> => {
  return apiRequest<FileUploadInfo>(`/files/multipart/check/${md5}`, {
    method: 'GET'
  });
};

export const initMultipartUpload = async (fileInfo: FileUploadInfo): Promise<ApiResponse<UploadUrls>> => {
  return apiRequest<UploadUrls>('/files/multipart/init', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(fileInfo)
  });
};

export const mergeMultipartUpload = async (md5: string, parentId?: number): Promise<ApiResponse<string>> => {
  const params = new URLSearchParams();
  params.append('md5', md5);
  if (parentId !== undefined) {
    params.append('parentId', parentId.toString());
  }
  
  return apiRequest<string>(`/files/multipart/merge/${md5}?${params.toString()}`, {
    method: 'POST'
  });
};

export const uploadChunk = async (
  chunk: Blob, 
  uploadUrl: string, 
  contentType: string = 'application/octet-stream',
  signal?: AbortSignal
): Promise<boolean> => {
  try {
    const response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType
      },
      signal,
      body: chunk
    });
    // 有些对象存储会返回 200/201/204 等 2xx，都视为成功
    return response.ok;
  } catch (error) {
    if ((error as any)?.name === 'AbortError') {
      // 将中断错误抛给调用方，由调用方识别为“暂停”，不当作失败
      throw error;
    }
    console.error('分片上传失败:', error);
    return false;
  }
};

export const calculateFileMD5 = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const arrayBuffer = e.target?.result as ArrayBuffer;
        const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        resolve(hashHex);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
};

export const createFileChunks = (file: File, chunkSize: number = 5 * 1024 * 1024): Blob[] => {
  const chunks: Blob[] = [];
  let start = 0;
  
  while (start < file.size) {
    const end = Math.min(start + chunkSize, file.size);
    chunks.push(file.slice(start, end));
    start = end;
  }
  
  return chunks;
};
