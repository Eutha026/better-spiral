# -*- coding: utf-8 -*-
"""生成 Astra 离线包（对方机器无 Illustrator、读不到本仓库，只能读文本）。"""
import io, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = r"C:/Users/yanzh/Desktop/交接-Astra-切钉跳变与切线.md"


def grab(path, names):
    s = io.open(path, encoding="utf-8").read()
    lines = s.split("\n")
    got, missing = [], []
    found = set()
    for i, l in enumerate(lines):
        m = re.match(r"^(\s*)function ([A-Za-z0-9_$]+)\s*\(", l)
        if m and m.group(2) in names:
            ind = len(m.group(1))
            j = i + 1
            while j < len(lines):
                t = lines[j]
                if t.strip() == "}" and (len(t) - len(t.lstrip())) == ind:
                    break
                j += 1
            got.append((m.group(2), i + 1, j + 1, "\n".join(lines[i:j + 1])))
            found.add(m.group(2))
    missing = [n for n in names if n not in found]
    return got, missing


MAIN = os.path.join(ROOT, "js", "main.js")
CORE = os.path.join(ROOT, "src", "spiral-core.js")

main_names = ["armPoint", "invArmPoint", "pinDocPt", "handleDoc", "setHandleDoc",
              "syncHandleDoc", "syncPinAnchors", "pinC2Abs", "loadActivePin",
              "saveActivePin", "switchPinIdx", "relinkPins", "pinsForSolve",
              "setPinAt", "applyGrip", "c2Doc"]
core_names = ["solveTag", "breaks", "buildArm", "buildArms"]

mains, miss1 = grab(MAIN, main_names)
cores, miss2 = grab(CORE, core_names)


def code_block(pathrel, name, a, b, body):
    return u"\n**`%s:%d-%d` — `%s()`**\n\n```js\n%s\n```\n" % (pathrel, a, b, name, body)


