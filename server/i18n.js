const EN = {
  // generic
  '接口不存在': 'Endpoint not found',
  '服务器内部错误': 'Internal server error',
  '请求失败': 'Request failed',

  // learn
  '材料不存在': 'Material not found',
  '卡片不存在': 'Card not found',
  '缺少 PDF 文件内容': 'Missing PDF content',
  '缺少文件内容': 'Missing file content',
  '缺少网址': 'Missing URL',
  '有效文本过短（少于 60 字），请检查文件是否为扫描版 PDF，或换用可复制文字的 PDF / 直接粘贴文本。':
    'Extracted text is too short (under 60 characters). Check whether the PDF is a scan, or use a text-based PDF or paste the text directly.',
  '有效文本过短（少于 60 字），请检查文件是否为空、只包含图片，或换用可复制文字的文档。':
    'Extracted text is too short (under 60 characters). Check whether the file is empty or image-only, or use a document with selectable text.',
  '先用 20 字以上复述一遍你的理解': 'Explain it in your own words first (at least 20 characters).',
  '未知的分析类型': 'Unknown analysis type',

  // ideate
  '问题不存在': 'Question not found',
  '请先描述你观察到的现象': 'Describe what you observed first',

  // design
  '方案不存在': 'Protocol not found',
  '请先添加至少一个模型配置': 'Add at least one model profile first',

  // analyze
  '数据集不存在': 'Dataset not found',
  '缺少 CSV 内容': 'Missing CSV content',
  'CSV 过大（上限 6MB）': 'CSV is too large (limit 6 MB)',
  '数据行数超过 20000，建议先在本地抽样': 'More than 20,000 rows. Sample the data locally first.',
  '代码为空': 'Code is empty',
  '代码过长': 'Code is too long',
  '当前服务器未安装 Rscript，无法执行 R 代码。代码已保存，可复制到本地 RStudio 运行；或切换为 Python 直接运行。':
    'Rscript is not installed. The R code is saved — copy it to a local RStudio session, or switch to Python.',
  '未检测到 Python 3。请先安装 Python 3（安装时勾选 Add Python to PATH），再重新运行绘图。':
    'Python 3 was not found. Install Python 3 (tick "Add Python to PATH") and run the plot again.',
  '无法连接文献数据库，请检查网络后重试': 'Cannot reach the literature database. Check your network and retry.',
  '请选择有效的分组列': 'Choose a valid grouping column',
  '请选择两个存在的分组': 'Choose two existing groups',
  '组 A 与组 B 不能相同': 'Group A and Group B must be different',
  '每个分组至少需要 2 个样本': 'Each group needs at least 2 samples',
  '没有可分析的连续变量': 'No numeric feature available for analysis',
  '两组数据不足，无法计算差异（每个特征每个组至少需要 2 个有效值）':
    'Not enough data for a differential test (each feature needs at least 2 valid values per group).',
  '分组列不存在': 'Grouping column not found',
  '请选择两个不同的分组': 'Choose two different groups',
  '在线预览不执行 Python 代码；差异分析与火山图仍可使用，完整绘图请下载桌面版。':
    'The online preview does not run Python code. Differential analysis and volcano plots still work; download the desktop app for full plotting.',
  '在线预览不保存模型配置与 API Key；请下载桌面版使用大模型功能。':
    'The online preview does not store model profiles or API keys. Download the desktop app to use LLMs.',
  '在线预览不写入服务器文件夹；请下载桌面版设置工作目录。':
    'The online preview does not write to server folders. Download the desktop app to set a workspace.',
  '在线预览不执行 Python；请下载桌面版配置虚拟环境。':
    'The online preview does not run Python. Download the desktop app to configure a virtual environment.',
  'Python 解释器必须是绝对路径': 'The Python interpreter path must be absolute.',
  '所选文件夹不是可识别的虚拟环境（缺少 Scripts/python.exe 或 bin/python）':
    'The selected folder is not a recognizable virtual environment (missing Scripts/python.exe or bin/python).',
  'Python 解释器路径不是文件': 'The Python interpreter path is not a file.',
  'Python 解释器路径不存在，请先创建虚拟环境或检查路径':
    'The Python interpreter path does not exist. Create a virtual environment or check the path.',
  '请先设置工作目录': 'Set a workspace first.',
  '未找到系统 Python 3，请先安装 Python 并确保 python 或 python3 可在终端运行':
    'No system Python 3 found. Install Python and make sure python or python3 is available in the terminal.',
  '一次最多安装 40 个包': 'At most 40 packages can be installed at once.',
  'pip 镜像地址必须以 http:// 或 https:// 开头':
    'The pip mirror URL must start with http:// or https://.',
  '虚拟环境创建完成，但未找到 Python 解释器':
    'The virtual environment was created but no Python interpreter was found.',
  '安装任务不存在或已过期': 'The installation job does not exist or has expired.',
  '模型返回的内容无法解析为绘图代码，请重试或换一个模型':
    'The model response could not be parsed into plotting code. Try again or switch models.',

  // write
  '草稿不存在': 'Draft not found',
  '请填写领域名称': 'Enter a field name',
  '草稿至少需要 30 字才能做特征分析': 'Draft needs at least 30 characters for analysis.',
  '语料过短（少于 120 字），无法提取写作特征': 'Corpus is too short (under 120 characters) to extract writing features.',
  '所选领域暂无对照语料，请先添加论文语料': 'No corpus in this field yet. Add paper samples first.',
  '暂无语料，无法生成写作特征模板': 'No corpus yet, cannot build a writing template.',
  '未知的写作技能': 'Unknown writing skill',
  '至少粘贴 60 字，才能做语体改写': 'Paste at least 60 characters to rewrite.',
  '单次改写上限 12000 字，请分段处理': 'Rewrite limit is 12,000 characters per request. Split the text.',
  '该技能需要大模型：请先在左下角「模型设置」中配置模型，并为「论文写作」选择模型':
    'This skill needs an LLM. Configure a model under "Model settings" and assign it to Academic Writing.',

  // models
  '模型配置不存在': 'Model profile not found',
  '请填写配置名称': 'Profile name is required',
  '请填写模型名称': 'Model name is required',
  'Base URL 需要以 http:// 或 https:// 开头': 'Base URL must start with http:// or https://',
  '请填写源词与译词': 'Source term and translation are required',
  '术语过长，请保持单词或短语': 'Term is too long. Keep it to a word or short phrase.',

  // translate
  '单次翻译上限 8000 字，请分段处理': 'Translation limit is 8,000 characters per request. Split the text.',
  '请先输入要翻译的文本': 'Enter text to translate',
  '大模型翻译需要先在「模型设置」中配置模型，并为论文写作选择模型':
    'LLM translation needs a configured model assigned to Academic Writing.',

  // workspace
  '工作目录必须是绝对路径': 'Workspace root must be an absolute path',
  '尚未设置工作目录，请先在「工作目录」中选择文件夹':
    'No workspace folder yet. Choose one under "Workspace folders" first.',
  '未知模块': 'Unknown module',
  '缺少文件名': 'Missing file name',
  '文件内容为空或超过 5MB': 'File content is empty or larger than 5 MB',

  // ai status
  '分模块自定义模型': 'Per-module custom models',
  '统一自定义模型': 'Single custom model',
  '环境变量模型': 'Environment model',
  '本地规则引擎': 'Local rule engine',
  '已配置 {n} 个模型，各模块按设置调用。': '{n} model profiles configured; each module follows your mapping.',
  '全部模块使用「{name}」的 {model}。': 'All modules use {model} from "{name}".',
  '已通过环境变量连接 {model}；在「模型设置」中可改为可视化配置。':
    'Connected to {model} via environment variables. You can switch to visual configuration in Model settings.',
  '尚未配置模型，当前使用本地规则引擎（关键词抽取 + 结构化模板），可离线运行。':
    'No model configured. Using the local rule engine (keyword extraction + structured templates), which runs offline.',
};

function interpolate(text, vars) {
  if (!vars) return text;
  return String(text).replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match));
}

export function t(lang, zh, vars) {
  const text = lang === 'en' && Object.prototype.hasOwnProperty.call(EN, zh) ? EN[zh] : zh;
  return interpolate(text, vars);
}

export function translateError(lang, message) {
  if (lang !== 'en') return message;
  return Object.prototype.hasOwnProperty.call(EN, message) ? EN[message] : message;
}

export function langOf(req) {
  return req.get('X-Lang') === 'en' ? 'en' : 'zh';
}
