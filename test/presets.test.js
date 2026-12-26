import assert from 'node:assert/strict'
import { test } from 'node:test'

import * as component from '../lib/index.js'
import { DEFAULT_SEARCH_TIMEOUT_MS, readConfig } from '../lib/core.js'

const PERSONA = '@deepseek-ai/dsh-persona'
const TOOL_FS = '@deepseek-ai/dsh-tool-fs'
const TOOL_FS_SEARCH = '@deepseek-ai/dsh-tool-fs-search'
const TOOL_WEB = '@deepseek-ai/dsh-tool-web'

/** A representative copy of the shipped minimal composition. */
function minimalPlugins() {
  return [
    {
      id: 'persona',
      name: PERSONA,
      config: { prefix: 'You are a helpful software engineer assistant.', complete: true, includeRuntimeContext: false },
    },
    {
      id: 'tool-fs',
      name: TOOL_FS,
      config: { read: false, readImage: true, write: false, edit: false },
    },
    {
      id: 'compaction',
      name: 'cordis:group',
      group: true,
      isolate: { compaction: true },
      config: [
        { id: 'compaction-basic', name: '@deepseek-ai/dsh-compaction-basic' },
        { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' },
      ],
    },
    {
      id: 'persistent-shell',
      name: 'cordis:group',
      group: true,
      isolate: { terminals: true },
      config: [
        { id: 'pty', name: '@deepseek-ai/dsh-terminal' },
        { id: 'terminal-bash', name: '@deepseek-ai/dsh-terminal-bash', config: { timeoutMs: 300000 } },
        { id: 'persistent-bash', name: '@deepseek-ai/dsh-tool-bash-persistent', config: { timeoutMs: 300000 } },
      ],
    },
  ]
}

function createHost(plugins = minimalPlugins()) {
  const source = { id: 'minimal', order: 4, plugins }
  const registrations = []
  const disposed = []
  const effects = []
  const listeners = new Map()
  const ctx = {
    loader: { entries: () => [{ options: { name: '@deepseek-ai/dsh-agent-preset', config: source } }] },
    agentPresets: {
      register: async definition => {
        registrations.push(definition)
        return () => { disposed.push(definition.id) }
      },
    },
    effect: (fn, label) => {
      effects.push({ fn, label })
    },
    on: (event, listener) => {
      const list = listeners.get(event) ?? []
      list.push(listener)
      listeners.set(event, list)
      return () => {}
    },
    logger: { warn: () => {} },
  }
  const emit = (event, ...args) => {
    for (const listener of listeners.get(event) ?? []) listener(...args)
  }
  return { ctx, registrations, disposed, effects, source, emit }
}

function namesOf(plugins) {
  return plugins.map(row => row.name)
}

function rowsNamed(plugins, name) {
  return plugins.filter(row => row && row.name === name)
}

function volatile(value) {
  return { value, get() { return this.value } }
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0))

test('component metadata and config defaults', () => {
  assert.equal(component.name, 'dsh-better-minimal-preset')
  assert.deepEqual(component.inject, ['loader', 'agentPresets'])
  assert.equal(typeof component.Config, 'function')
  assert.deepEqual(readConfig(component.Config({})), {
    web: true,
    plus: true,
    fetch: true,
    searchTimeoutMs: 60000,
  })
})

test('default config registers both presets from one minimal snapshot', async () => {
  const { ctx, registrations, effects, source } = createHost()
  const before = structuredClone(source)

  await component.apply(ctx, {})

  assert.deepEqual(registrations.map(preset => preset.id), ['better-minimal-web', 'better-minimal-plus'])
  assert.deepEqual(effects.map(effect => effect.label), ['dsh-better-minimal-preset.presets'])

  const [webPreset, plusPreset] = registrations
  assert.equal(webPreset.name, '极简 + 联网搜索')
  assert.equal(webPreset.order, 6)
  assert.match(webPreset.description, /web_search/)
  assert.match(webPreset.description, /web_fetch/)
  assert.deepEqual(namesOf(webPreset.plugins), [PERSONA, TOOL_FS, TOOL_WEB, 'cordis:group', 'cordis:group'])

  assert.equal(plusPreset.name, '不极简的极简模式')
  assert.equal(plusPreset.order, 8)
  for (const tool of ['read', 'write', 'edit', 'apply_patch', 'glob', 'grep', 'web_search', 'web_fetch']) {
    assert.match(plusPreset.description, new RegExp(tool))
  }
  assert.deepEqual(namesOf(plusPreset.plugins), [
    PERSONA,
    TOOL_FS,
    TOOL_FS_SEARCH,
    TOOL_WEB,
    'cordis:group',
    'cordis:group',
  ])

  // The shipped filesystem row stays as-is in the web preset and is enabled in place
  // in the plus preset; the source declaration is untouched.
  assert.deepEqual(rowsNamed(webPreset.plugins, TOOL_FS)[0].config, {
    read: false,
    readImage: true,
    write: false,
    edit: false,
  })
  assert.equal(rowsNamed(webPreset.plugins, TOOL_FS_SEARCH).length, 0)
  const fsRow = rowsNamed(plusPreset.plugins, TOOL_FS)[0]
  assert.deepEqual(fsRow, {
    id: 'tool-fs',
    name: TOOL_FS,
    config: { read: true, readImage: true, write: true, edit: true },
  })
  assert.equal('applyPatch' in fsRow.config, false)
  assert.deepEqual(source, before)
})

test('fetch and searchTimeoutMs are shared by both presets', async () => {
  const { ctx, registrations } = createHost()
  await component.apply(ctx, { fetch: false, searchTimeoutMs: 1234 })

  for (const preset of registrations) {
    assert.doesNotMatch(preset.description, /web_fetch/)
    assert.match(preset.description, /web_search 联网能力/)
    assert.deepEqual(rowsNamed(preset.plugins, TOOL_WEB)[0].config, {
      fetch: false,
      searchTimeoutMs: 1234,
    })
  }
})

