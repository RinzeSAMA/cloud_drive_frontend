// 跨路由的内存级文件缓存（页面不刷新的情况下可复用 File 对象）

const uidToFile = new Map<string, File>();

export function rememberFile(uid: string, file: File): void {
	uidToFile.set(uid, file);
}

export function recallFile(uid: string): File | undefined {
	return uidToFile.get(uid);
}

export function forgetFile(uid: string): void {
	uidToFile.delete(uid);
}

export function clearAllFiles(): void {
	uidToFile.clear();
}



