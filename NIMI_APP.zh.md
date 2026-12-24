# medTimer 用药提醒与依从记录

medTimer 是一款面向 Nimi Desktop 与 Hosted Web 的隐私优先、本地优先用药排程、服药依从记录与余药补货提醒应用。按**早晨**、**午后**、**傍晚**与**睡前**分组管理每日服药计划，一键标记**已服用**、**已跳过**或**稍后提醒**并自动扣减余药库存与触发低库存补货提醒，查看 30 天依从热力图与单药连续打卡记录，导出可供复诊使用的 CSV 或打印摘要，并通过严格仅限本机运行的 **Local Visit Prep（本机就诊准备助手）** 生成复诊简报、梳理服药间隔咨询清单或解析处方标签一键建药。

## 快速上手

1. 打开 medTimer 即可在 **Guest Preview（访客预览）** 中直接使用，无需登录墙。应用预置 5 项常见示例用药（**Vitamin D3**、**Omega-3 EPA/DHA**、**Iron**、**Cetirizine** 与 **Magnesium Glycinate**）、14 天真实感依从历史与 1 条低库存补货提醒，打开即可体验打卡、补货与历史统计。
2. 在 **Today's Schedule（今日服药）** 中点击 **Taken（已服用）**、**Skipped（已跳过）** 或 **Snooze（稍后提醒）**。标记已服用后会自动记录时间戳、更新今日依从圆环并扣减对应余药数量。
3. 在 **Medications Cabinet（药箱管理）** 中新建、编辑、暂停、删除或快速补货，自定义剂量规格、每次用量、单位、颜色与图标徽章、每日/每周/间隔排程及补货阈值。
4. 在 **Adherence History & Calendar（依从历史与日历）** 中查看 30 天依从热力图、各药物依从率与连续天数、可筛选服药记录表，并支持 **Export CSV** 与 **Print Doctor Summary**。
5. 点击顶部 **Local Visit Prep** 打开按需调用的本机 AI 抽屉，使用 **Visit Prep Brief（就诊简报）**、**Spacing Check（间隔核对）** 或 **Parse Label（处方标签解析并一键添加）**。

## 模型与配置

AI 路由由本机 Nimi PC 上的 Nimi Center 统一管理，medTimer 绝不索取云端 API Key，也不连接任何外部医疗服务器。

- **本机用药与就诊准备助手（`pharmacist`，AI 功能必需，严格仅限本机）：** 清单声明 `local_only: true`（`allowed_routes: [local]`）。Nimi Runtime 会强制确保包含您用药清单与依从日志的所有提示词仅在您本机安装的本地文本模型上运行，绝不发送至外部云端大模型服务。

## 隐私、医疗免责声明与数据处理

- **仅供信息整理参考，不构成医疗建议或诊断：** 本应用展示的依从统计、服药间隔咨询清单与处方标签解析草稿仅用于个人健康整理和复诊提问准备，**不构成**医疗建议、药物相互作用排除结论、临床诊断或处方指导。请始终以实体药盒与医嘱为准，在调整任何用药方案前咨询执业医师或药师。
- **纯本地存储：** 所有用药、排程、打卡日志、库存与保存的就诊笔记均仅存储在当前设备的浏览器 `localStorage` 中（敏感健康数据零外发、无外部网络请求）。
- **便携 JSON 备份与复诊导出：** 随时通过顶部 **Export JSON** / **Import JSON** 进行离线备份与跨设备迁移；在历史页可导出 CSV 或打印复诊依从摘要。
- **断连安全保护：** 若本机 Nimi PC 连接短暂中断，仅会干净取消正在进行的 AI 流式输出，本地用药与打卡记录不会被清空。

## 已知限制

- **AI 功能需要本机文本模型：** 为保护个人健康隐私，`pharmacist` 槽位强制启用 `local_only: true`，在 Nimi Center 配置本地文本模型前会阻止云端模型路由。
- **设备本地存储：** 数据保存在当前设备浏览器本地存储中，不自动跨设备云同步；请使用 JSON 导入/导出进行手动备份。
- **桌面与网页版聚焦打卡与复诊整理：** 相较上游 Android 原生版本，本版本聚焦跨平台本地打卡、库存追踪、依从分析与本机 AI 复诊准备，不包含 Android 专属后台闹钟或基于地理位置的提醒。

## 帮助与源码

- Nimi 适配仓库：https://github.com/nimiplatform/medTimer
- 上游 medTimer 项目（MIT）：https://github.com/Futsch1/medTimer
- 问题反馈与支持：[Nimi Issues](https://github.com/nimiplatform/nimi/issues)
