/*!
 * jColorPicker 单元 / 契约自测
 * 运行：node test/color.test.js
 * 只依赖 Node 内置模块，不需要 jQuery 或 DOM。
 */
var assert = require('assert');
var fs = require('fs');
var path = require('path');

var SRC = path.join(__dirname, '..', 'jquery.colorpicker.js');
var api = require(SRC);
var u = api.util;
var src = fs.readFileSync(SRC, 'utf8');

var passed = 0;
function ok(cond, msg) {
  if (!cond) { throw new Error('FAIL -> ' + msg); }
  passed++;
}
function near(a, b, tol, msg) {
  ok(Math.abs(a - b) <= tol, msg + ' [got ' + a + ', expect ' + b + ']');
}

/* ---------- 1. 导出契约 ---------- */
ok(api.version === '1.0.0', '导出 version');
ok(typeof u.hsvToRgb === 'function', '导出 util.hsvToRgb');
ok(typeof u.rgbToHsv === 'function', '导出 util.rgbToHsv');
ok(typeof u.rgbToHex === 'function', '导出 util.rgbToHex');
ok(typeof u.hexToRgb === 'function', '导出 util.hexToRgb');
ok(typeof u.parseColor === 'function', '导出 util.parseColor');
ok(typeof u.toCss === 'function', '导出 util.toCss');
ok(typeof u.clamp === 'function', '导出 util.clamp');
ok(api.defaults && api.defaults.live === true, '导出 defaults.live');
ok(api.defaults && api.defaults.showAlpha === false, '默认关闭透明度');
ok(Array.isArray(api.defaults.swatches) && api.defaults.swatches.length === 24, '默认 24 个色块');

