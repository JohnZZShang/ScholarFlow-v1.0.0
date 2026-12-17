# ScholarFlow · 大学生学习与科研全流程平台

把「读材料 → 提问题 → 做方案 → 出图表 → 写论文」串成一条可执行的本地工作流。
所有数据、模型 API Key 与生成文件都保存在本机，可离线使用本地规则引擎，也可以接入 OpenAI 兼容或 Anthropic Messages API 大模型。

**桌面版下载（Windows / macOS）**：<https://github.com/JohnZZShang/ScholarFlow-v1.0.0/releases/latest>

**在线预览（公共演示）**：<https://37px6arg37g71wx2yil.traesite.cn>（本地规则引擎，数据重启重置；不保存 API Key；Python 绘图请用桌面版）

## 功能

| 模块 | 能做什么 |
| --- | --- |
| 课程学习 | 导入 PDF / Word / PPT / 网页，生成结构化摘要、费曼讲解、第一性原理拆解、记忆卡片与自测题；卡片按间隔重复安排复习 |
| 想法点子 | 五步把模糊直觉逼成含人群、暴露、对照、结局的可检验问题，给出具体性/可测量性/新颖性/可行性评分与缺口提示 |
| 实验设计 | 生成实验方案（变量、样本量、程序、统计、伦理），AI 审查不可重复之处，检索 Crossref / OpenAlex / PubMed 文献并做功效分析 |
| 数据展示 | 上传 CSV，18 类期刊图模板直接运行 Python 出图；支持两组差异分析（Welch t / Wilcoxon + BH 校正）与火山图；支持与大模型对话改代码、上传样例图复刻；R 代码可一键复制到 RStudio |
| 论文写作 | 从同领域论文提取写作指纹与量化模板，逐项对照草稿；内置中英文「降 AI 率」改写技能 |

其他能力：

- **模型自定义**：可全部模块共用一个模型，也可为五个模块分别指定模型与 API 地址；支持 OpenAI 兼容接口与 Anthropic Messages API（Claude）。
- **中英双语界面**：侧栏一键切换中文 / English；内置离线中英翻译（词典 + 句式规则），不联网也能用。
- **工作目录**：为每个模块指定本机文件夹，材料、方案、数据集、成图、草稿自动落盘。
- **桌面版**：Windows NSIS 安装包（可自选安装目录）与 macOS dmg/zip；内置 Node 运行时，开箱即用；内置一键卸载，可选择是否删除本机数据与 API Key。

