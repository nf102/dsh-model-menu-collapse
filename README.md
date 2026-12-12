# dsh-model-menu-collapse

给 DeepSeek Harness（dsh）对话页的**模型选择菜单**加一个能力：每个厂商标题旁一个折叠开关，一键把那家的模型列表收起到一行。

模型菜单里挂了二十八个厂商、几百个模型时，想点最下面那家的模型要滚过整屏。有了这个开关，其余厂商收起后就只剩一行标题，剩下的厂商一眼就能点到。

![模型菜单里每个厂商标题旁的折叠开关](screenshot.png)

折叠状态按厂商 id 记住，重开菜单、React 重渲染、重启 dsh 都还在。

## 功能

- **每个厂商一个开关**：标题行右侧三角，点一下收起到一行，再点展开。
- **状态持久化**：存 `localStorage`，键 `dsh-model-menu-collapse:folded`，值为厂商 id 数组。
- **搜索时自动全展开**：输入查询词时所有分组展开（不然折叠会把刚搜到的行藏起来）；清空查询后恢复你原来的折叠。
- **键盘不受影响**：菜单用 `data-highlighted` 移动高亮，高亮落进折叠组时该组自动展开，Enter 的含义始终明确。
- **重渲染不丢**：`MenuGroup` 重渲染会替换子节点，插件通过 `MutationObserver` 对账把开关挂回去。
- **不碰选择逻辑**：选择、搜索排序、键盘导航、pending spinner、失败 toast 全部仍由 dsh 自带的 `ModelSelect` 负责。

## 安装

需要 Node.js 22.12.0 或以上；包声明 DSH `>=0.2.1-rc.1 <0.3.0`，本机加载与原生会话流程验证使用 DSH 0.2.2-rc.5。其他版本尚未逐一验证。

本插件是一个 **bundle**：`package.json` 里声明了 `dsh.bundle.patch`，所以只要它出现在 profile 的依赖里，dsh 会在下次启动时自动把它加入 `dsh.profile.bundles` 并应用补丁——**不需要手改 `cordis.patch.yml`**。

### 推荐：安装打包好的 .tgz