/* ---------- 2. parseColor 支持的所有写法 ---------- */
var cases = [
  ['#f00', '#ff0000', 1],
  ['f00', '#ff0000', 1],
  ['#FF0000', '#ff0000', 1],
  ['FF0000', '#ff0000', 1],
  ['#112233', '#112233', 1],
  ['#ff000080', '#ff0000', 128 / 255],
  ['#f008', '#ff0000', 136 / 255],
  ['rgb(255, 0, 0)', '#ff0000', 1],
  ['rgba(0, 128, 255, 0.5)', '#0080ff', 0.5],
  ['rgba(10,20,30,50%)', '#0a141e', 0.5],
  ['red', '#ff0000', 1],
  ['transparent', '#000000', 0]
];
cases.forEach(function (c) {
  var p = u.parseColor(c[0]);
  ok(p !== null, '可解析 ' + c[0]);
  ok(p.hex === c[1], c[0] + ' -> hex ' + c[1] + ' (got ' + p.hex + ')');
  near(p.alpha, c[2], 0.005, c[0] + ' -> alpha');
  ok(p.css === u.toCss(p.rgb, c[2]) || /^rgba?\(/.test(p.css) || /^#/.test(p.css), c[0] + ' -> css 合法');
});

['', null, undefined, '#gg0000', 'hello', '#12345', 'rgb(a,b,c)', '#ff00000'].forEach(function (bad) {
  ok(u.parseColor(bad) === null, '非法输入被拒绝: ' + String(bad));
});

/* ---------- 3. HEX / RGB 互转 ---------- */
var seed = 123456789;
function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
for (var i = 0; i < 2000; i++) {
  var r = Math.floor(rnd() * 256), g = Math.floor(rnd() * 256), b = Math.floor(rnd() * 256);
  var hex = u.rgbToHex({ r: r, g: g, b: b });
  ok(/^#[0-9a-f]{6}$/.test(hex), 'rgbToHex 格式');
  var back = u.hexToRgb(hex);
  ok(back.r === r && back.g === g && back.b === b, 'RGB -> HEX -> RGB 往返 ' + hex);
}
ok(u.hexToRgb('#abc').r === 170 && u.hexToRgb('#abc').g === 187 && u.hexToRgb('#abc').b === 204, '3 位简写展开');
ok(u.hexToRgb('#abcd') === null, '4 位带 alpha 交由 parseColor 处理，hexToRgb 不误判');

/* ---------- 4. HSV <-> RGB 全色域往返 ---------- */
var hsvCount = 0;
for (var h = 0; h < 360; h += 15) {
  for (var si = 0; si <= 10; si++) {
    for (var vi = 0; vi <= 10; vi++) {
      var s = si / 10, v = vi / 10;
      var rgb = u.hsvToRgb(h, s, v);
      ok(rgb.r >= 0 && rgb.r <= 255 && rgb.g >= 0 && rgb.g <= 255 && rgb.b >= 0 && rgb.b <= 255,
        'hsvToRgb 输出在 0-255');
      var hv = u.rgbToHsv(rgb.r, rgb.g, rgb.b);
      near(hv.v, v, 0.006, 'HSV 往返 v h=' + h + ' s=' + s + ' v=' + v);
      // 注意：v=0（纯黑）时 s/h 数学上不可逆；8bit 量化在低明度区还会放大 s 的误差。
      // 插件本身不依赖反算来保留色相 —— _setParsed() 会主动沿用旧的 h/s。
      if (v === 0) {
        ok(hv.s === 0, '纯黑反算 s=0');
      } else {
        var sTol = 0.012 + 1.2 / (255 * v);
        near(hv.s, s, sTol, 'HSV 往返 s h=' + h + ' s=' + s + ' v=' + v);
      }
      if (s >= 0.2 && v >= 0.3) {
        var dh = Math.abs(hv.h - h);
        dh = Math.min(dh, 360 - dh);
        ok(dh < 4, 'HSV 往返 h h=' + h + ' s=' + s + ' v=' + v + ' (dh=' + dh + ')');
      }
      hsvCount++;
    }
  }
}
ok(hsvCount === 24 * 11 * 11, '全色域采样数量');
ok(u.hsvToRgb(360, 1, 1).r === 255, 'h=360 归一化为 0');
ok(u.hsvToRgb(-30, 1, 1).r > 0, '负色相归一化');
ok(u.rgbToHsv(0, 0, 0).v === 0 && u.rgbToHsv(0, 0, 0).s === 0, '纯黑 s/v 为 0');
ok(Math.abs(u.rgbToHsv(255, 0, 0).h - 0) < 0.001, '纯红色相 0');
ok(Math.abs(u.rgbToHsv(0, 255, 0).h - 120) < 0.001, '纯绿色相 120');
ok(Math.abs(u.rgbToHsv(0, 0, 255).h - 240) < 0.001, '纯蓝色相 240');

/* ---------- 5. clamp / toCss ---------- */
ok(u.clamp(5, 0, 1) === 1, 'clamp 上界');
ok(u.clamp(-5, 0, 1) === 0, 'clamp 下界');
ok(u.clamp('abc', 0, 1) === 0, 'clamp 非数字');
ok(u.toCss({ r: 255, g: 0, b: 0 }, 1) === '#ff0000', '不透明输出 hex');
ok(u.toCss({ r: 255, g: 0, b: 0 }, 0.5) === 'rgba(255,0,0,0.5)', '半透明输出 rgba');
ok(u.toCss({ r: 0, g: 0, b: 0 }, 0) === 'rgba(0,0,0,0)', '全透明输出 rgba');
ok(u.toCss({ r: 1, g: 2, b: 3 }, 9) === '#010203', 'alpha 越界钳制');

/* ---------- 6. 静态一致性审查 ---------- */
var es6Patterns = [
  [/\s=>\s/, '箭头函数 =>'],
  [/`/, '模板字符串反引号'],
  [/\blet\s+[A-Za-z_$]/, 'let 声明'],
  [/\bconst\s+[A-Za-z_$]/, 'const 声明'],
  [/\bclass\s+[A-Za-z_$][\w$]*\s*\{/, 'class 声明'],
  [/\basync\s+function/, 'async function'],
  [/\bawait\s/, 'await'],
  [/\.\.\./, '扩展/剩余运算符']
];
es6Patterns.forEach(function (p) {
  ok(!p[0].test(src), 'ES5 合规：不含 ' + p[1]);
});

/* CSS 命名空间：所有样式行必须以 .jcp 开头，零全局污染 */
var cssLines = src.split('\n').filter(function (line) { return /^\s*'\./.test(line); });
ok(cssLines.length >= 40, 'CSS 规则条数 >= 40，实际 ' + cssLines.length);
cssLines.forEach(function (line) {
  ok(/^\s*'\.jcp/.test(line), 'CSS 命名空间 .jcp- : ' + line.replace(/^\s*/, '').slice(0, 46));
});

/* 公开方法齐全 */
var methods = ['getValue', 'getColor', 'setValue', 'show', 'hide', 'toggle', 'reset',
               'clear', 'enable', 'disable', 'option', 'destroy'];
methods.forEach(function (m) {
  if (m === 'getColor') {
    ok(/Picker\.prototype\.getColor\s*=/.test(src), '公开方法别名 getColor');
    return;
  }
  ok(new RegExp('Picker\\.prototype\\.' + m + '\\s*=\\s*function').test(src), '公开方法 ' + m);
});

/* 事件契约齐全 */
['change', 'show', 'hide', 'select', 'clear', 'destroy'].forEach(function (e) {
  ok(src.indexOf("'jcp:" + e + "'") !== -1, '事件 jcp:' + e);
});

/* 生命周期 / 隔离契约 */
ok(/\$\.fn\.jColorPicker\s*=\s*function/.test(src), '注册 $.fn.jColorPicker');
ok(/\$\.fn\.jColorPicker\.defaults\s*=\s*DEFAULTS/.test(src), '暴露可全局修改的 defaults');
ok(/\$\.jColorPicker\s*=\s*API/.test(src), '暴露 $.jColorPicker');
ok(/this\.ns\s*=\s*'\.jcp'\s*\+\s*this\.uid/.test(src), '每实例独立事件命名空间');
ok(/\$\(document\)\.off\(this\.ns\)/.test(src), 'destroy 解绑 document');
ok(/this\.\$el\.off\(this\.ns\)/.test(src), 'destroy 解绑目标元素');
ok(/removeData\(DATA_KEY\)/.test(src), 'destroy 清除实例缓存');
ok(/silent\s*===\s*true/.test(src), 'setValue 的 silent 参数生效');
ok(/_applyVisibility/.test(src), '可见性统一由 _applyVisibility 管理');
ok(/injectStyles\(\)/.test(src), 'CSS 懒注入');
ok(/STYLE_ID/.test(src) && /getElementById\(STYLE_ID\)/.test(src), '样式只注入一次');
ok(/window\.EyeDropper/.test(src), '屏幕吸管能力检测');
ok(/getBoundingClientRect/.test(src), '拖拽使用视口坐标');
ok(/typeof module === 'object' && module\.exports/.test(src), 'UMD 导出');
/* 回归守卫：以下是浏览器端集成自检抓出过的真实缺陷 */
ok(!/val\('#'\s*\+\s*hex/.test(src), 'HEX 输入框不重复拼接 # 前缀');
ok(/this\._endDrag\(true\)/.test(src), 'destroy 不补发 change 事件');
ok(/_lastCommitted = this\.getValue\(\)\.css/.test(src), 'clear 后不重复触发 change 事件');

/* ---------- 汇总 ---------- */
console.log('PASS  ' + passed + ' checks');
console.log('  - 颜色转换往返：' + (2000 + hsvCount) + ' 组');
console.log('  - 解析写法：' + cases.length + ' 种');
console.log('  - ES5 / 命名空间 / API / 生命周期契约：全部通过');
