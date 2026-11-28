// 决定存储文件（config.json）放在哪个文件夹。
// 优先级：TODO_DATA_DIR（调试用，永远第一）> MEMO_STORE_DIR（想把数据放到别处时设）> 默认的 userData。
// 空字符串当作没设。
function resolveStoreDir(env, userDataDir) {
  if (env.TODO_DATA_DIR) return env.TODO_DATA_DIR;
  if (env.MEMO_STORE_DIR) return env.MEMO_STORE_DIR;
  return userDataDir;
}

module.exports = { resolveStoreDir };
