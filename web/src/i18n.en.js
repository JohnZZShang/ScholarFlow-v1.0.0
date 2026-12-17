import learn from './i18n/parts/learn.json';
import ideate from './i18n/parts/ideate.json';
import design from './i18n/parts/design.json';
import analyze from './i18n/parts/analyze.json';
import write from './i18n/parts/write.json';
import models from './i18n/parts/models.json';

/**
 * English catalog. Keys are the Chinese source strings used in JSX,
 * which keeps call sites readable and lets missing keys fall back to Chinese.
 */
const common = {
  // shell
  '总览': 'Overview',
  '课程学习': 'Course Learning',
  '想法点子': 'Ideas',
  '实验设计': 'Study Design',
  '数据展示': 'Data & Figures',
  '论文写作': 'Academic Writing',
  '研究流程': 'Research workflow',
  '研究流程总览': 'Research workflow overview',
  '模型设置': 'Model settings',
  '翻译': 'Translate',
  '生成引擎': 'Generation engine',
  '本地规则': 'Local rules',
  '大模型': 'LLM',
  '可离线运行': 'offline ready',
  '数据保存在本机': 'Data is stored locally',
  '明亮': 'Light',
  '暗色': 'Dark',
  '明暗外观': 'Appearance',
  '界面语言': 'Interface language',
  '中文': '中文',
  '份材料': 'materials',
  '个问题': 'questions',
  '份方案': 'protocols',
  '次绘图': 'plots',
  '份草稿': 'drafts',

  // shared actions
  '保存': 'Save',
  '保存修改': 'Save changes',
  '取消': 'Cancel',
  '关闭': 'Close',
  '删除': 'Delete',
  '编辑': 'Edit',
  '复制': 'Copy',
  '已复制': 'Copied',
  '复制全文': 'Copy all',
  '复制代码': 'Copy code',
  '清空': 'Clear',
  '测试': 'Test',
  '重新生成': 'Regenerate',
  '重置代码': 'Reset code',
  '运行代码': 'Run code',
  '运行并出图': 'Run and plot',
  '上一步': 'Back',
  '下一步': 'Next',
  '加载': 'Loading',
  '加载…': 'Loading…',
  '生成中…': 'Generating…',
  '生成中': 'Generating',
  '提交': 'Submit',
  '查看原文': 'Open source',
  '下载': 'Download',
  '去复习': 'Review now',
  '创建学习材料': 'Create material',
  '打开模型设置': 'Open model settings',
  '知道了': 'Got it',

  // dashboard
  '把一份课件，': 'Turn one lecture file',
  '推成一篇论文。': 'into a paper.',
  '五个阶段，每一步都留下能继续用的产物：知识地图、可检验的问题、实验方案、出版级图表、写作指纹。':
    'Five stages, each leaving a reusable artifact: a knowledge map, a testable question, a study protocol, publication-grade figures, and a writing fingerprint.',
  '平台按真实进度点亮流程，而不是给你一个空白的对话框。':
    'The workflow lights up from your real progress — not from an empty chat box.',
  '继续：{verb}': 'Continue: {verb}',
  '复习 {n} 张到期卡片': 'Review {n} due cards',
  '先打磨一个问题': 'Frame a question first',
  '本地规则引擎': 'Local rule engine',
  '大模型 · {model}': 'LLM · {model}',
  '数据保存在本机，不上传云端': 'Data stays on this machine; nothing is uploaded.',
  'Flow status': 'Flow status',
  '{n} / 5 阶段已有产出': '{n} / 5 stages have output',
  '待复习': 'Due',
  '张卡片': 'cards',
  '当前阶段': 'Current stage',
  '累计运行': 'Total runs',
  '下一步建议：{desc}': 'Next up: {desc}',
  '学会': 'Learn',
  '问对': 'Frame',
  '设计': 'Design',
  '作证': 'Evidence',
  '写作': 'Write',
  '尚未开始': 'Not started',
  '把课件变成可复习的结构': 'Turn materials into reviewable structure',
  '五步把直觉变成问题': 'Five steps from intuition to a testable question',
  '补齐变量与统计': 'Nail variables, sample size, and statistics',
  '用代码画出可发表的图': 'Plot publication-grade figures from code',
  '按领域语感改写草稿': "Rewrite drafts in your field's voice",
  '课程学习 · 打基础': 'Course Learning · Foundations',
  '想法点子 · 问对问题': 'Ideas · Ask the right question',
  '实验设计 · 可执行': 'Study Design · Executable',
  '数据展示 · 出版级图': 'Data & Figures · Publication grade',
  '论文写作 · 你的语体': 'Writing · Your voice',
  '记忆卡片': 'Cards',
  '学习材料': 'Materials',
  '绘图运行': 'Plot run',
  '研究问题': 'Questions',
  '实验方案': 'Protocols',
  '理解覆盖': 'Coverage',
  '复习排期': 'Review schedule',
  'SM-2 根据每次评分推算下一次到期日': 'SM-2 derives the next due date from each grade',
  '暂无排期数据': 'No schedule yet',
  '生成一批卡片并复习一次，这里会出现未来两周的到期分布。':
    'Generate a few cards and review once to see the next two weeks here.',
  '卡片库 {total} 张，其中 {learned} 张已复习至少一次；费曼复述平均覆盖度 {avg}%。':
    'Library: {total} cards, {learned} reviewed at least once; average Feynman coverage {avg}%.',
  '最近动态': 'Recent activity',
  '各阶段的产出会汇总到这里': 'Outputs from every stage collect here',
  '还没有记录': 'Nothing yet',
  '从任意一个阶段开始，产出会出现在这里。': 'Start anywhere, and your work will appear here.',
  '暂无': 'No data',
  '暂无数据': 'No data',
  '天前': 'days ago',
  '天后': 'days later',
  '今天': 'Today',
  '明天': 'Tomorrow',
  '昨天': 'Yesterday',

  // units used by dashboard / stats
  '张': 'cards',
  '份': 'files',
  '个': 'items',
  '字': 'characters',

  // translate tool
  '翻译工具': 'Translation',
  '自动检测': 'Auto',
  '中→英': 'ZH → EN',
  '英→中': 'EN → ZH',
  '离线词典': 'Offline dictionary',
  '大模型（非离线）': 'LLM (online)',
  '需要先配置模型': 'Configure a model first',
  '原文': 'Source',
  '译文': 'Translation',
  '粘贴或输入要翻译的段落（上限 8000 字）': 'Paste or type text to translate (up to 8,000 characters)',
  '翻译': 'Translate',
  '翻译中…': 'Translating…',
  '复制译文': 'Copy translation',
  '还没有译文': 'No translation yet',
  '输入一段中文或英文，离线引擎会按术语表逐句转换，并告诉你哪些词没有覆盖。':
    'Enter Chinese or English. The offline engine translates term by term and shows which words it could not cover.',
  '覆盖率': 'Coverage',
  '未命中术语（点击补充译法）': 'Unmatched terms (click to add a translation)',
  '个人术语表': 'Personal glossary',
  '术语优先于内置词典，仅保存在本机': 'Terms override the built-in dictionary and stay on this machine.',
  '术语': 'Term',
  '中文或英文原词': 'Chinese or English source',
  '译词': 'Translation',
  '保存术语': 'Save term',
  '还没有自定义术语': 'No custom terms yet',
  '离线引擎按术语与句式逐句转换，适合快速理解与术语对照；长句请人工校对。':
    'The offline engine works term by term from a glossary and sentence patterns. Best for gist reading and terminology; proofread long sentences.',
  '请先输入要翻译的文本': 'Enter text to translate',
  '请填写源词与译词': 'Source term and translation are required',
  '已保存术语': 'Term saved',
  '翻译失败': 'Translation failed',
  '句式': 'patterns',
  '离线词典引擎': 'Offline dictionary engine',
};