## 在 GitHub Codespaces 中运行

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/JohnZZShang/ScholarFlow-v1.0.0)
[![Devcontainer verification](https://github.com/JohnZZShang/ScholarFlow-v1.0.0/actions/workflows/devcontainer.yml/badge.svg)](https://github.com/JohnZZShang/ScholarFlow-v1.0.0/actions/workflows/devcontainer.yml)

不想在本机安装环境时，可以直接在 GitHub 的云端开发环境里运行完整 Web 版：

1. 点击上面的按钮，或在仓库页点 **Code → Codespaces → Create codespace on main**。
2. 首次创建会自动执行 `npm ci`、构建前端，并安装 Python 绘图依赖，需要几分钟。
3. 启动完成后会自动打开 5178 端口的 Web 页面；若没有自动打开，在 **Ports** 面板找到 `ScholarFlow Web (5178)`，点 **Open in Browser**。
4. 停止后再次启动 Codespace，服务会自动重新运行；数据保存在该 Codespace 的 `data/` 目录，删除 Codespace 会同时删除数据。

> Codespaces 有免费额度限制，适合试用与开发，不适合长期对外提供服务。GitHub 仓库页本身不会运行 Web 版。

## 快速开始（Web 版）

要求：Node.js 24（使用内置 `node:sqlite`）、npm。绘图功能另需本机 Python 3 及 pandas / numpy / matplotlib / seaborn；可在「工作目录」中指定该虚拟环境的解释器，也可在「数据展示」页一键创建 `.venv` 并安装依赖。

```bash
npm install
npm run build
npm start
```

打开 <http://localhost:5178>。

开发模式（前后端分离热更新）：

```bash
npm run dev:server   # API: http://localhost:5178
npm run dev:web      # 前端: http://localhost:5179（代理 /api）
```

常用脚本：

```bash
npm run i18n:check       # 检查英文翻译是否缺键
npm run desktop:win      # 构建 Windows 安装包（需在 Windows 或 CI 上执行）
npm run desktop:mac      # 构建 macOS Apple 芯片安装包
```

## 配置模型

1. 左下角 **模型设置** → 新增配置：选择接口协议（OpenAI 兼容 / Anthropic），填写名称、Base URL、模型名与 API Key。
2. 选择调用策略：
   - **统一模型**：所有模块使用同一个配置；
   - **按模块配置**：课程学习 / 想法点子 / 实验设计 / 数据展示 / 论文写作分别选择。
3. 不配置模型也能使用：平台会回退到本地规则引擎，只是生成内容更模板化。

API Key 仅保存在本机 SQLite 数据库，不会上传到任何服务器。

## 工作目录

打开应用左下角 **工作目录**：

- 选择一个根目录（如 `D:\ScholarFlow` 或 `/Users/名字/ScholarFlow`）；
- 五个模块可分别指定文件夹，留空则使用默认子目录：
  `materials` / `ideas` / `protocols` / `figures` / `writing`；
- 保存时自动创建目录，后续产物自动写入；「打开」按钮可直接在资源管理器/访达中查看。

## 桌面版

安装包由 GitHub Actions 在 Windows 与 macOS 真机上构建，发布在 [Releases](https://github.com/JohnZZShang/ScholarFlow-v1.0.0/releases)：

- Windows：`ScholarFlow-Setup-1.0.0-x64.exe`（安装向导可自选目录）
- macOS Apple 芯片：`ScholarFlow-1.0.0-arm64.dmg`
- macOS Intel 芯片：`ScholarFlow-1.0.0-x64.dmg`

首次打开若遇到 SmartScreen / Gatekeeper 提示，按 [desktop/README.md](desktop/README.md) 的说明放行。

卸载：应用内 **工作目录 → 卸载 ScholarFlow**，或 Windows 开始菜单 / 设置中的卸载入口；会询问是否同时删除本机数据与 API Key，工作目录中的文件始终保留。

自行构建桌面版的完整步骤见 [desktop/README.md](desktop/README.md)。

## 数据位置

- Web 版：项目下 `data/`（`app.db`、绘图运行缓存、临时文件），已在 `.gitignore` 中忽略。
- 桌面版：
  - Windows：`%APPDATA%\ScholarFlow`
  - macOS：`~/Library/Application Support/ScholarFlow`

## 项目结构

```text
server/                 Express API 与 SQLite
  routes/               learn / ideate / design / analyze / write / models / translate / workspace
  lib/                  图表模板、Python 沙箱、工作目录、文献检索、离线翻译等
  ai/                   模型配置、提示词、本地规则回退
web/                    React + Vite 前端
  src/pages/            五个模块页面
  src/components/       模型设置、工作目录、翻译、通用组件
  src/i18n*             中英双语与英文目录
desktop/                Electron 桌面壳、electron-builder 配置、卸载脚本
scripts/                i18n 检查等辅助脚本
.github/workflows/      Windows / macOS 安装包构建与 Release 发布
```

## 隐私与限制

- 平台默认本地运行，不收集任何遥测数据；只有在你配置并调用大模型、或主动检索文献时才会访问外部网络。
- 绘图代码在本地 Python 子进程中执行，平台会拦截网络、系统命令与越界文件访问，但请仍只运行你信任的代码。
- 「降 AI 率」技能用于改善语体与表达，不保证通过任何检测系统，也不应用来代替真实的写作与思考。

## License

[MIT](LICENSE) © 2026 ScholarFlow
