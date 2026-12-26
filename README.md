# dsh-better-minimal-preset

DeepSeek Harness 的「更好的极简模式」预设包：以 DSH 自带的 `minimal` 组合为底，一个 host 插件组件注册两个可分别开关的预设。

| 预设 id | 显示名 | 内容 |
|---|---|---|
| `better-minimal-web` | 极简 + 联网搜索 | `minimal` + `web_search`、`web_fetch` |
| `better-minimal-plus` | 不极简的极简模式 | `minimal` + `read` / `read_image` / `write` / `edit` / `apply_patch`、`glob` / `grep` + `web_search` / `web_fetch` |

## 工作方式

组件（Loader 行 id `better-minimal-host`，模块名 `dsh-better-minimal-preset`）在 Host 启动或 profile 重组时，从 Loader 读取当前安装的 `minimal` 预设声明，深拷贝其插件清单，再按配置注册预设：

- **`better-minimal-web`**：在清单里插入一行 `@deepseek-ai/dsh-tool-web`（若源清单已有该行则沿用，不重复插入），位置紧跟文件系统工具行之后，提供 `web_search` / `web_fetch`。
- **`better-minimal-plus`**：
  - 找到源清单里的 `@deepseek-ai/dsh-tool-fs` 行，就地打开 `read` / `write` / `edit`（`readImage` 保持原值，`apply_patch` 不显式写——它跟随 `edit` 自动注册）；源清单若没有这一行，则追加一整行完整配置；
  - 在它后面插入 `@deepseek-ai/dsh-tool-fs-search`（`sampleOverCapGlobResults: false`，该字段必填），提供 `glob` / `grep`；
  - 再插入 `@deepseek-ai/dsh-tool-web`，提供 `web_search` / `web_fetch`。

因此 DSH 升级后如果自带的 `minimal` 清单发生变化，两个预设会在下次 Host 启动/重组时自动跟随，不需要手动同步 YAML。已有会话仍保留旧 revision，新会话才使用新定义。两个预设来自同一个组件与同一份 `minimal` 快照；找不到源声明时组件报错。

## 安装

```sh
dsh plugin --profile web add dsh-better-minimal-preset
```

也可以在 DSH 的插件管理里把本包作为 bundle 安装。安装后在**新建会话**的预设选择器中选择「极简 + 联网搜索」或「不极简的极简模式」。

需要 profile 中存在声明式的 `minimal` 预设（当前 Web profile 自带）。本包没有 `engines.dsh` 版本限制。

## 配置

bundle 默认给组件传入：

```yaml
web: true            # 注册「极简 + 联网搜索」
plus: true           # 注册「不极简的极简模式」
fetch: true          # 两个预设是否提供 web_fetch
searchTimeoutMs: 60000
```

在插件管理页打开本组合包的**设置**标签页，组件配置表单里有「极简 + 联网搜索」「不极简的极简模式」「提供 web_fetch」「web_search 超时」四个控件（由 `client.js` 通过插槽注册，表单读取 `.volatile()` 配置字段）：

- 关闭 `web` / `plus` 后立即重新注册预设（无需重启 Host）；新会话看不到被关闭的预设，已有会话不受影响。
- 两个预设共用 `fetch` 与 `searchTimeoutMs`。
- 也可以在当前 profile 的 `cordis.patch.yml` 里按行 id 覆盖（`config` 整体替换，未写的字段使用插件默认值）：

```yaml
- id: better-minimal-host
  config:
    plus: false
```

- 关闭插件行（`disabled: true` 或插件管理开关）则两个预设都不注册。

## 预设细节

- 两个预设 id 为 `better-minimal-web`（顺序 6）与 `better-minimal-plus`（顺序 8），显示名分别为「极简 + 联网搜索」「不极简的极简模式」。
- `web` / `plus` 默认都打开；两个都关时组件不读取 `minimal`，也不注册任何预设。
- 四个配置字段都是 `.volatile()`；组件在 `loader/volatile-update` 时清理旧预设并按新配置重新注册。
- 如果源 `minimal` 里已经有 `@deepseek-ai/dsh-tool-web` 或 `@deepseek-ai/dsh-tool-fs-search` 行，组件会沿用那一行，不再插入重复行。
- `plus` 预设不写 `applyPatch` 开关：`@deepseek-ai/dsh-tool-fs` 的 `applyPatch` 默认取 `edit` 的值，开启 `edit` 即提供 `apply_patch`。
- 两个预设都不含 `AGENTS.md` / `CLAUDE.md` 指令加载（`dsh-agent-instructions`）、skills（`skill-filesystem` / `tool-skill`）、`fs-observation-policy`、plan mode、todo、subagent 等行。
- 读取源声明使用 Loader 的 `entries()` 和 `agentPresets` 服务；这两个 API 若在未来的 DSH 版本中变化，可能需要随版本适配。
- 预设中的 web provider（搜索/抓取）在 Host 层由 `dsh-base` 挂载，本包不重复挂载。

## 插件页展示

插件管理页与组件行的标题、描述来自 locale 元信息（`locale/zh.json`、`locale/en.json`），`package.json` 的 `description` 只在 locale 缺失时兜底；其他界面语言按语言链回退到 `en.json`。改动这些文件后需要重新安装插件（或重新发布后再安装）才会在插件页生效。

`client.js` 是浏览器半区（`package.json` 的 `./client` 导出与 `dsh.client` 声明），只在设置页注册 `plugins.bundle.config` 表单；它通过共享的 `configForms` 服务读写条目 `better-minimal-host` 的配置，物料文本走 `locale` 服务（`en` / `zh` 词典）。

## 开发

```sh
pnpm install
node --test
```

## License

MIT