parts = []
parts.append(u"""# 交接：BetterSpiral 多钉「切钉跳变」与「切线是否真的错」（给 Astra，离线包）

- 交接时间：2026-12-13 00:38
- 版本：BetterSpiral **0.9.39**（`js/main.js` 172,614 B，md5 `87703727`）
- **你在朋友的电脑上：读不到本仓库、没有 Illustrator、跑不了任何东西。** 这份文档就是你手里的全部素材；代码已全部内联在下面。

---

## 0. 我要你交回什么

桌面上新建一个 md（或直接在对话里回），只写四样：

1. **Q1 的答案**：为什么同一颗钉在「当前钉」易主时画出来的位置会变 190.868pt；指到具体行与具体量；
2. **Q2 的答案**：用户看到的 ~60° 是几何错还是显示可读性；若不是可读性，指到会画错的那处；
3. **补丁**（可以只给文本）：按 `javascript` 给出要替换的函数整段，或统一 diff；每处改完要能说清「为什么这样就对」；
4. **你检查过的路径清单**（哪怕什么都没找到也要给，防止我们重叠劳动）。

**不要**写「建议重构」「建议加测试」「建议分层」这类篇幅——本轮只要读数与补丁。

---

## 1. 三条硬约束

1. **不许猜我没贴的 API**：这份文档里没出现的函数，就当它不存在；需要它就在答案里明确问我要。
2. **不许信注释**：注释是历史补丁留下的，多处与代码实际行为不符（下文会点出两个具体例子）。
3. **只定位、只给最小补丁，不重构。** 这个文件已经 3,300 行、132 处 `null` 判断；任何结构性改写我们已经在真机上试过四轮，全失败并回滚。

---

## 2. 现象（用户原话，两轮）

> 「1，切换钉时会发生跳变，以至于我试图让它们分别吸附，但最后却一个也吸附不上去。2，你他妈的自己看看，2、3号钉的角度和相切有半毛钱关系吗？」

> 「不可能吧？这玩意的切线我看也没到120°那么夸张的程度啊？你先开发一些便于你量化切线角度与实际角度差的探针工具再下定论。」

产品形态：一条螺线（阿基米德/对数/费马）× N 条臂（默认 3，互相 120° 旋转）× 每条臂一个「约束钉」，钉决定这条臂的尾巴形状；钉是「本体坐标系里的比例 + 角度」，或者「画面上一个固定点」两种性质。

---

## 3. 已测读数（我这边的探针，命令与源码在 §7.3）

### 3.1 切钉跳变 = 190.868pt

把三颗钉拖到三个不同位置，然后**只改** `st.pinIdx` 再 `draw()`，读「三条臂各自的钉端 P 与手柄 C2（已换算到文档坐标）」与「存储层 `pins[k].pinAbs / c2Abs`」：

```
pinIdx=0  臂1 E=-95.203,202.017  P=199.282,-185.167 | 臂2 E=-127.350,-183.457  P=220.000,160.000 | 臂3 E=222.553,-18.560  P=-260.000,-80.000
pinIdx=1  臂1 同上                                    | 臂2 P=60.718,265.167                        | 臂3 同上
pinIdx=2  同 pinIdx=1
存储层三个 pinIdx 下逐位相同：
  钉1 pin=300.000,-120.000 c2=168.266,-12.661
  钉2 pin=-46.077,319.808  c2=-73.168,152.053
  钉3 pin=-253.923,-199.808 c2=-95.098,-139.392
切钉 0→1：最大位移 190.868pt（发生在「画出来的钉端 P」臂2）
切钉 0→2：最大位移 190.868pt
```

**要点：数据没变，画出来的臂 2 钉端变了。** 变化只发生在「它从非当前变当前 / 从当前变非当前」这件事上。

### 3.2 切线：三把尺子都是 0.000°

- 模型侧 `角(C1−E, tanE)`：三臂、单钉/拆开/拖远/拖近/切点 0.35 全 **0.00°**；
- 画布侧：画出来的切点锚出柄 == `C1−E`，与画布锚点逐位对齐后 **0.00°**；
- 手柄侧 `角(C2−P, P→E)` + 核心返回的 `a2` = **0.00°**。

**量具口径（我踩过两次坑，别重复）**

- 核心 `C2 = P + rot(b2, a2)·d·k2` 是**逆时针**旋转；按顺时针量角会读出 `2·a2` 的假误差（我曾读到 91.53° 与 68.62°）；
- 臂 k 的锚点是**已经按臂旋转过**的，`tanE` 是**臂 0 未旋转**的；直接比会读出 ±120° 的假误差。核对法：`armPoint(tgE,k=1,n=3)` 与该臂切点锚 `-127.350,-183.457` 逐位相等。

### 3.3 用户实际看到的画面

- 三条臂各自一条螺旋、互相差 120°，**全部重叠在同一块画布上**；
- 她的截图（1280×800）里，② 号钉的切线针与紧邻那条蓝曲线相差约 **60°**；
- 三条臂的切点 E 与钉端 P 都不同（见 3.1 的表）；
- 切线针在 0.9.38 只有 34px/1.6px，几乎不可见；0.9.39 放大到 62px/2.8px。

---

## 4. 坐标帧约定（这份代码里真实存在的四种）

| 帧 | 谁在里面 | 怎么换 |
|---|---|---|
| 文档坐标（doc） | `pinAbs`、`c2Abs`、`st.center`、`tg.E`/`tg.P` 的**外部**含义、`TMP.arms[k]` 的锚点 | 基准 |
| 臂 0 局部（arm0） | 画布坐标系本身（画布把臂 0 摆正）、核心 `sol.pins[k].P/E/C1/C2/tanE` | `armPoint(arm0,k,n,{thetaV})` → doc；`invArmPoint(doc,k,n,{thetaV})` → arm0 |
| 臂 k 局部 | 核心对第 k 条臂的内部量（`sol.pins[k]` 也是 arm0，见 `src/spiral-core.js:134` 注释） | 同上 |
| 屏幕（px） | 画布绘制 | `d2s(doc)` / `s2d(screen)` |

**`armPoint` 的定义已内联在 §7.1，先读它再读别的**——它同时承担旋转、镜像、相位偏移三件事，是我们事故的常见来源。

---

## 5. 字段词汇表

| 名字 | 含义 | 坐标系 | 谁写 |
|---|---|---|---|
| `st.multi` | 是否多钉模式 | — | 长按约束钉进入；全装回自动退出 |
| `st.pinIdx` | 当前钉下标 | — | 点行 / 点击画布上的钉 |
| `st.pin` | **视图层**当前钉位置 | **arm0** | `loadActivePin()` / `setPinAt()` / `syncPin()` |
| `st.pinKind` | 视图层当前钉性质 `'rel'`/`'abs'` | — | `setPinKind()` |
| `st.c2Off` | 视图层手柄相对钉的偏移 | **arm0** | `setHandleDoc()`、`syncHandleDoc()` |
| `st.c2OffR` | 上面这个偏移的「基准半径」（缩放用） | pt | 同上 |
| `st.c2OffTh` | 上面这个偏移的「基准角度」 | rad | 同上 |
| `st.c2Abs` | 视图层手柄绝对位置 | **doc** | `setHandleDoc()`（绝对钉） |
| `pins[k].pinAbs` | 第 k 颗钉位置 | **doc** | `saveActivePin()`、`setPinAt()`、`syncPinAnchors()` |
| `pins[k].c2Abs` | 第 k 颗手柄位置 | **doc** | `syncPinAnchors()`、`setHandleDoc()`、`pinsForSolve()` |
| `pins[k].c2Off` | 第 k 颗手柄偏移 | **arm0** | `syncPinAnchors()`、`saveActivePin()`、`pinsForSolve()` |
| `pins[k].linked` | 是否跟对称组一起转 | — | 行首圆点 / `togglePinLink()` / `relinkPins()` |
| `pins[k].kind` | 该颗自己的性质（仅独立颗用） | — | `setPinKind()` |
| `pins[k].rel` | `{rRatio, angDeg}`：钉在**本体坐标**里的比例与角度 | 本体 | `syncPin()` |
| `TMP.sol` | 上一帧解（核心输出） | arm0 | `draw()` 里赋值 |
| `TMP.arms` | 上一帧的锚点数组（画布最终画的就是它） | arm0 | `draw()` 里赋值 |

---

## 6. 三问

**Q1（主）**：`pinsForSolve()` 里，当前那颗（`k === st.pinIdx`）与非当前颗走的输入不同（前者吃 `handleDoc()`、后者优先吃 `p.c2Off` 或 `p.c2Abs`，见 §7.1 代码）。请判断：**190.868pt 是不是这条不对称造成的**？如果是，指到具体哪一行把「依赖 `pinIdx` 的量」喂进了求解；如果不是，指出真正让臂 2 钉端跟着 `pinIdx` 变的量。
（我这边的排查结果：`pinDocPt(k)` 对第 k 颗走的是「当前颗吃视图层、其它颗吃 `pins[k].pinAbs`」；`saveActivePin()` 与 `syncPinAnchors()` 都可能把 arm0 的量写进 doc 字段。）

**Q2（副）**：模型/画布/手柄三把尺子都是 0.000°，而用户看到 ~60°。请判断这是不是**纯显示可读性**问题（三条螺旋重叠，尾巴常被看成「别人家螺旋的切线」）。如果你认为几何真错，请指出哪一处会画出一条不切自己螺旋的尾巴；如果认为可读性，请给一个**不靠上色**的判据（能算出「这条尾巴属于哪条螺旋」）。

**Q3**：你若都答不出，请给「检查过的路径清单 + 每处的结论（pass / 可疑 / 需要信息）」。

---

## 7. 代码（内联，按需替换）

### 7.1 `js/main.js` 多钉相关
""")

