# -*- coding: utf-8 -*-
import pathlib, json, hashlib
root = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
zip_src = pathlib.Path(r"D:\DSH-DongXi\更好的螺旋（对Illustrator开发，支持热更新，扔进具有完全权限的dsh对话框即可装载 By Eutha）.zip")
data = zip_src.read_bytes()
sha = hashlib.sha256(data).hexdigest()

(root/"README.md").write_text("""# 更好的螺旋 · Better Spiral

Adobe Illustrator 的螺旋面板：在画布上定圆心、定半径、调参数，螺线当场出现；可以切掉尾巴、可以给每条臂各钉一颗约束钉。

> By Eutha & 大肥鱼施工队

![版本](https://img.shields.io/badge/version-1.0.0-blue)

---

## 它解决什么问题

Illustrator 自带的螺旋工具只能拖出一个死参数；想改圈数、改臂数、把某一条臂的尾巴切在指定位置，只能重画。

这个面板把螺线变成**可以点的几何**：

- 画布上单击定圆心、拖一下定半径与朝向，螺线立刻出现
- 圈数、臂数、旋转方向、交替镜像，改一个数就当场重画
- **约束钉**：拖钉决定尾巴落点；拖手柄决定尾巴方向
- **多钉模式**：长按任一约束钉进入，每条臂各钉一颗，互不干扰
- **脱钉点**：尾巴沿曲线切开的位置，可拖动，也可「自动选点」找最顺的一处
- `Ctrl+Enter` 一键写入选区（新路径、可编组）

## 安装

### 方式一：拖进 DSH 对话框（推荐）

把 zip 拖进任意一个**具有完全权限**的 DSH 对话框，让它读包里的 `AGENT-PROMPT.txt` 执行即可。

### 方式二：手动

1. 解压 zip；
2. 双击 `install.bat`（内部就是 `install.ps1`）；
3. 重启 Illustrator，菜单 **窗口 → 扩展功能 → 更好的螺旋**。

`install.ps1` 做三件事：把插件拷到 `%APPDATA%\\Adobe\\CEP\\extensions\\com.eutha.betterspiral`，把 `PlayerDebugMode` 写进 `HKCU\\Software\\Adobe\\CSXS.5` ~ `CSXS.20`，提示重启。**不需要管理员权限**，不需要签名。

## 三步上手

1. 面板里单击 → 定圆心；再拖 → 定半径与朝向。
2. 双击画布 → 召唤约束钉；拖钉改落点，拖绿色手柄改方向。
3. `Ctrl+Enter` → 写入选区。

## 更新

面板底部有「检查更新」。有新版时按钮变成「更新到 vX.Y.Z」，**再点一次**即自动下载、校验 sha256、覆盖自身；关掉面板重开（或重启 AI）生效。

清单地址：`https://raw.githubusercontent.com/Eutha026/better-spiral/main/version.json`

## 卸载

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall
```

或直接删掉 `%APPDATA%\\Adobe\\CEP\\extensions\\com.eutha.betterspiral`。

## 已知限制

- 需要 Illustrator 24.0 或更高；
- 联机更新依赖 CEP 的 node 集成；面板里若提示「需要重启 Illustrator 才能联网更新」，说明该 Ai 版本没开这个集成，只能手动换包。

## 反馈

问题、需求直接找 Eutha。
""", encoding="utf-8")

(root/"CHANGELOG.md").write_text("""# 更新日志

## 1.0.0 · 2026-12-13

首个正式版。

- 阿基米德 / 对数 / 费马三种螺线，圈数、臂数、旋转方向、交替镜像
- 约束钉单钉与多钉模式（长按进入），每颗钉可相对/绝对、可各自脱轨
- 脱钉点拖动 + 「自动选点」/「全部选点」
- 预设抽屉（照更好的旋转）
- `Ctrl+Enter` 写入选区
- 检查更新：接入仓库 `version.json`，自动下载校验覆盖
- 调试覆盖层默认关闭，`Ctrl+Shift+Alt+D` 三态唤出
- 修复：旋转方向切到「顺」后拖脱钉点反向（符号未随方向翻转）
""", encoding="utf-8")

meta = {
    "version": "1.0.0",
    "name": "更好的螺旋",
    "host": "ILST",
    "minHostVersion": "24.0",
    "zip": "https://github.com/Eutha026/better-spiral/releases/latest/download/better-spiral-1.0.0.zip",
    "zipFallback": "https://cdn.jsdelivr.net/gh/Eutha026/better-spiral@latest/dist/better-spiral-1.0.0.zip",
    "sha256": sha,
    "size": len(data),
    "pubDate": "2026-12-13",
    "notes": "首个正式版：三种螺线、多钉约束、脱钉点自动选点、预设、检查更新；修复「顺」向下拖脱钉点反向。",
    "homepage": "https://github.com/Eutha026/better-spiral"
}
(root/"version.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(root/"dist").mkdir(exist_ok=True)
(root/"dist"/"better-spiral-1.0.0.zip").write_bytes(data)
(root/".gitignore").write_text("test/_out/\n*.bak*\n_archive/\n", encoding="utf-8")
print("sha", sha, "size", len(data))
