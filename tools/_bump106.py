import pathlib
p=pathlib.Path(r'D:\deepseek harness\GongZuoQv\BetterSpiral\index.html')
s=p.read_text(encoding='utf-8').replace('?v=0.10.4','?v=0.10.6')
p.write_text(s,encoding='utf-8')
m=pathlib.Path(r'D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js')
t=m.read_text(encoding='utf-8').replace(\"var VER = '0.10.4';\",\"var VER = '0.10.6';\")
m.write_text(t,encoding='utf-8')
print('index', s.count('?v=0.10.6'), 'VER', t.count('0.10.6'))
