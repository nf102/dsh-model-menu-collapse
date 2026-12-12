# 上传到 GitHub

这个目录已经是可发布的包形态：`package.json` 有 `name` / `version` / `license` /
`keywords` / `files` / `dsh` 声明，`README.md` / `LICENSE` / `CHANGELOG.md` /
`.gitignore` 齐全。`npm pack --dry-run` 只打包 `lib/`、`client.js`、
`cordis.patch.yml`、`README.md`、`LICENSE`、`package.json`。

## 0. 前提

- 本机已安装 git，且 `git` 在 PATH 里（`git --version` 有输出）。
- 首次提交前配置一次身份：

```bash
git config --global user.name "你的名字"
git config --global user.email "你的邮箱@example.com"
```

## 1. 建远程仓库并推送

先在 GitHub 网页新建一个**空**仓库（不要勾 README / .gitignore / license，本地已有）。
仓库名建议 `dsh-model-menu-collapse`。

```bash
cd dsh-model-menu-collapse
git init
git add -A
git commit -m "feat: per-provider collapse toggles for the dsh model menu"
git branch -M main
git remote add origin https://github.com/<你的用户名>/dsh-model-menu-collapse.git
git push -u origin main
```

用 SSH 就把 remote 换成 `git@github.com:<你的用户名>/dsh-model-menu-collapse.git`。

不想用命令行也行：GitHub 仓库页 **Add file → Upload files**，把目录里的文件拖进去。

## 2. 打 tag（发布 0.1.0）

```bash
git tag -a v0.1.0 -m "dsh-model-menu-collapse 0.1.0"
git push origin v0.1.0
```

`CHANGELOG.md` 里那条 release 链接写的是 `https://github.com/YG/...`，把 `YG`
换成你的用户名。

## 3. 填仓库信息（GitHub 网页）

- **Description**：`Per-provider collapse toggles for the dsh composer model menu: fold a vendor's model list down to its heading line`
- **Topics**：`dsh` `dsh-plugin` `deepseek-harness` `model-selection` `ui`
- **About → Website**：留空即可

## 4. 可选：发布到 npm

不发布也可以——README 的「方式一」直接用 git 地址安装。要发布的话：

```bash
npm publish --access public
```

发布前把 `package.json` 的 `repository` 字段补上，npm 页面才有源码链接：

```json
"repository": {
  "type": "git",
  "url": "git+https://github.com/<你的用户名>/dsh-model-menu-collapse.git"
}
```

## 5. 发布前自检

```bash
node test/behaviour.mjs          # 应输出 model-menu-collapse: ok
node --check client.js           # 语法
npm pack --dry-run               # 会被打进包的文件清单
```

## 一条注意事项

`client.js` 是手写 bundle，直接调 `window.__ModuleLoader__.load({ id, factory })`。
如果以后想用 TypeScript 写源码再打包，产物仍要保留这个 `load({ id, factory })`
外壳——dsh 的客户端模块表按这个壳注册，不是标准 ESM 入口。
