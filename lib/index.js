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
 * form; `fetch` and `searchTimeoutMs` are shared by both presets. The fields
 * are `.volatile()`, so a settings change reaches the running component through
 * `loader/volatile-update` and the presets are re-registered without a Host
 * restart. The source composition is read from the live Loader tree at
 * startup, so a DSH update that changes `minimal` flows into both presets on
 * the next Host start or profile recomposition.
 */

import z from '@deepseek-ai/schemastery'

import {
  loadMinimalPlugins,
  readConfig,
  withFileSearchTool,
  withFilesystemTools,
  withWebTool,
} from './core.js'

export const name = 'dsh-better-minimal-preset'
export const inject = ['loader', 'agentPresets']

export const Config = z.object({
  web: z.boolean().default(true).description('注册「极简 + 联网搜索」预设（web_search、web_fetch）').volatile(),
  plus: z.boolean().default(true).description('注册「不极简的极简模式」预设（文件工具与联网工具）').volatile(),
  fetch: z.boolean().default(true).description('两个预设是否提供 web_fetch；关闭后只保留 web_search').volatile(),
  searchTimeoutMs: z.number().min(1).default(60000).description('web_search 的超时时间（毫秒）').volatile(),
})

function webPreset(minimal, options) {
  return {
    id: 'better-minimal-web',
    name: '极简 + 联网搜索',
    description: options.fetch
      ? '极简模式的组合，额外提供 web_search 与 web_fetch 联网能力。'
      : '极简模式的组合，额外提供 web_search 联网能力。',
    order: 6,
    plugins: withWebTool(minimal, options),
  }
}

function plusPreset(minimal, options) {
  return {
    id: 'better-minimal-plus',
    name: '不极简的极简模式',
    description: options.fetch
      ? '极简模式的骨架，加上 read、write、edit、apply_patch、glob、grep 文件工具，以及 web_search 与 web_fetch 联网能力。'
      : '极简模式的骨架，加上 read、write、edit、apply_patch、glob、grep 文件工具，以及 web_search 联网能力。',
    order: 8,
    plugins: withWebTool(withFileSearchTool(withFilesystemTools(minimal)), options),
  }
}

function report(ctx, error) {
  ctx.logger?.warn?.(error)
}

export async function apply(ctx, config = {}) {
  const active = new Map()
  let applied
  let chain = Promise.resolve()

  const disposeAll = () => {
    for (const dispose of active.values()) {
      try { dispose() } catch (error) { report(ctx, error) }
    }
    active.clear()
  }

  async function reconcile() {
    const options = readConfig(config)
    const signature = JSON.stringify(options)
    if (signature === applied) return

    const definitions = []
    if (options.web || options.plus) {
      const minimal = loadMinimalPlugins(ctx)
      if (options.web) definitions.push(webPreset(minimal, options))
      if (options.plus) definitions.push(plusPreset(minimal, options))
    }

    disposeAll()
    for (const definition of definitions) {
      const dispose = await ctx.agentPresets.register(definition)
      active.set(definition.id, dispose)
    }
    applied = signature
  }

  const enqueue = () => {
    const run = chain.then(reconcile, reconcile)
    chain = run.catch(() => {})
    return run
  }

  ctx.effect(() => disposeAll, 'dsh-better-minimal-preset.presets')
  ctx.on('loader/volatile-update', () => {
    void enqueue().catch((error) => { report(ctx, error) })
  })
  await enqueue()
}