export const EN = {
  ...common,
  ...models,
  ...learn,
  ...ideate,
  ...design,
  ...analyze,
  ...write,

  '补齐变量、样本量与统计': 'Nail variables, sample size, and statistics',
  '把课件或论文变成知识地图，再用费曼复述和记忆卡片把理解钉住。':
    'Turn courseware or papers into a knowledge map, then lock it in with Feynman explanations and cards.',
  '五步把你的直觉逼成一个含人群、暴露、对照、结局的可检验问题，并给出评分与缺口。':
    'Five steps turn your intuition into a testable question with population, exposure, control, and outcome — scored, with gaps flagged.',
  '写清变量、样本量与统计计划；审查会指出无法重复的地方，并直连权威文献。':
    'Nail down variables, sample size, and the analysis plan; review flags what cannot be reproduced and connects to authoritative literature.',
  '上传 CSV，选模板、改 Python 代码，在本机直接跑出可放进论文的图。':
    'Upload a CSV, pick a template, edit the Python code, and render publication-ready figures locally.',
  '用同领域多篇论文提炼写作指纹，生成模板，再把草稿逐项对照。':
    "Extract a writing fingerprint from papers in your field, build a template, then check your draft against it.",
  特征雷达图: 'Feature radar chart',

  // workspace folders
  '工作目录': 'Workspace folders',
  '设置一个本机根目录后，各模块生成的原始材料、方案、图表与草稿会自动写入对应文件夹；留空则只保存在应用数据库。':
    'Set a local root folder and each module writes its materials, protocols, figures, and drafts into the matching folder; leave it empty to keep everything in the app database.',
  '根目录': 'Root folder',
  '例如 D:\\ScholarFlow 或 /Users/你的名字/ScholarFlow；必须是不存在的文件夹也可以，保存时自动创建。':
    'e.g. D:\\ScholarFlow or /Users/yourname/ScholarFlow. Missing folders are created automatically when you save.',
  '选择': 'Choose',
  '选择文件夹': 'Choose folder',
  '默认子目录：{folder}': 'Default subfolder: {folder}',
  '未启用：仅保存在数据库': 'Not enabled: stored in the app database only',
  '打开': 'Open',
  '打开失败': 'Failed to open',
  '保存设置': 'Save settings',
  '清空路径': 'Clear paths',
  '工作目录已保存': 'Workspace saved',
  '已清空工作目录设置': 'Workspace settings cleared',
  '清空工作目录设置？已保存到磁盘的文件不会被删除。':
    'Clear workspace settings? Files already saved to disk will not be deleted.',
  '桌面版': 'Desktop app',
  '浏览器版': 'Browser mode',
  '文件直接写入本机磁盘': 'Files are written directly to local disk',
  '需桌面版才能弹出系统选择器': 'System picker requires the desktop app',
  '浏览器中无法调用系统文件夹选择器，请直接粘贴绝对路径':
    'The browser cannot open the system folder picker; paste an absolute path instead.',
  '浏览器中无法打开本地文件夹，请手动前往该路径':
    'The browser cannot open local folders; navigate to the path manually.',
  '应用数据（数据库与运行缓存）': 'App data (database and run cache)',
  '读取中…': 'Loading…',

  // python environment
  'Python 运行环境': 'Python environment',
  '绘图代码会在工作目录中运行。请指定一个已安装 pandas / numpy / matplotlib / seaborn 的虚拟环境解释器；留空时自动查找工作目录下的 .venv / venv / env。':
    'Plot code runs inside the workspace. Choose an interpreter from a virtual environment with pandas / numpy / matplotlib / seaborn installed; leave blank to auto-detect .venv / venv / env under the workspace.',
  'Python 解释器': 'Python interpreter',
  'Windows 示例：D:\\ScholarFlow\\.venv\\Scripts\\python.exe；macOS / Linux：/path/to/ScholarFlow/.venv/bin/python':
    'Windows example: D:\\ScholarFlow\\.venv\\Scripts\\python.exe; macOS / Linux: /path/to/ScholarFlow/.venv/bin/python',
  '留空自动检测': 'Leave blank to auto-detect',
  '选择文件': 'Choose file',
  '自动检测虚拟环境': 'Auto-detect virtual environment',
  '测试解释器与依赖': 'Test interpreter and packages',
  '当前：{path}': 'Current: {path}',
  '已选择': 'Selected',
  '环境可用：Python {version} · matplotlib {matplotlib} · pandas {pandas}':
    'Environment ready: Python {version} · matplotlib {matplotlib} · pandas {pandas}',
  '缺少依赖：{list}': 'Missing packages: {list}',
  '在虚拟环境中安装依赖（复制到终端执行）：': 'Install dependencies in the virtual environment (copy to a terminal):',
  '复制安装命令': 'Copy install command',
  '已检测到 {n} 个虚拟环境': 'Detected {n} virtual environment(s)',
  '未在工作目录下发现 .venv / venv / env': 'No .venv / venv / env found under the workspace',
  'Python 环境可用': 'Python environment is ready',
  'Python 环境缺少依赖': 'Python environment is missing packages',
  '浏览器中无法调用系统文件选择器，请直接粘贴解释器路径':
    'The browser cannot open the system file picker; paste the interpreter path instead.',
  '选择 Python 解释器': 'Choose Python interpreter',
  '使用工作目录中的虚拟环境': 'Uses the virtual environment in the workspace',
  '在线预览不执行 Python 代码；请下载桌面版配置虚拟环境。':
    'The online preview does not run Python. Download the desktop app to configure a virtual environment.',
  '当前解释器：{path}': 'Current interpreter: {path}',
  '尚未配置 Python 解释器': 'No Python interpreter configured',
  '运行目录：{dir}': 'Run directory: {dir}',
  '未设置工作目录时使用应用临时目录': 'Uses the app temp directory when no workspace is set',
  '如缺少依赖，请在虚拟环境中安装 pandas / numpy / matplotlib / seaborn。':
    'If packages are missing, install pandas / numpy / matplotlib / seaborn in the virtual environment.',
  '配置 Python 环境': 'Configure Python environment',
  '代码在 {dir} 中执行，超时 30 秒。图中标签请使用英文。':
    'Code runs in {dir} with a 30-second timeout. Use English labels in figures.',
  '未设置工作目录时代码在应用临时目录中执行，超时 30 秒。图中标签请使用英文。':
    'Without a workspace, code runs in the app temp directory with a 30-second timeout. Use English labels in figures.',
  '解释器：{name}': 'Interpreter: {name}',
  'PyPI 官方源': 'Official PyPI',
  '清华镜像': 'Tsinghua mirror',
  '阿里云镜像': 'Aliyun mirror',
  '创建虚拟环境并安装依赖': 'Create virtual environment and install packages',
  '正在安装…': 'Installing…',
  '首次安装需要几分钟，请保持窗口打开。': 'The first install may take a few minutes. Keep this window open.',
  '绘图环境已就绪': 'Plotting environment is ready',
  '安装失败': 'Installation failed',
  '请先设置工作目录，再创建虚拟环境。': 'Set a workspace before creating a virtual environment.',
  '工作目录与解释器设置': 'Workspace and interpreter settings',
  '模型返回的内容无法解析为绘图代码，请重试或换一个模型':
    'The model response could not be parsed into plotting code. Try again or switch models.',

  // uninstall
  '卸载 ScholarFlow': 'Uninstall ScholarFlow',
  '卸载…': 'Uninstall…',
  '会询问是否同时删除本机数据与 API Key；工作目录中的文件不会被删除。':
    'You will be asked whether to delete local data and API keys; files in your workspace folders are never deleted.',
  '仅桌面安装版支持一键卸载': 'One-click uninstall is only available in the installed desktop app',

  // model protocols
  '接口协议': 'API protocol',
  'OpenAI 兼容': 'OpenAI compatible',
  'Anthropic（Claude）': 'Anthropic (Claude)',
  'Anthropic Messages API，适用于 Claude 官方接口或兼容代理':
    'Anthropic Messages API for Claude or compatible gateways',
  'OpenAI 兼容的 /chat/completions 接口': 'OpenAI-compatible /chat/completions endpoint',
  '填到 /v1 即可，例如 https://api.anthropic.com/v1':
    'Include /v1, e.g. https://api.anthropic.com/v1',
  '不配置时使用本地规则引擎，结果可复现、可离线运行。填写 OpenAI 兼容或 Anthropic 接口即可切换为大模型。':
    'Without a model, ScholarFlow uses reproducible local rules and works offline. Add an OpenAI-compatible or Anthropic endpoint to switch to an LLM.',

  // differential analysis
  '差异分析': 'Differential analysis',
  '分组列': 'Group column',
  '检验方法': 'Test method',
  'Welch t 检验': "Welch's t-test",
  'Wilcoxon 秩和检验': 'Wilcoxon rank-sum test',
  '组 A': 'Group A',
  '组 B': 'Group B',
  'FDR 阈值': 'FDR threshold',
  '最小 |log2FC|': 'Min |log2FC|',
  '运行差异分析': 'Run differential analysis',
  '每组至少 2 个样本；数值列按非负处理':
    'At least 2 samples per group; numeric columns are treated as non-negative.',
  '上调': 'Up',
  '下调': 'Down',
  '不显著': 'Not significant',
  '上调 {n}': 'Up {n}',
  '下调 {n}': 'Down {n}',
  '不显著 {n}': 'NS {n}',
  '组 A {a} 例 · 组 B {b} 例': 'Group A: {a} · Group B: {b}',
  '火山图': 'Volcano plot',
  '未生成图像，可能是本机缺少 Python 或绘图库。':
    'No figure was generated. Python or the plotting libraries may be missing.',
  '下载差异表 CSV': 'Download differential CSV',
  '把火山图代码载入编辑器': 'Load volcano code into editor',
  '已把火山图代码载入编辑器，可直接运行或继续修改':
    'Volcano code loaded into the editor; run or keep editing it.',
  '已保存到工作目录': 'Saved to workspace folders',
  '特征': 'Feature',
  'p 值': 'p-value',
  '方向': 'Direction',
  '仅显示前 30 个特征，完整结果请下载 CSV。':
    'Showing the first 30 features; download the CSV for the full table.',
  '请先在左侧选择数据集': 'Select a dataset on the left first',
  '请先选择数据集': 'Select a dataset first',
  '请选择分组列与两个分组': 'Choose a grouping column and two groups',
  '该数据集没有可用的分组列，请上传包含分类列的 CSV。':
    'This dataset has no usable grouping column. Upload a CSV that includes a categorical column.',
  '差异分析完成：上调 {up} 个，下调 {down} 个':
    'Differential analysis done: {up} up, {down} down',
  '差异分析已完成，但未生成火山图':
    'Differential analysis finished, but no volcano plot was generated.',
  '{n} 类期刊图模板': '{n} journal-style chart templates',
  '火山图（差异分析）': 'Volcano plot (differential)',
  '对第一个分组列的两组做 Welch t 检验与 BH 校正，展示 log2FC 与 -log10 p，并标注显著上调/下调特征。':
    'Welch t-test with BH correction between the first two groups of the first categorical column; plots log2FC vs -log10 p and labels significant features.',
  '用示例差异结果展示火山图样式；选择带分组列的数据集后会自动替换为真实统计结果。':
    'Demo volcano plot. Choose a dataset with a grouping column to use real statistics.',

  // public preview
  '在线预览：使用本地规则引擎，数据重启后清空；不保存 API Key，Python 绘图请下载桌面版。':
    'Online preview: local rules only; data resets on restart. API keys are not stored, and Python plotting requires the desktop app.',
  '下载桌面版': 'Download desktop app',
  '在线预览不保存模型配置与 API Key；请下载桌面版使用大模型功能。':
    'The online preview does not store model profiles or API keys. Download the desktop app to use LLMs.',
  '在线预览不写入服务器文件夹；请下载桌面版设置工作目录。':
    'The online preview does not write to server folders. Download the desktop app to set a workspace.',
  '下载 SVG': 'Download SVG',
  '当前使用内置 SVG 渲染；下载桌面版可执行 Python 绘图。':
    'Rendered with the built-in SVG fallback; download the desktop app to run Python plotting.',
};
