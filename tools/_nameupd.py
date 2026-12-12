# -*- coding: utf-8 -*-
import pathlib
p = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\tools\build-kit.py")
s = p.read_text(encoding="utf-8")
s = s.replace('更好的螺旋（对Illustrator开发，扔进具有完全权限的dsh对话框即可装载 By Eutha）',
              '更好的螺旋（对Illustrator开发，支持热更新，扔进具有完全权限的dsh对话框即可装载 By Eutha）')
s = s.replace('也不写「支持热更新」（v0.1 没有更新通道）。', '1.0.0 起带更新通道（js/update.js + 仓库 version.json），所以写「支持热更新」。')
p.write_text(s, encoding="utf-8")
print("build-kit renamed")