从 [Releases](https://github.com/nf102/dsh-model-menu-collapse/releases/tag/v0.1.0) 下载 `dsh-model-menu-collapse-0.1.0.tgz`；也可以自己在源码目录执行 `pnpm pack` 生成。把下面的示例路径替换为实际文件的绝对路径，在能运行 dsh 的终端中执行：

```bash
dsh plugin --profile desktop add "C:\path\to\dsh-model-menu-collapse-0.1.0.tgz"
```

### 开发时：安装本地源码目录

```bash
dsh plugin --profile desktop add "C:\path\to\dsh-model-menu-collapse"
```

源码目录安装通常使用链接，**安装后必须保留该目录**——删掉源码 dsh 就起不来。

### 也可以：从 Git 仓库装

```bash
dsh plugin --profile desktop add "https://github.com/nf102/dsh-model-menu-collapse.git"
```

`dsh plugin` 会把参数转发给 profile 目录的包管理器，所以下面这条等价：

```bash
cd ~/.dsh/profiles/desktop
pnpm add https://github.com/nf102/dsh-model-menu-collapse.git
```

### 方式四：手工拷进 profile

不想动包管理器时，把整个包目录拷到 `~/.dsh/profiles/desktop/node_modules/dsh-model-menu-collapse`。这种方式不会自动登记 bundle，需要在同目录 `cordis.patch.yml` 末尾自己追加：

```yaml
- insert:
    - id: model-menu-collapse
      name: dsh-model-menu-collapse
```

### 生效

安装完成后**重启 DSH**；修改客户端代码后同样需要重启。安装到其他 profile 时，请相应替换命令里的 `desktop`。

DSH 的 bundle 与 profile 安装机制见官方打包安装文档。

## 卸载

按安装方式选一条：

```bash
dsh plugin --profile desktop remove dsh-model-menu-collapse
```

或

```bash
cd ~/.dsh/profiles/desktop
pnpm remove dsh-model-menu-collapse
```

移除后 dsh 会把它从 `dsh.profile.bundles` 里摘掉（依赖驱动的 bundle 条目在包消失时自动清理），重启 DSH 生效。

手工拷进 profile 的那种，除了删目录，还要自己删掉 `cordis.patch.yml` 里那三行 `insert`。

清掉遗留状态（可选）：

```js
localStorage.removeItem('dsh-model-menu-collapse:folded')
```

只想暂时关掉、不想卸载：在 `cordis.patch.yml` 里对它那行加 `disabled: true`。

## 工作原理

dsh 自带的 `ModelSelect` 用 `MenuGroup` 渲染模型目录，每个厂商是一个 `section[data-menu-group]`，标题是它的直接子节点 `[data-menu-group-heading]`。

插件不接管 slot、不 fork 选择逻辑，只做运行时装饰：

| 动作 | 实现 |
|---|---|
| 找菜单 | `[role="menu"][id$="-models"]`（`ModelSelect` 给模型列表的 id 固定以 `-models` 结尾） |
| 找厂商 | 列表下直接子级 `section[data-menu-group]` |
| 认厂商 id | 分组内第一个 `[data-provider-id]`（`ModelSelect` 给模型标签打的属性），不依赖本地化后的标题文字 |
| 挂开关 | 在分组内追加 `button[data-dmc-toggle]`，绝对定位到标题行右侧 |
| 收起 | 分组加 `data-dmc-folded`，CSS 把它除标题外的子节点 `display: none` |

为什么用 DOM 装饰而不是接管 slot：`ModelSelect` 有六百多行，管着选择、搜索排序、键盘导航、pending spinner、失败 toast。为了加一个按钮去接管等于把这套 fork 一遍，上游改一次就跟丢一次。

### 刻意的取舍

- **开关不带 `role="menuitem*"`**：菜单自己的焦点遍历会收集 `button[role="menuitem"]`、`[role="menuitemradio"]`、`[role="switch"]`，带上这些 role 会被当成可选的模型行。
- **观察器做相关性过滤**：监听的是 `document.body` 全子树，而对话流式输出每帧都在改那个子树。每条 mutation 先判断「目标是否在菜单里 / 新增子树是否本身是或包含菜单」，不是就直接返回——否则每个 chunk 都会触发一次全文档查询。
- **`display: none` 而非 `visibility`**：后者会把行高留在滚动列表里，折叠就省不下任何滚动距离，而那正是这个开关的全部意义。

## 开发

无需构建：`client.js` 是手写 bundle，直接调用 `window.__ModuleLoader__.load({ id, factory })`，`factory` 不 require 任何模块。改完刷新页面即可（dsh 会热替换客户端 bundle）。

```
dsh-model-menu-collapse/
├─ client.js          浏览器半：注入开关、折叠状态、观察器
├─ lib/index.js       宿主半：不注册任何服务（空实现）
├─ cordis.patch.yml   bundle patch：一行 insert
├─ package.json       dsh.client / dsh.bundle 声明
└─ test/behaviour.mjs 行为测试（最小 DOM 垫片，无第三方依赖）
```

跑测试：

```bash
node test/behaviour.mjs   # 或 npm test
```

测试用一个手写的最小 DOM 垫片（元素、属性、子集选择器、可手动 flush 的 `MutationObserver`、捕获式 input 派发）跑**真实插件代码**，覆盖：挂载注入、折叠与持久化、重渲染后恢复、高亮自动展开、搜索展开与清空恢复、二次开菜单沿用折叠、卸载清理，以及「流式输出不触发全文档查询」。

## 常见问题

**刷新后没看到开关？**
先确认模型菜单能打开（有模型目录）。再检查 `cordis.patch.yml` 里 `id` 与 `name` 都在、并且 dsh 已重启过。

**开关点了没反应？**
两种可能：① 菜单列表的 id 不以 `-models` 结尾（上游改了实现）——看控制台有没有 `dsh-model-menu-collapse` 相关报错，并把 dsh 版本反馈到 issue；② 页面还是旧 bundle，强制刷新一次。

**折叠状态想全部重置？**
Console 执行 `localStorage.removeItem('dsh-model-menu-collapse:folded')` 后刷新。

**会不会影响模型选择？**
不会。插件只加 DOM 节点与一个属性，不拦截点击事件流（开关自身 `stopPropagation`），不改任何选择、提交、搜索代码路径。

## License

MIT
