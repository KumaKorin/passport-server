/*
 * TODO: 约束 Cache 键和值的类型，目前先放在这里
 * 设想：例如 user.register.lock，然后自动处理 redis Key 的生成比如 user:${email}:lock:registering
 * 暂时先不实现这个功能，后续如果需要了再完善相关类型定义和工具函数，目前先手动管理 Cache 键的命名和使用
 */
