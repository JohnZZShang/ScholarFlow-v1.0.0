# ScholarFlow 桌面版（Windows / macOS）

桌面版把「前端 + 本地 API + SQLite 数据库 + Node 运行时」打包成一个可安装的应用：
双击即用，不需要自己装 Node.js，数据与生成的文件全部留在本机。

## 一、下载安装包

安装包由 GitHub Actions 在 Windows/macOS 真机上构建（当前开发环境是 Linux，无法直接产出这两个平台的安装包）：

1. 打开仓库的 [Releases](https://github.com/JohnZZShang/ScholarFlow-v1.0.0/releases) 页面，下载最新一次桌面版构建的附件（推荐，长期保留）：
   - Windows：`ScholarFlow-Setup-1.0.0-x64.exe`
   - macOS Apple 芯片（M1/M2/M3/M4）：`ScholarFlow-1.0.0-arm64.dmg`
   - macOS Intel 芯片：`ScholarFlow-1.0.0-x64.dmg`
   - 另有同名 `.zip`，解压后直接得到 `ScholarFlow.app`
2. 如果 Releases 里还没有，打开 **Actions → Desktop installers**：
   - 仓库有写权限时点 **Run workflow**；
   - 或者推送一个 `v*` 标签；
   - 构建完成后在 **Artifacts** 中下载（需登录 GitHub，保留 30 天）。

### Windows

- 双击 `ScholarFlow-Setup-1.0.0-x64.exe`。
- 安装向导里可以**自由选择安装目录**（默认在 `%LOCALAPPDATA%\Programs\ScholarFlow`）。
- 若出现「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」（安装包未做商业代码签名）。
- 安装完成后从桌面快捷方式或开始菜单启动。
- 卸载：设置 → 应用 → ScholarFlow。卸载默认保留本机数据。

### macOS

- Apple 芯片下载 `arm64` 版，Intel 芯片下载 `x64` 版。
- 打开 `.dmg`，把 **ScholarFlow** 拖进「应用程序」（也可以拖到任意目录，例如用户目录下的 `Applications`）。
- 首次打开若提示「无法验证开发者」，在 **系统设置 → 隐私与安全性** 里点「仍要打开」；
  或在终端执行一次：`xattr -dr com.apple.quarantine /Applications/ScholarFlow.app`。
- 也可以下载 `.zip` 解压后直接双击 `ScholarFlow.app`。

## 二、指定任务文件夹

应用内左下角点击 **工作目录**：

1. 选择「根目录」，例如 `D:\ScholarFlow` 或 `/Users/你的名字/ScholarFlow`。
2. 五个模块可以各自指定文件夹；留空时使用默认子目录：

   | 模块 | 默认子目录 | 自动写出的文件 |
   | --- | --- | --- |
   | 课程学习 | `materials` | 导入的原文 `<标题>.md`、摘要/费曼/第一性原理 `<标题>-<类型>.md` |
   | 想法点子 | `ideas` | 结构化研究问题 `<标题>.md` |
   | 实验设计 | `protocols` | 实验方案 `<标题>.md` |
   | 数据展示 | `figures` | 数据集 `<名称>.csv`、绘图代码 `<名称>-run-<id>.py`、成图 `.png` |
   | 论文写作 | `writing` | 草稿 `<标题>.md`、写作特征模板、`rewrites/` 下的改写结果 |

3. 每一行都可以用「选择」调起系统文件夹选择器，也可以用「打开」在访达/资源管理器里查看。
4. 保存时会自动创建不存在的文件夹；路径不合法会给出提示。
5. 留空并保存等于关闭自动写文件，所有内容仍保存在应用自己的数据库里。

## 三、数据存在哪里

- 应用数据（SQLite 数据库、绘图运行缓存、`server.log`）：
  - Windows：`%APPDATA%\ScholarFlow`
  - macOS：`~/Library/Application Support/ScholarFlow`
- 菜单 **帮助 → 打开数据目录** 可直接打开该文件夹。
- 默认卸载会保留这个目录；在应用内卸载时勾选「同时删除本机数据与 API Key」可一并清除。
- 模型 API Key 只保存在本机数据库，不会上传到任何服务器。

## 四、卸载

### 应用内一键卸载（推荐）

左下角 **工作目录** → 最下方 **卸载 ScholarFlow**（或菜单 **帮助 → 卸载 ScholarFlow…**）：

- 弹出系统确认框，默认**不勾选**「同时删除本机数据与 API Key」；
- 勾选后：删除数据库、模型配置、API Key 与缓存，不可恢复；
- 不勾选：只删除应用本体、快捷方式与后台服务，数据保留，重新安装后可继续使用；
- 无论是否勾选，**工作目录中已经生成的文件都不会被删除**。

### Windows 原生卸载

- 开始菜单中的 **卸载 ScholarFlow** 快捷方式，或 **设置 → 应用 → ScholarFlow → 卸载**；
- 卸载器同样会询问是否删除本机数据；
- 静默升级 / 覆盖安装不会弹窗，也不会删除数据。

### macOS 手动卸载

- 如果应用已损坏无法启动：把 `ScholarFlow.app` 拖进废纸篓，再删除
  `~/Library/Application Support/ScholarFlow`（数据库与 API Key 都在这里）。
- 应用内卸载会自动完成这两步，无需手动操作。

## 五、自行构建

```bash
npm ci
npm run build                 # 生成 dist/
cd desktop
npm install                   # Electron 与 electron-builder
npm run prepare:runtime       # 下载内置 Node 24 运行时 + 安装 express
npm run dist:win              # Windows NSIS 安装包（可选安装目录）
npm run dist:mac:arm64        # Apple 芯片 dmg + zip
npm run dist:mac:x64          # Intel 芯片 dmg + zip
```

产物在 `desktop/release/`。

说明：

- 应用内置一份独立的 Node 24 运行时，因为数据库使用 `node:sqlite`，不依赖用户电脑上的 Node。
- 「数据展示」模块执行 Python 绘图代码时，仍需要本机安装 Python 3（pandas / numpy / matplotlib / seaborn）。
  请先在「工作目录」中创建虚拟环境（例如 `.venv`），在「Python 运行环境」中指定其解释器并在该环境中安装依赖；
  也可以直接在「数据展示」页点击「创建虚拟环境并安装依赖」，选择 PyPI 官方源或国内镜像；
  界面会显示当前解释器并提示缺失的库。纯浏览、写作、方案设计等功能不需要 Python。
- macOS 包未签名、未公证，所以首次打开需要上面提到的 Gatekeeper 放行步骤。
