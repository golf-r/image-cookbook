/**
 * Minimal i18n helper. The project ships with `svelte-i18n` in deps but
 * hasn't been wired in — for the new SinglePromptPanel / Showcase strings
 * we add a tiny, typed, zero-dep lookup so both zh-CN and en-US land in the
 * same file. Consumers call `t('singlePrompt.btn.idle')` and get a string.
 *
 * Falls back to zh-CN when a key is missing in en-US, and to the key itself
 * when missing in zh-CN (which should never happen — keep the dict complete).
 */

export type Locale = 'zh-CN' | 'en-US';

const dict: Record<Locale, Record<string, string>> = {
  'zh-CN': {
    // single prompt panel
    'singlePrompt.placeholder': '上传参考图，输入文字，描述你想象中的图片…',
    'singlePrompt.btn.idle': '生成',
    'singlePrompt.btn.submitting': '提交中…',
    'singlePrompt.btn.success': '已提交',
    'singlePrompt.btn.error': '重试',
    'singlePrompt.hint.shortcut': '⌘/Ctrl + Enter 快速提交 · 输出到',
    'singlePrompt.toast.success': '已提交',
    'singlePrompt.history.empty': '暂无历史提示词',
    'singlePrompt.charCount.over': '已超出建议长度',
    'singlePrompt.modelPicker.openSettings': '前往设置填密钥',
    'singlePrompt.modelPicker.missingKeyHint': '密钥未配置',

    // single-prompt CTA disabled-reason chip — `reason` is substituted at call site
    'singlePrompt.btn.disabled': '请先{reason}',
    'singlePrompt.btn.reason.noPrompt': '输入提示词',
    'singlePrompt.btn.reason.noModel': '选择模型',
    'singlePrompt.btn.reason.noApiKey': '配置 API Key',
    'singlePrompt.btn.reason.rateLimited': '稍后重试',

    'singlePrompt.error.network.title': '网络异常',
    'singlePrompt.error.network.desc': '无法连接服务端，请检查网络后重试',
    'singlePrompt.error.auth.title': '鉴权失败',
    'singlePrompt.error.auth.desc': 'API Key 无效或已过期，请在设置中更新',
    'singlePrompt.error.validation.title': '参数错误',
    'singlePrompt.error.validation.desc': '提交内容不被服务端接受，请修改后重试',
    'singlePrompt.error.backend.title': '服务端错误',
    'singlePrompt.error.backend.desc': '服务端暂时不可用，请稍后重试',
    'singlePrompt.error.unknown.title': '未知错误',
    'singlePrompt.error.unknown.desc': '发生意外，请稍后重试',

    // template showcase
    'showcase.title': '提示词样片',
    'showcase.reuse': '重做',
    'showcase.copy': '复制 prompt',
    'showcase.copySuccess': '已复制',
    'showcase.copyFail': '复制失败',
    'showcase.noPreview': '暂无样片',
    'showcase.generateNow': '点此生成',
    'showcase.usePrompt': '使用此 prompt',

    // primary CTA — GenerateButton
    'generate.idle': '开始生成',
    'generate.running': '生成中',
    'generate.itemCount': '条',
    'generate.goGallery': '查看画廊',
    'generate.cancelHint': '可在底部状态条取消',

    // batch CTA disabled-reason chip — `reason` is substituted at call site
    'generate.disabled': '请先{reason}',
    'generate.disabled.reason.noPrompts': '上传 prompts.json',
    'generate.disabled.reason.noApiKey': '配置 API Key',

    // status bar
    'status.idle': '就绪',
    'status.running': '正在生成',
    'status.paused': '已暂停',
    'status.completed': '已完成',
    'status.failed': '生成失败',
    'status.eta': '剩余',
    'status.cancel': '取消',
    'status.retry': '重试',
    'status.viewGallery': '查看结果',

    // header bar — mini progress + provider chip + kbd hint
    'header.progress.label.running': '正在生成',
    'header.progress.label.completed': '已完成',
    'header.progress.label.failed': '生成失败',
    'header.progress.label.paused': '已暂停',
    'header.progress.unit': '项',
    'header.provider.aria.keySet': '已配置',
    'header.provider.aria.keyMissing': '未配置密钥，点击打开设置',
    'header.kbdHint': '1 / 2 切换视图',

    // hero
    'hero.titleA': '让你的灵感',
    'hero.titleB': '变成精彩画作',
    'hero.sub': '一段 prompt 立刻出图，或切换到「批量」上传 prompts.json 一次性生成多张',
    'hero.batch.titleA': '批量生成工作台',
    'hero.batch.sub': '上传 prompts.json 一次性生成多张图，实时追踪每条 prompt 的进度',
    'hero.chip.portrait': '人像',
    'hero.chip.scene': '场景',
    'hero.chip.product': '商品',
    'hero.chip.style': '风格',
    'hero.chip.abstract': '抽象',
    'hero.quickStart': '快速开始',

    // config section (single mode, flattened above the prompt card)
    'config.section.title': '配置区',

    // P2-5: SettingsDialog
    'settings.title': '设置 · 模型密钥与端点',
    'settings.desc': '为每个模型分别填写端点与密钥。切换模型时使用对应的那一组；未填的密钥会自动回退到 openai-compatible 的密钥。',
    'settings.currentModel': '当前模型',
    'settings.modelUnset': '未选择',
    'settings.inUse': '当前在用',
    'settings.status.ready': '已就绪',
    'settings.status.missingKey': '缺密钥',
    'settings.status.missingEndpoint': '缺端点',
    'settings.endpointLabel': 'API 端点',
    'settings.endpointAria': '{label} API 端点',
    'settings.apiKeyLabel': 'API 密钥',
    'settings.apiKeyAria': '{label} API 密钥',
    'settings.hideKeyAria': '隐藏 {label} 密钥',
    'settings.showKeyAria': '显示 {label} 密钥',
    'settings.hideKeyTitle': '隐藏密钥',
    'settings.showKeyTitle': '显示密钥',
    'settings.footer': '仅存于本机 localStorage · 不随网络外发',
    'settings.reset': '恢复默认',
    'settings.cancel': '取消',
    'settings.done': '完成',

    // P2-5: TemplateShowcase
    'showcase.loadFail': '加载模板失败',
    'showcase.subtitle': '选择带样片的提示词，一键填入上方输入框；无样片模板可直接生成',
    'showcase.count': '{n} 个',
    'showcase.loading': '加载中…',
    'showcase.empty': '还没有任何模板。在 {path} 里加一些吧。',
    'showcase.empty.before': '还没有任何模板。在 ',
    'showcase.empty.after': ' 里加一些吧。',
    'showcase.categoryAria': '{category}，{n} 个模板',
    'showcase.scrollLeft': '向左滚动',
    'showcase.scrollRight': '向右滚动',
    'showcase.rowAria': '{category} 模板横向列表',
    'showcase.previewAria': '查看 {title} 样片',
    'showcase.generateAria': '用 {title} 生成',
    'showcase.useAria': '使用 {title} 提示词',
    'showcase.reuseAria': '复用提示词：{title}',
    'showcase.copyAria': '复制提示词：{title} 到剪贴板',
  },
  'en-US': {
    'singlePrompt.placeholder': 'Upload a reference, type your idea…',
    'singlePrompt.btn.idle': 'Generate',
    'singlePrompt.btn.submitting': 'Submitting…',
    'singlePrompt.btn.success': 'Submitted',
    'singlePrompt.btn.error': 'Retry',
    'singlePrompt.hint.shortcut': '⌘/Ctrl + Enter to submit · output to',
    'singlePrompt.toast.success': 'Submitted',
    'singlePrompt.history.empty': 'No recent prompts',
    'singlePrompt.charCount.over': 'Over recommended length',
    'singlePrompt.modelPicker.openSettings': 'Open settings to add a key',
    'singlePrompt.modelPicker.missingKeyHint': 'No API key',

    // single-prompt CTA disabled-reason chip — `reason` is substituted at call site
    'singlePrompt.btn.disabled': 'Please {reason} first',
    'singlePrompt.btn.reason.noPrompt': 'type a prompt',
    'singlePrompt.btn.reason.noModel': 'select a model',
    'singlePrompt.btn.reason.noApiKey': 'configure API key',
    'singlePrompt.btn.reason.rateLimited': 'retry later',

    'singlePrompt.error.network.title': 'Network error',
    'singlePrompt.error.network.desc': 'Could not reach the server. Please retry.',
    'singlePrompt.error.auth.title': 'Authentication failed',
    'singlePrompt.error.auth.desc': 'API key is invalid or expired. Update in Settings.',
    'singlePrompt.error.validation.title': 'Invalid request',
    'singlePrompt.error.validation.desc': 'The server rejected the request. Adjust and retry.',
    'singlePrompt.error.backend.title': 'Server error',
    'singlePrompt.error.backend.desc': 'The server is temporarily unavailable.',
    'singlePrompt.error.unknown.title': 'Unknown error',
    'singlePrompt.error.unknown.desc': 'Something went wrong. Please retry.',

    'showcase.title': 'Prompt samples',
    'showcase.reuse': 'Redo',
    'showcase.copy': 'Copy prompt',
    'showcase.copySuccess': 'Copied',
    'showcase.copyFail': 'Copy failed',
    'showcase.noPreview': 'No preview',
    'showcase.generateNow': 'Generate now',
    'showcase.usePrompt': 'Use this prompt',

    // primary CTA — GenerateButton
    'generate.idle': 'Generate',
    'generate.running': 'Generating',
    'generate.itemCount': 'items',
    'generate.goGallery': 'Open gallery',
    'generate.cancelHint': 'Cancel from the status bar',

    // batch CTA disabled-reason chip — `reason` is substituted at call site
    'generate.disabled': 'Please {reason} first',
    'generate.disabled.reason.noPrompts': 'upload prompts.json',
    'generate.disabled.reason.noApiKey': 'configure API key',

    // status bar
    'status.idle': 'Ready',
    'status.running': 'Generating',
    'status.paused': 'Paused',
    'status.completed': 'Done',
    'status.failed': 'Failed',
    'status.eta': 'ETA',
    'status.cancel': 'Cancel',
    'status.retry': 'Retry',
    'status.viewGallery': 'View results',

    // header bar — mini progress + provider chip + kbd hint
    'header.progress.label.running': 'Generating',
    'header.progress.label.completed': 'Done',
    'header.progress.label.failed': 'Failed',
    'header.progress.label.paused': 'Paused',
    'header.progress.unit': 'items',
    'header.provider.aria.keySet': 'Configured',
    'header.provider.aria.keyMissing': 'No API key. Click to open settings.',
    'header.kbdHint': '1 / 2 switch view',

    // hero
    'hero.titleA': 'Turn your ideas into',
    'hero.titleB': 'stunning artwork',
    'hero.sub': 'Type a prompt and generate in seconds — or switch to batch mode and process prompts.json in one go.',
    'hero.batch.titleA': 'Batch generation studio',
    'hero.batch.sub': 'Upload prompts.json to render many images at once, with per-prompt progress.',
    'hero.chip.portrait': 'Portrait',
    'hero.chip.scene': 'Scene',
    'hero.chip.product': 'Product',
    'hero.chip.style': 'Style',
    'hero.chip.abstract': 'Abstract',
    'hero.quickStart': 'Quick start',

    // config section (single mode, flattened above the prompt card)
    'config.section.title': 'Configuration',

    // P2-5: SettingsDialog
    'settings.title': 'Settings · Model keys & endpoints',
    'settings.desc': 'Provide an endpoint and API key for each model. Switching models uses the matching pair; an unset key automatically falls back to the openai-compatible key.',
    'settings.currentModel': 'Current model',
    'settings.modelUnset': 'Not selected',
    'settings.inUse': 'In use',
    'settings.status.ready': 'Ready',
    'settings.status.missingKey': 'Missing key',
    'settings.status.missingEndpoint': 'Missing endpoint',
    'settings.endpointLabel': 'API endpoint',
    'settings.endpointAria': '{label} API endpoint',
    'settings.apiKeyLabel': 'API key',
    'settings.apiKeyAria': '{label} API key',
    'settings.hideKeyAria': 'Hide {label} key',
    'settings.showKeyAria': 'Show {label} key',
    'settings.hideKeyTitle': 'Hide key',
    'settings.showKeyTitle': 'Show key',
    'settings.footer': 'Stored in local browser storage only · never sent over the network',
    'settings.reset': 'Restore defaults',
    'settings.cancel': 'Cancel',
    'settings.done': 'Done',

    // P2-5: TemplateShowcase
    'showcase.loadFail': 'Failed to load templates',
    'showcase.subtitle': 'Pick a sample prompt to fill the input above; templates without previews can be generated directly.',
    'showcase.count': '{n} templates',
    'showcase.loading': 'Loading…',
    'showcase.empty': 'No templates yet. Add some under {path}.',
    'showcase.empty.before': 'No templates yet. Under ',
    'showcase.empty.after': '.',
    'showcase.categoryAria': '{category}, {n} templates',
    'showcase.scrollLeft': 'Scroll left',
    'showcase.scrollRight': 'Scroll right',
    'showcase.rowAria': '{category} templates, horizontal list',
    'showcase.previewAria': 'Preview {title}',
    'showcase.generateAria': 'Generate with {title}',
    'showcase.useAria': 'Use prompt {title}',
    'showcase.reuseAria': 'Reuse prompt: {title}',
    'showcase.copyAria': 'Copy prompt: {title} to clipboard',
  },
};

let current: Locale = $state('zh-CN');

export function setLocale(next: Locale) { current = next; }
export function getLocale(): Locale { return current; }

/**
 * Look up a translation. Missing keys return the key itself so the UI
 * shows the dotted path in development instead of an empty string.
 *
 * `vars` is an optional placeholder map for templates that use `{name}`
 * syntax. Missing placeholders are left as-is so a missing `vars` entry
 * is visible in the UI rather than silently swallowed.
 *
 * Example:
 *   t('singlePrompt.btn.disabled', undefined, { reason: t('singlePrompt.btn.reason.noPrompt') })
 *   // zh-CN: "请先输入提示词"
 *   // en-US: "Please type a prompt first"
 */
export function t(key: string, locale?: Locale, vars?: Record<string, string>): string {
  const loc = locale ?? current;
  const en = dict['en-US'][key];
  const zh = dict['zh-CN'][key];
  let raw: string;
  if (loc === 'en-US') raw = en ?? zh ?? key;
  else raw = zh ?? en ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? vars[name]! : m));
}