test('web and plus switches register each preset independently', async () => {
  const webOnly = createHost()
  await component.apply(webOnly.ctx, { web: true, plus: false })
  assert.deepEqual(webOnly.registrations.map(preset => preset.id), ['better-minimal-web'])

  const plusOnly = createHost()
  await component.apply(plusOnly.ctx, { web: false, plus: true })
  assert.deepEqual(plusOnly.registrations.map(preset => preset.id), ['better-minimal-plus'])
})

test('both switches off register nothing and do not read the minimal declaration', async () => {
  const { ctx, registrations } = createHost()
  ctx.loader.entries = () => {
    throw new Error('should not be read when both presets are off')
  }

  await component.apply(ctx, { web: false, plus: false })

  assert.equal(registrations.length, 0)
})

test('volatile config changes re-register presets without a restart', async () => {
  const web = volatile(true)
  const plus = volatile(true)
  const fetch = volatile(true)
  const searchTimeoutMs = volatile(60000)
  const host = createHost()

  await component.apply(host.ctx, { web, plus, fetch, searchTimeoutMs })
  assert.deepEqual(host.registrations.map(preset => preset.id), ['better-minimal-web', 'better-minimal-plus'])

  // Turn the web preset off: both old presets are disposed, only plus is registered again.
  web.value = false
  host.emit('loader/volatile-update', [['web']])
  await tick()
  assert.deepEqual(host.disposed, ['better-minimal-web', 'better-minimal-plus'])
  assert.deepEqual(host.registrations.slice(2).map(preset => preset.id), ['better-minimal-plus'])

  // A shared tool option change rebuilds the remaining preset with the new options.
  fetch.value = false
  host.emit('loader/volatile-update', [['fetch']])
  await tick()
  const latest = host.registrations.at(-1)
  assert.equal(latest.id, 'better-minimal-plus')
  assert.doesNotMatch(latest.description, /web_fetch/)
  assert.deepEqual(rowsNamed(latest.plugins, TOOL_WEB)[0].config, { fetch: false, searchTimeoutMs: 60000 })

  // Fiber cleanup disposes the preset that is still active.
  const cleanup = host.effects.find(effect => effect.label === 'dsh-better-minimal-preset.presets').fn()
  cleanup()
  assert.equal(host.disposed.at(-1), 'better-minimal-plus')
})

test('rows already present in the source composition are reused, not duplicated', async () => {
  const plugins = minimalPlugins()
  plugins.splice(2, 0,
    { id: 'tool-fs-search', name: TOOL_FS_SEARCH, config: { sampleOverCapGlobResults: true } },
    { id: 'tool-web', name: TOOL_WEB, config: { fetch: false, searchTimeoutMs: 1234 } },
  )
  const { ctx, registrations } = createHost(plugins)

  await component.apply(ctx, { fetch: true })

  const [webPreset, plusPreset] = registrations
  for (const preset of [webPreset, plusPreset]) {
    assert.equal(rowsNamed(preset.plugins, TOOL_FS_SEARCH).length, 1)
    assert.equal(rowsNamed(preset.plugins, TOOL_WEB).length, 1)
  }
  // The source rows are kept verbatim when reused.
  assert.deepEqual(rowsNamed(plusPreset.plugins, TOOL_FS_SEARCH)[0].config, { sampleOverCapGlobResults: true })
  assert.deepEqual(rowsNamed(plusPreset.plugins, TOOL_WEB)[0].config, { fetch: false, searchTimeoutMs: 1234 })
})

test('a plus preset appends a complete tool-fs row when the source composition has none', async () => {
  const plugins = minimalPlugins().filter(row => row.name !== TOOL_FS)
  const { ctx, registrations } = createHost(plugins)
  await component.apply(ctx, {})

  const plusPreset = registrations.find(preset => preset.id === 'better-minimal-plus')
  assert.deepEqual(namesOf(plusPreset.plugins), [
    PERSONA,
    'cordis:group',
    'cordis:group',
    TOOL_FS,
    TOOL_FS_SEARCH,
    TOOL_WEB,
  ])
  assert.deepEqual(rowsNamed(plusPreset.plugins, TOOL_FS)[0], {
    id: 'tool-fs',
    name: TOOL_FS,
    config: { read: true, readImage: true, write: true, edit: true },
  })
})

test('a missing minimal declaration fails the component when a preset is enabled', async () => {
  const ctx = {
    loader: { entries: () => [] },
    agentPresets: { register: async () => () => {} },
    effect: () => {},
    on: () => () => {},
    logger: { warn: () => {} },
  }
  const expected = /dsh-better-minimal-preset: cannot find the shipped "minimal" preset declaration in the Loader tree/
  await assert.rejects(() => component.apply(ctx, {}), expected)
})

test('readConfig unwraps volatile references and falls back to defaults', () => {
  assert.deepEqual(readConfig({}), {
    web: true,
    plus: true,
    fetch: true,
    searchTimeoutMs: DEFAULT_SEARCH_TIMEOUT_MS,
  })
  assert.deepEqual(readConfig({ web: false, plus: false, fetch: false, searchTimeoutMs: 0 }), {
    web: false,
    plus: false,
    fetch: false,
    searchTimeoutMs: DEFAULT_SEARCH_TIMEOUT_MS,
  })
  assert.deepEqual(readConfig({
    web: volatile(false),
    plus: volatile(false),
    fetch: volatile(false),
    searchTimeoutMs: volatile(1234),
  }), {
    web: false,
    plus: false,
    fetch: false,
    searchTimeoutMs: 1234,
  })
})
