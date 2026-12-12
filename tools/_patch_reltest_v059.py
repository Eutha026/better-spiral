# -*- coding: utf-8 -*-
# 0.5.9：给数字输入加三条断言——输入法组字时 e.key 是 "Process"，仍要能落字
import io, os, sys

ROOT = r"D:\deepseek harness\GongZuoQv\BetterSpiral"
T = os.path.join(ROOT, "test", "reltest.js")


def load(p):
    with io.open(p, "r", encoding="utf-8", newline="") as f:
        return f.read().replace("\r\n", "\n")


def save(p, s):
    with io.open(p, "w", encoding="utf-8", newline="") as f:
        f.write(s.replace("\n", "\r\n"))


S = load(T)

ANCHOR = "})();\n"
# 找到最后一个收尾，把新组插在它前面
idx = S.rfind(ANCHOR)
if idx < 0:
    print("MISS anchor")
    sys.exit(1)

GROUP = """/* ---------------- 十七、0.5.9：输入法吞数字 ---------------- */
(function () {
  var inp = document.getElementById('in-arms');
  if (!inp) { ok('数字输入：找到臂数输入框', false, 'missing #in-arms'); return; }
  ok('数字输入：不再是 type=number（全角数字会被丢弃）', inp.type !== 'number', 'type=' + inp.type);

  function key(el, code, k, shift) {
    var ev = new KeyboardEvent('keydown', { code: code, key: k, bubbles: true, cancelable: true, shiftKey: !!shift });
    el.dispatchEvent(ev);
  }

  inp.value = '';
  inp.focus();
  key(inp, 'Digit5', 'Process');           // 组字态：e.key 拿不到数字，只有 e.code
  ok('数字输入：组字态按 5 也能落字', inp.value === '5', 'value=“' + inp.value + '”');

  inp.value = '';
  key(inp, 'Digit7', '\\uFF17');              // 全角 ７
  ok('数字输入：全角数字归一化', inp.value === '7', 'value=“' + inp.value + '”');

  inp.value = '';
  key(inp, 'Digit2', '2');
  key(inp, 'Digit0', '0');
  ok('数字输入：连续两位', inp.value === '20', 'value=“' + inp.value + '”');

  inp.value = '';
  key(inp, 'Digit9', '9');
  inp.dispatchEvent(new Event('change'));
  ok('数字输入：提交后写回参数', Math.round(st.arms) === 8, 'arms=' + st.arms + '（9 被钳到上限 8）');
})();

"""

S = S[:idx] + GROUP + S[idx:]
save(T, S)
print("OK")
