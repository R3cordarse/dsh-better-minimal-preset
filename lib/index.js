/**
 * dsh-better-minimal-preset
 *
 * Single component that registers two presets on top of the DSH-shipped
 * `minimal` composition:
 *
 * - `better-minimal-web`: minimal + `web_search` / `web_fetch`
 * - `better-minimal-plus`: minimal + filesystem tools + `web_search` / `web_fetch`
 *
 * `web` and `plus` switch each preset on or off in the component's settings
 * form; `fetch` and `searchTimeoutMs` are shared by both presets. The source
 * composition is read from the live Loader tree at startup, so a DSH update
 * that changes `minimal` flows into both presets on the next Host start or
 * profile recomposition.
 */

import z from '@deepseek-ai/schemastery'

import {
  loadMinimalPlugins,
  readConfig,
  registerPreset,
  withFileSearchTool,
  withFilesystemTools,
  withWebTool,
} from './core.js'

export const name = 'dsh-better-minimal-preset'
export const inject = ['loader', 'agentPresets']

export const Config = z.object({
  web: z.boolean().default(true).description('注册「极简 + 联网搜索」预设（web_search、web_fetch）'),
  plus: z.boolean().default(true).description('注册「不极简的极简模式」预设（文件工具与联网工具）'),
  fetch: z.boolean().default(true).description('两个预设是否提供 web_fetch；关闭后只保留 web_search'),
  searchTimeoutMs: z.number().min(1).default(60000).description('web_search 的超时时间（毫秒）'),
})

export async function apply(ctx, config = {}) {
  const options = readConfig(config)
  if (!options.web && !options.plus) return

  const minimal = loadMinimalPlugins(ctx)

  if (options.web) {
    await registerPreset(ctx, {
      id: 'better-minimal-web',
      name: '极简 + 联网搜索',
      description: options.fetch
        ? '极简模式的组合，额外提供 web_search 与 web_fetch 联网能力。'
        : '极简模式的组合，额外提供 web_search 联网能力。',
      order: 6,
      plugins: withWebTool(minimal, options),
    }, 'dsh-better-minimal-preset.web-registration')
  }

  if (options.plus) {
    await registerPreset(ctx, {
      id: 'better-minimal-plus',
      name: '不极简的极简模式',
      description: options.fetch
        ? '极简模式的骨架，加上 read、write、edit、apply_patch、glob、grep 文件工具，以及 web_search 与 web_fetch 联网能力。'
        : '极简模式的骨架，加上 read、write、edit、apply_patch、glob、grep 文件工具，以及 web_search 联网能力。',
      order: 8,
      plugins: withWebTool(withFileSearchTool(withFilesystemTools(minimal)), options),
    }, 'dsh-better-minimal-preset.plus-registration')
  }
}
