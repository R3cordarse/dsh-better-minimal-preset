/**
 * Browser half of dsh-better-minimal-preset: the component settings form on
 * the bundle page. The Host half declares the four `.volatile()` config
 * fields; this form edits them through the shared `configForms` service.
 */

window.__ModuleLoader__.load({
  id: 'dsh-better-minimal-preset',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-better-minimal-preset'
    const ENTRY_ID = 'better-minimal-host'
    const DEFAULTS = { web: true, plus: true }

    const en = {
      webTitle: 'Minimal + web tools',
      webHint: 'Registers the “Minimal + web search” preset with web_search and web_fetch.',
      plusTitle: 'Minimal + file and web tools',
      plusHint: 'Registers the “Minimal without minimal” preset with read, read_image, write, edit, apply_patch, glob, grep, web_search, and web_fetch.',
      note: 'Changes apply to new sessions; existing sessions keep their current presets.',
      loading: 'Loading component settings…',
    }
    const zh = {
      webTitle: '极简 + 联网搜索',
      webHint: '注册该预设：极简组合加上 web_search 与 web_fetch 联网工具。',
      plusTitle: '不极简的极简模式',
      plusHint: '注册该预设：联网工具之外，再加上 read、read_image、write、edit、apply_patch、glob、grep 文件工具。',
      note: '改动对新会话生效；已有会话保留当前预设。',
      loading: '正在读取组件设置…',
    }

    const text = {
      display: 'flex',
      flexDirection: 'column',
      gap: '2px',
      minWidth: 0,
    }
    const title = {
      fontSize: '13px',
      lineHeight: '20px',
      color: 'var(--dsw-alias-label-primary)',
    }
    const hint = {
      fontSize: '12px',
      lineHeight: '18px',
      color: 'var(--dsw-alias-label-secondary)',
    }
    const row = {
      display: 'flex',
      alignItems: 'flex-start',
      gap: '10px',
      padding: '10px 0',
      borderTop: '0.5px solid var(--dsw-alias-border-l3, rgba(127, 127, 127, 0.25))',
    }
    const input = {
      width: '16px',
      height: '16px',
      margin: '2px 0 0',
      flex: 'none',
      accentColor: 'var(--dsw-alias-brand-primary, #4d6bfe)',
    }

    function ToggleRow({ field, titleKey, hintKey, value, locked, save, t }) {
      return h('label', { style: { ...row, cursor: locked ? 'default' : 'pointer' } },
        h('input', {
          type: 'checkbox',
          checked: value[field] === true,
          disabled: locked,
          style: input,
          onChange: event => { save(field, event.target.checked) },
        }),
        h('span', { style: text },
          h('span', { style: title }, t(titleKey)),
          h('span', { style: hint }, t(hintKey)),
        ),
      )
    }

    function Settings({ useSettings, save, t }) {
      const snapshot = useSettings(value => value)
      const value = { ...DEFAULTS, ...(snapshot.value ?? {}) }
      const locked = snapshot.status !== 'ready' || !snapshot.writable

      return h('div', { style: { display: 'flex', flexDirection: 'column', minWidth: 0 }, 'data-dbmp-settings': true },
        snapshot.status === 'loading'
          ? h('p', { style: { ...hint, margin: '0 0 8px' }, role: 'status' }, t('loading'))
          : null,
        h(ToggleRow, { field: 'web', titleKey: 'webTitle', hintKey: 'webHint', value, locked, save, t }),
        h(ToggleRow, { field: 'plus', titleKey: 'plusTitle', hintKey: 'plusHint', value, locked, save, t }),
        h('p', { style: { ...hint, margin: '6px 0 0' } }, t('note')),
      )
    }

    return {
      name: 'dsh-better-minimal-preset',
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        const form = ctx.configForms.get(ENTRY_ID)
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'dsh-better-minimal-preset: labels')
        ctx.slots.inject('plugins.bundle.config', () =>
          ctx.slots.register({
            name: 'plugins.bundle.config',
            key: 'dsh-better-minimal-preset',
            locale: NS,
            inject: () => ({
              hooks: { settings: form },
              save: (field, value) => form.set(field, value),
            }),
          }, Settings),
        )
      },
    }
  },
})