for name, a, b, body in mains:
    parts.append(code_block("js/main.js", name, a, b, body))

parts.append(u"\n### 7.2 `src/spiral-core.js`（几何核，全程 0 事故，只作参照）\n")
for name, a, b, body in cores:
    parts.append(code_block("src/spiral-core.js", name, a, b, body))

parts.append(u"""
### 7.3 探针脚本（我这边跑出 §3 读数的就是它；你不用跑，看它读了哪些量）

**`test/_out/runprobe.py`**：把 `reltest.html` 复制成 `<name>.html`，把 `src="reltest.js"` 换成 `<name>.js`，Edge 无头跑，抽 `#out` 里被 `##…##` 包住的内容。

**`test/_out/probe_jump.js`**（切钉跳变）核心：

```js
function snap(b){
  var o=b.sol(), arms=b.tmpArms?b.tmpArms():null;
  return { pins:[0,1,2].map(function(k){ var p=o.pins[k]; return {E:p.E,P:p.P,C2:p.C2}; }) };
}
// 三颗钉拖到三个位置：b.setPinAt(...) 后 saveActivePin
// 然后 for idx in [0,1,2]: st.pinIdx=idx; b.draw(); 读 arms[k] 的末两锚 + 存储层 pins[k]
```

**`test/_out/probe_tan2.js`**（出发角）：对每个 (pinIdx, 状态) 读 `sol.pins[k]`，算
`ang(C1-E, tanE)`（按逆时针）与 `ang(C2-P, P→E) + a2`。

**`test/_out/probe_tan3.js`**（画布锚点出发角）：读 `b.tmpArms()[k]` 的锚点数组，与 `armPoint(tgE,k)` 对齐后算夹角。

---

## 8. 我未验证的两个假设（请独立判断，别照抄）

- **假设 A（切钉跳变）**：当前钉与非当前钉走两条不同的输入路径，导致同一颗钉在两种身份下解出不同位置。若成立，读数应等于「两条路径同一点之差」。
- **假设 B（切线）**：三条臂的螺旋重叠，任何一条尾巴看起来都指着「别人的螺旋」；「切线错」可能部分是可读性。

---

## 9. 边界

- 你**不能**跑任何东西，也**不能**改我们的文件；交付形式只能是文本（分析 + 补丁 + 断言）。
- 不要写「建议重构」；不要猜不存在于本文档的 API；不要用注释当证据（已知两处不符：`src/spiral-core.js:134` 说 `sol.pins` 是「每臂一份」，实际是**每臂都在 arm0 帧**；`pinsForSolve` 上的注释说「只影响当前臂」，实际它对所有臂都写 `c2Abs`）。
- 如果我给的读数自相矛盾，请直接指出矛盾，而不是替我圆。
""")

doc = "".join(parts)
io.open(OUT, "w", encoding="utf-8", newline="\n").write(doc)
print("bytes:", len(doc.encode("utf-8")), "lines:", doc.count("\n") + 1)
print("missing main:", miss1, "missing core:", miss2)
