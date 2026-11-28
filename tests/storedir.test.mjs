import assert from 'node:assert/strict';
import { resolveStoreDir } from '../src/storeDir.js';

const userData = '/ud/desktop-todo';

// A3 调试隔离：TODO_DATA_DIR 永远优先，两个都设时读写的是 TODO_DATA_DIR
assert.equal(resolveStoreDir({ TODO_DATA_DIR: '/dbg', MEMO_STORE_DIR: '/store' }, userData), '/dbg');
assert.equal(resolveStoreDir({ TODO_DATA_DIR: '/dbg' }, userData), '/dbg');

// 只设 MEMO_STORE_DIR：存储放到那里
assert.equal(resolveStoreDir({ MEMO_STORE_DIR: '/store' }, userData), '/store');

// 都没设：和以前一样，放在 userData
assert.equal(resolveStoreDir({}, userData), userData);

// 空字符串当作没设
assert.equal(resolveStoreDir({ TODO_DATA_DIR: '', MEMO_STORE_DIR: '' }, userData), userData);
assert.equal(resolveStoreDir({ TODO_DATA_DIR: '', MEMO_STORE_DIR: '/store' }, userData), '/store');

console.log('storedir tests passed');
