// 轻量级 IndexedDB 封装：仅用于传输任务快照持久化（不存 Blob/分片）

export interface PersistedTransferItem {
	id: string;
	filename: string;
	status: 'uploading' | 'completed' | 'error' | 'paused';
	progress?: number;
	updatedAt: number;
}

const DB_NAME = 'cloud_drive_transfer_db';
const DB_VERSION = 2;
const STORE_NAME = 'transfer_tasks';

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);
		request.onupgradeneeded = () => {
			const db = request.result;
			// transfer_tasks 表
			if (!db.objectStoreNames.contains(STORE_NAME)) {
				const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
				store.createIndex('updatedAt', 'updatedAt');
			}
			// 兼容：确保另一个上传任务表也存在（跨模块升级）
			const UPLOAD_STORE = 'transfer_upload_tasks';
			if (!db.objectStoreNames.contains(UPLOAD_STORE)) {
				db.createObjectStore(UPLOAD_STORE, { keyPath: 'uid' });
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

export async function loadTransfersSnapshot(limit: number = 500): Promise<PersistedTransferItem[]> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readonly');
		const store = tx.objectStore(STORE_NAME);
		const index = store.index('updatedAt');
		const results: PersistedTransferItem[] = [];
		// 倒序读取最近更新的记录
		const cursorReq = index.openCursor(null, 'prev');
		cursorReq.onsuccess = () => {
			const cursor = cursorReq.result as IDBCursorWithValue | null;
			if (cursor && results.length < limit) {
				results.push(cursor.value as PersistedTransferItem);
				cursor.continue();
			} else {
				resolve(results);
			}
		};
		cursorReq.onerror = () => reject(cursorReq.error);
	});
}

export async function saveTransfersSnapshot(items: PersistedTransferItem[], cap: number = 500): Promise<void> {
	const db = await openDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		for (const it of items) {
			store.put({ ...it, updatedAt: Date.now() });
		}
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});

	// 简单清理：保留最近 cap 条（按 updatedAt）
	try {
		const all = await loadTransfersSnapshot(Number.MAX_SAFE_INTEGER);
		if (all.length > cap) {
			const db2 = await openDb();
			await new Promise<void>((resolve, reject) => {
				const tx = db2.transaction(STORE_NAME, 'readwrite');
				const store = tx.objectStore(STORE_NAME);
				for (let i = cap; i < all.length; i++) {
					store.delete(all[i].id);
				}
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
		}
	} catch (_) {
		// 忽略清理错误
	}
}

export async function removeTransfer(id: string): Promise<void> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		store.delete(id);
		tx.oncomplete = () => resolve(undefined);
		tx.onerror = () => reject(tx.error);
	});
}

export async function clearCompletedTransfers(): Promise<void> {
	const db = await openDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		const req = store.openCursor();
		req.onsuccess = () => {
			const cursor = req.result as IDBCursorWithValue | null;
			if (cursor) {
				const value = cursor.value as PersistedTransferItem;
				if (value.status === 'completed') {
					store.delete(value.id);
				}
				cursor.continue();
			} else {
				resolve();
			}
		};
		req.onerror = () => reject(req.error);
	});
}


