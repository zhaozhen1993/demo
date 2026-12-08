/*!
 * jColorPicker - jQuery 颜色选择插件 v1.0.0
 * ------------------------------------------------------------
 * 参考设计：SV 二维取色面板 / 色相条 / 当前色预览 / 吸管 /
 *          R-G-B 数值输入 / HEX 输入 / 预置色块 / 底部工具条
 *
 * 特性：
 *  - 单文件、零依赖（除 jQuery >= 1.7），CSS 自动注入，无需额外引 css
 *  - 严格 ES5 语法，兼容老项目；全部选择器带 .jcp- 命名空间，不污染全局
 *  - 多实例隔离：事件命名空间 .jcpN，互不干扰，可安全 destroy
 *  - 鼠标 / 触摸拖拽，HSV 内部模型，RGB / HEX / HSL 无关转换全内置
 *  - 支持 inline 内嵌、dropdown 下拉、屏幕吸管、透明度、自定义色块、深浅色主题
 *
 * 用法：
 *  $('#color').jColorPicker({ color: '#ff0000', onChange: function(c, inst){} });
 *  $('#color').jColorPicker('setValue', '#00a0ff');
 *  $('#color').jColorPicker('getValue');   // -> { hex, hexa, rgb, hsv, alpha, css, rgba }
 *  $('#color').jColorPicker('show'|'hide'|'destroy'|'reset'|'clear'|'disable'|'enable');
 *  $('#color').jColorPicker('option', 'showAlpha', true);
 *
 * 事件（绑定在目标元素上）：
 *  jcp:change  jcp:show  jcp:hide  jcp:select  jcp:clear  jcp:destroy
 *
 * 最低支持：jQuery 1.7+ / IE10+（IE9 及以下无 CSS 渐变，面板仍可用但无色带渐变）
 */
(function (root, factory) {
  'use strict';
  var jq = (typeof window !== 'undefined' && window.jQuery) ? window.jQuery : null;
  if (typeof module === 'object' && module.exports) {
    // Node 环境：导出纯工具对象，便于做算法自测；不触碰 DOM
    module.exports = factory(jq);
  } else {
    factory(root.jQuery);
  }
}(typeof self !== 'undefined' ? self : this, function ($) {
  'use strict';

  var VERSION = '1.0.0';
  var DATA_KEY = 'jColorPicker';
  var STYLE_ID = 'jcp-styles';
  var UID = 0;

  /* ============================================================
   * 一、颜色工具（纯函数，可单独在 Node 下使用）
   * ============================================================ */
  function clamp(n, min, max) {
    n = Number(n);
    if (isNaN(n)) { n = min; }
    return n < min ? min : (n > max ? max : n);
  }

  function toHex2(n) {
    var s = clamp(Math.round(n), 0, 255).toString(16);
    return s.length < 2 ? '0' + s : s;
  }

  function hsvToRgb(h, s, v) {
    h = ((Number(h) % 360) + 360) % 360;
    s = clamp(s, 0, 1);
    v = clamp(v, 0, 1);
    var c = v * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = v - c;
    var r = 0, g = 0, b = 0;
    var seg = Math.floor(h / 60);
    if (seg === 0) { r = c; g = x; b = 0; }
    else if (seg === 1) { r = x; g = c; b = 0; }
    else if (seg === 2) { r = 0; g = c; b = x; }
    else if (seg === 3) { r = 0; g = x; b = c; }
    else if (seg === 4) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255)
    };
  }

  function rgbToHsv(r, g, b) {
    r = clamp(r, 0, 255) / 255;
    g = clamp(g, 0, 255) / 255;
    b = clamp(b, 0, 255) / 255;
    var max = Math.max(r, g, b);
    var min = Math.min(r, g, b);
    var d = max - min;
    var h = 0;
    var s = max === 0 ? 0 : d / max;
    var v = max;
    if (d !== 0) {
      if (max === r) { h = 60 * (((g - b) / d) % 6); }
      else if (max === g) { h = 60 * ((b - r) / d + 2); }
      else { h = 60 * ((r - g) / d + 4); }
      if (h < 0) { h += 360; }
    }
    return { h: h, s: s, v: v };
  }

  function rgbToHex(rgb) {
    return '#' + toHex2(rgb.r) + toHex2(rgb.g) + toHex2(rgb.b);
  }

  function hexToRgb(hex) {
    var s = String(hex == null ? '' : hex).replace(/^\s+|\s+$/g, '').replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(s)) {
      s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    }
    if (!/^[0-9a-fA-F]{6}$/.test(s)) { return null; }
    return {
      r: parseInt(s.substr(0, 2), 16),
      g: parseInt(s.substr(2, 2), 16),
      b: parseInt(s.substr(4, 2), 16)
    };
  }

  var NAMED = {
    transparent: '#000000', black: '#000000', white: '#ffffff', red: '#ff0000',
    green: '#008000', blue: '#0000ff', yellow: '#ffff00', cyan: '#00ffff',
    aqua: '#00ffff', magenta: '#ff00ff', fuchsia: '#ff00ff', gray: '#808080',
    grey: '#808080', silver: '#c0c0c0', maroon: '#800000', olive: '#808000',
    navy: '#000080', purple: '#800080', teal: '#008080', lime: '#00ff00',
    orange: '#ffa500', pink: '#ffc0cb'
  };

  /** 把任意常见颜色写法解析成统一结构 */
  function parseColor(input) {
    var str = String(input == null ? '' : input).replace(/^\s+|\s+$/g, '');
    if (!str) { return null; }
    var rgb = null;
    var alpha = 1;
    var m;

    var isHex = /^#/.test(str) ||
      /^([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(str);
    if (isHex) {
      var hexStr = str.replace(/^#/, '');
      if (/^[0-9a-fA-F]{8}$/.test(hexStr)) {
        alpha = parseInt(hexStr.substr(6, 2), 16) / 255;
        hexStr = hexStr.substr(0, 6);
      } else if (/^[0-9a-fA-F]{4}$/.test(hexStr)) {
        alpha = parseInt(hexStr.charAt(3) + hexStr.charAt(3), 16) / 255;
        hexStr = hexStr.substr(0, 3);
      }
      rgb = hexToRgb(hexStr);
    } else if (/^rgba?\(/i.test(str)) {
      m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+%?)\s*)?\)/i.exec(str);
      if (m) {
        rgb = { r: clamp(m[1], 0, 255), g: clamp(m[2], 0, 255), b: clamp(m[3], 0, 255) };
        if (m[4] !== undefined) {
          alpha = /%$/.test(m[4]) ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
          alpha = clamp(alpha, 0, 1);
        }
      }
    } else {
      var key = str.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(NAMED, key)) {
        rgb = hexToRgb(NAMED[key]);
        if (key === 'transparent') { alpha = 0; }
      }
    }
    if (!rgb) { return null; }
    rgb.r = Math.round(rgb.r);
    rgb.g = Math.round(rgb.g);
    rgb.b = Math.round(rgb.b);
    var hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    return {
      rgb: rgb,
      hsv: hsv,
      alpha: alpha,
      hex: rgbToHex(rgb),
      css: toCss(rgb, alpha)
    };
  }

  function toCss(rgb, alpha) {
    var a = clamp(Math.round(clamp(alpha, 0, 1) * 100) / 100, 0, 1);
    if (a >= 1) { return rgbToHex(rgb); }
    return 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + a + ')';
  }

  function copyHsv(hsv) { return { h: hsv.h, s: hsv.s, v: hsv.v }; }

  var Util = {
    clamp: clamp,
    hsvToRgb: hsvToRgb,
    rgbToHsv: rgbToHsv,
    rgbToHex: rgbToHex,
    hexToRgb: hexToRgb,
    parseColor: parseColor,
    toCss: toCss
  };

  /* ============================================================
   * 二、默认配置 / 图标 / 样式
   * ============================================================ */
  var DEFAULT_SWATCHES = [
    '#000000', '#333333', '#666666', '#999999', '#cccccc', '#ffffff',
    '#f44336', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', '#2196f3',
    '#03a9f4', '#00bcd4', '#009688', '#4caf50', '#8bc34a', '#cddc39',
    '#ffeb3b', '#ffc107', '#ff9800', '#ff5722', '#795548', '#607d8b'
  ];

  var DEFAULTS = {
    color: null,              // 初始色；默认取 input.value / data-color，再兜底 #000000
    inline: false,            // true = 内嵌常驻，不弹出不定位
    appendTo: null,           // 面板挂载点，默认 document.body
    zIndex: 9999,
    theme: 'light',           // 'light' | 'dark'
    showPreview: true,
    showHue: true,
    showAlpha: false,
    showRgb: true,
    showHex: true,
    showSwatches: true,
    showTools: true,
    eyeDropper: true,         // 浏览器支持 EyeDropper 时才显示
    swatches: DEFAULT_SWATCHES,
    closeOnOutside: true,
    closeOnSelect: false,     // 点击色块后是否关闭
    triggerChange: true,      // 结束时触发原生 change
    live: true,               // 拖动时实时回写 input 并触发 onChange
    format: null,             // function(color){ return '写入 input 的字符串' }
    onChange: null,
    onShow: null,
    onHide: null,
    onSelect: null
  };

  function svg(path) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + path + '</svg>';
  }

  var ICONS = {
    eyedropper: svg('<path d="M18 2l4 4-9.5 9.5-4-4L18 2z"/><path d="M8.5 11.5l-5 5L2 21l4.5-1.5 5-5"/><path d="M14 6l4 4"/>'),
    reset: svg('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3 8.5"/><path d="M3 3.5v5h5"/>'),
    clear: svg('<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>'),
    copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'),
    ok: svg('<path d="M4 12.5l5 5L20 6.5"/>')
  };

  var HUE_GRADIENT =
    '#f00 0%,#ff0 16.66%,#0f0 33.33%,#0ff 50%,#00f 66.66%,#f0f 83.33%,#f00 100%';

  var CSS = [
    /* 容器 */
    '.jcp-panel{position:absolute;left:0;top:0;width:280px;background:#fff;border:1px solid #e2e5e9;border-radius:10px;box-shadow:0 10px 30px rgba(24,32,48,.18);color:#2b2f36;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",Arial,sans-serif;font-size:12px;line-height:1.4;z-index:9999;overflow:hidden;-webkit-user-select:none;-moz-user-select:none;-ms-user-select:none;user-select:none}',
    '.jcp-panel *{box-sizing:border-box}',
    '.jcp-panel button{font-family:inherit;font-size:inherit;color:inherit}',
    '.jcp-panel.jcp-inline{position:static;width:100%;box-shadow:none;border-radius:8px}',
    '.jcp-panel.jcp-hidden{display:none}',
    '.jcp-panel.jcp-disabled{opacity:.5;pointer-events:none}',
    '.jcp-panel.jcp-theme-dark{background:#23262d;border-color:#3a3f49;color:#e6e8eb}',
    '.jcp-theme-dark .jcp-row{border-top-color:#343943}',
    '.jcp-theme-dark .jcp-num,.jcp-theme-dark .jcp-hex{background:#2c3038;border-color:#434955;color:#e6e8eb}',
    '.jcp-theme-dark .jcp-icon:hover{background:#333842;border-color:#454b57}',
    '.jcp-theme-dark .jcp-tools{background:#1e2127}',
    '.jcp-theme-dark .jcp-field-label,.jcp-theme-dark .jcp-hex-label{color:#9299a5}',
    /* 通用棋盘格（透明色底） */
    '.jcp-checker{background-color:#fff;background-image:-webkit-linear-gradient(45deg,#d9dce1 25%,transparent 25%),-webkit-linear-gradient(-45deg,#d9dce1 25%,transparent 25%),-webkit-linear-gradient(45deg,transparent 75%,#d9dce1 75%),-webkit-linear-gradient(-45deg,transparent 75%,#d9dce1 75%);background-image:linear-gradient(45deg,#d9dce1 25%,transparent 25%),linear-gradient(-45deg,#d9dce1 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d9dce1 75%),linear-gradient(-45deg,transparent 75%,#d9dce1 75%);background-size:10px 10px;background-position:0 0,0 5px,5px -5px,-5px 0}',
    /* SV 二维面板 */
    '.jcp-sv{position:relative;height:150px;background:#f00;cursor:crosshair;overflow:hidden}',
    '.jcp-sv-white,.jcp-sv-black{position:absolute;top:0;right:0;bottom:0;left:0}',
    '.jcp-sv-white{background:-webkit-linear-gradient(left,#fff,rgba(255,255,255,0));background:linear-gradient(to right,#fff,rgba(255,255,255,0))}',
    '.jcp-sv-black{background:-webkit-linear-gradient(bottom,#000,rgba(0,0,0,0));background:linear-gradient(to top,#000,rgba(0,0,0,0))}',
    '.jcp-sv-cursor{position:absolute;width:14px;height:14px;margin:-8px 0 0 -8px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.35),0 1px 4px rgba(0,0,0,.35);pointer-events:none}',
    /* 行 */
    '.jcp-row{padding:10px 12px;border-top:1px solid #eef0f2}',
    '.jcp-huerow{display:table;width:100%;padding:12px}',
    '.jcp-preview,.jcp-hue-track{display:table-cell;vertical-align:middle}',
    '.jcp-preview{width:44px;height:44px;padding:3px;border:1px solid rgba(0,0,0,.12);border-radius:50%;box-shadow:0 1px 3px rgba(0,0,0,.08)}',
    '.jcp-preview-fill{display:block;width:100%;height:100%;border-radius:50%}',
    '.jcp-hue-track{padding-left:12px}',
    '.jcp-hue{position:relative;height:14px;border:1px solid rgba(0,0,0,.08);border-radius:7px;cursor:ew-resize;background:-webkit-linear-gradient(left,' + HUE_GRADIENT + ');background:linear-gradient(to right,' + HUE_GRADIENT + ')}',
    '.jcp-hue-cursor,.jcp-alpha-cursor{position:absolute;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.25),0 1px 3px rgba(0,0,0,.3);pointer-events:none}',
    '.jcp-alpha{position:relative;height:12px;margin-top:10px;border:1px solid rgba(0,0,0,.08);border-radius:6px;overflow:hidden;cursor:ew-resize}',
    '.jcp-alpha-bg{position:absolute;top:0;right:0;bottom:0;left:0}',
    '.jcp-alpha-cursor{width:16px;height:16px;margin:-8px 0 0 -8px;background:#fff}',
    /* 吸管 + RGB */
    '.jcp-rgbrow{display:table;width:100%}',
    '.jcp-eyedropper-cell{display:table-cell;width:34px;vertical-align:top;padding-right:6px}',
    '.jcp-rgb{display:table;width:100%;table-layout:fixed}',
    '.jcp-field{display:table-cell;padding:0 4px;text-align:center}',
    '.jcp-field:first-child{padding-left:0}',
    '.jcp-field:last-child{padding-right:0}',
    '.jcp-num,.jcp-hex{width:100%;height:34px;border:1px solid #dcdfe6;border-radius:5px;background:#fff;text-align:center;font:inherit;font-size:14px;color:#2b2f36;outline:none}',
    '.jcp-num:focus,.jcp-hex:focus{border-color:#4b8cff;box-shadow:0 0 0 2px rgba(75,140,255,.15)}',
    '.jcp-num::-webkit-inner-spin-button,.jcp-num::-webkit-outer-spin-button{opacity:.5}',
    '.jcp-field-label{margin-top:5px;font-size:12px;color:#8a9099;letter-spacing:.5px}',
    /* HEX */
    '.jcp-hexrow{display:table;width:100%}',
    '.jcp-hexwrap{display:table-cell}',
    '.jcp-hex{text-align:left;padding:0 10px;letter-spacing:.6px;text-transform:uppercase}',
    '.jcp-hex-label{display:table-cell;width:42px;padding-left:8px;text-align:right;vertical-align:middle;color:#8a9099;font-size:12px}',
    /* 色块 */
    '.jcp-swatches{font-size:0;line-height:0;max-height:108px;overflow-y:auto}',
    '.jcp-swatch{display:inline-block;width:22px;height:22px;margin:0 6px 6px 0;padding:0;border:1px solid rgba(0,0,0,.12);border-radius:4px;cursor:pointer;vertical-align:top;overflow:hidden}',
    '.jcp-swatch:hover{outline:2px solid rgba(75,140,255,.45);outline-offset:1px}',
    '.jcp-swatch.is-active{box-shadow:0 0 0 2px #fff,0 0 0 3px #4b8cff}',
    '.jcp-swatch-fill{display:block;width:100%;height:100%}',
    /* 工具条 */
    '.jcp-tools{display:table;width:100%;padding:8px 12px;background:#fafbfc}',
    '.jcp-tools-left,.jcp-tools-right{display:table-cell;vertical-align:middle}',
    '.jcp-tools-right{text-align:right}',
    '.jcp-icon{display:inline-block;width:28px;height:28px;margin:0 2px;padding:5px;border:1px solid transparent;border-radius:5px;background:transparent;cursor:pointer;vertical-align:middle;line-height:0}',
    '.jcp-icon:hover{background:#eef1f6;border-color:#dfe3e9}',
    '.jcp-icon svg{display:block;width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
    '.jcp-icon.jcp-ok{color:#2f7cf6}',
    '.jcp-icon.is-done{color:#19a974}',
    '.jcp-icon.is-off{display:none}'
  ];

  var stylesInjected = false;
  function injectStyles() {
    if (stylesInjected || typeof document === 'undefined') { return; }
    if (document.getElementById && document.getElementById(STYLE_ID)) {
      stylesInjected = true;
      return;
    }
    var style = document.createElement('style');
    style.type = 'text/css';
    style.id = STYLE_ID;
    var css = CSS.join('\n');
    if (style.styleSheet) { style.styleSheet.cssText = css; }
    else { style.appendChild(document.createTextNode(css)); }
    var head = document.getElementsByTagName('head')[0] || document.documentElement;
    head.appendChild(style);
    stylesInjected = true;
  }

  /* ============================================================
   * 三、DOM 构建
   * ============================================================ */
  function buildHtml(o) {
    var html = [];
    html.push('<div class="jcp-panel jcp-theme-' + o.theme + (o.inline ? ' jcp-inline' : '') + '" role="dialog" aria-label="颜色选择器" tabindex="-1">');

    /* 1. SV 面板 */
    html.push('<div class="jcp-sv">' +
      '<div class="jcp-sv-white"></div><div class="jcp-sv-black"></div>' +
      '<div class="jcp-sv-cursor"></div></div>');

    /* 所有区块始终构建，由 _applyVisibility() 控制显隐 —— 保证 option() 可动态开关 */
    /* 2. 当前色预览 + 色相条 + 透明度条 */
    html.push('<div class="jcp-row jcp-huerow">');
    html.push('<div class="jcp-preview jcp-checker"><span class="jcp-preview-fill"></span></div>');
    html.push('<div class="jcp-hue-track">');
    html.push('<div class="jcp-hue"><div class="jcp-hue-cursor"></div></div>');
    html.push('<div class="jcp-alpha jcp-checker"><div class="jcp-alpha-bg"></div><div class="jcp-alpha-cursor"></div></div>');
    html.push('</div></div>');

    /* 3. 吸管 + R/G/B */
    html.push('<div class="jcp-row jcp-rgbrow">');
    html.push('<div class="jcp-eyedropper-cell">' +
      '<button type="button" class="jcp-icon jcp-eyedropper is-off" data-act="eyedropper" title="屏幕取色" aria-label="屏幕取色">' +
      ICONS.eyedropper + '</button></div>');
    html.push('<div class="jcp-rgb">');
    html.push(field('r', 'R'));
    html.push(field('g', 'G'));
    html.push(field('b', 'B'));
    html.push('</div></div>');

    /* 4. HEX */
    html.push('<div class="jcp-row jcp-hexrow">' +
      '<div class="jcp-hexwrap"><input type="text" class="jcp-hex" maxlength="9" spellcheck="false" autocomplete="off" aria-label="HEX 颜色值"></div>' +
      '<span class="jcp-hex-label">HEX</span></div>');

    /* 5. 预置色块 */
    html.push('<div class="jcp-row jcp-swatchesrow"><div class="jcp-swatches"></div></div>');

    /* 6. 工具条 */
    html.push('<div class="jcp-row jcp-tools">' +
      '<div class="jcp-tools-left">' +
        '<button type="button" class="jcp-icon" data-act="reset" title="重置为初始颜色" aria-label="重置">' + ICONS.reset + '</button>' +
        '<button type="button" class="jcp-icon" data-act="clear" title="清空" aria-label="清空">' + ICONS.clear + '</button>' +
      '</div>' +
      '<div class="jcp-tools-right">' +
        '<button type="button" class="jcp-icon" data-act="copy" title="复制 HEX" aria-label="复制 HEX">' + ICONS.copy + '</button>' +
        '<button type="button" class="jcp-icon jcp-ok" data-act="ok" title="确定" aria-label="确定">' + ICONS.ok + '</button>' +
      '</div></div>');
    html.push('</div>');
    return html.join('');
  }

  function field(ch, label) {
    return '<div class="jcp-field">' +
      '<input type="number" class="jcp-num" data-ch="' + ch + '" min="0" max="255" step="1" value="0" aria-label="' + label + ' 通道">' +
      '<div class="jcp-field-label">' + label + '</div></div>';
  }

  function eventPoint(e) {
    var oe = (e && e.originalEvent) ? e.originalEvent : e;
    var t = (oe && oe.touches && oe.touches.length) ? oe.touches[0] :
            (oe && oe.changedTouches && oe.changedTouches.length) ? oe.changedTouches[0] : null;
    return t ? { x: t.clientX, y: t.clientY } : { x: (oe && oe.clientX) || 0, y: (oe && oe.clientY) || 0 };
  }

  function rectOf(el) {
    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: el.offsetWidth, height: el.offsetHeight };
    return {
      left: r.left, top: r.top,
      width: r.width || el.offsetWidth || 1,
      height: r.height || el.offsetHeight || 1
    };
  }

  function copyText(text, done) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      return;
    }
    var ok = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (err) { ok = false; }
    done(ok);
  }

  /* ============================================================
   * 四、实例
   * ============================================================ */
  function Picker(el, options) {
    this.uid = ++UID;
    this.ns = '.jcp' + this.uid;
    this.dragNs = '.jcpdrag' + this.uid;
    this.el = el;
    this.$el = $(el);
    this.opts = $.extend({}, $.fn.jColorPicker.defaults, options || {});
    this.opts.theme = this.opts.theme === 'dark' ? 'dark' : 'light';
    this.opts.swatches = (this.opts.swatches || []).slice(0);
    this.visible = false;
    this.disabled = false;
    this._writing = false;
    this._drag = null;
    this.hsv = { h: 0, s: 0, v: 0 };
    this.alpha = 1;
    this.initial = { hsv: { h: 0, s: 0, v: 0 }, alpha: 1 };
    this._lastCommitted = '';

    injectStyles();
    this._build();
    this._bind();

    var init = this.opts.color !== null && this.opts.color !== undefined
      ? this.opts.color
      : (this.$el.is(':input') ? this.$el.val() : this.$el.attr('data-color'));
    var parsed = Util.parseColor(init) || Util.parseColor('#000000');
    this.initial = { hsv: copyHsv(parsed.hsv), alpha: parsed.alpha };
    this._apply(parsed.hsv, parsed.alpha, true);
    this._lastCommitted = this.getValue().css;
    this.$el.attr('aria-haspopup', 'dialog');
  }

  Picker.prototype._build = function () {
    var o = this.opts;
    this.$panel = $(buildHtml(o));
    this.$panel.css('z-index', o.zIndex);
    if (!o.inline) { this.$panel.addClass('jcp-hidden'); }

    var host = o.appendTo ? $(o.appendTo).first() : $('body');
    if (!host.length) { host = $('body'); }
    this.$host = host;
    if (o.inline) { this.$el.append(this.$panel); }
    else { host.append(this.$panel); }

    var p = this.$panel;
    this.$sv = p.find('.jcp-sv');
    this.$svCursor = p.find('.jcp-sv-cursor');
    this.$hue = p.find('.jcp-hue');
    this.$hueCursor = p.find('.jcp-hue-cursor');
    this.$alpha = p.find('.jcp-alpha');
    this.$alphaBg = p.find('.jcp-alpha-bg');
    this.$alphaCursor = p.find('.jcp-alpha-cursor');
    this.$preview = p.find('.jcp-preview-fill');
    this.$nums = p.find('.jcp-num');
    this.$hex = p.find('.jcp-hex');
    this.$swatches = p.find('.jcp-swatches');
    this.$rgbRow = p.find('.jcp-rgbrow');
    this.$hexRow = p.find('.jcp-hexrow');
    this.$swatchRow = p.find('.jcp-swatchesrow');
    this.$tools = p.find('.jcp-tools');

    this._applyVisibility();
    this._buildSwatches();
  };

  Picker.prototype._buildSwatches = function () {
    var list = this.opts.swatches || [];
    var html = [];
    for (var i = 0; i < list.length; i++) {
      var c = Util.parseColor(list[i]);
      if (!c) { continue; }
      html.push('<button type="button" class="jcp-swatch jcp-checker" data-color="' + c.hex +
        '" title="' + c.hex + '" aria-label="选择 ' + c.hex + '">' +
        '<span class="jcp-swatch-fill" style="background:' + c.css + '"></span></button>');
    }
    this.$swatches.html(html.join(''));
  };

  Picker.prototype._applyVisibility = function () {
    var o = this.opts;
    this.$panel.find('.jcp-preview').toggle(!!o.showPreview);
    this.$hue.toggle(!!o.showHue);
    this.$alpha.toggle(!!o.showAlpha);
    this.$rgbRow.toggle(!!o.showRgb);
    this.$hexRow.toggle(!!o.showHex);
    this.$swatchRow.toggle(!!o.showSwatches);
    this.$tools.toggle(!!o.showTools);
    if (o.eyeDropper && typeof window !== 'undefined' && window.EyeDropper) {
      this.$panel.find('.jcp-eyedropper').removeClass('is-off');
    } else {
      this.$panel.find('.jcp-eyedropper').addClass('is-off');
    }
  };

  Picker.prototype._bind = function () {
    var self = this;
    var ns = this.ns;

    /* 目标元素：点击/聚焦打开；手动输入同步；_writing 防回环 */
    this.$el.on('click' + ns + ' focus' + ns, function () { self.show(); });
    this.$el.on('input' + ns + ' change' + ns, function () {
      if (self._writing) { return; }
      var val = self.$el.is(':input') ? self.$el.val() : self.$el.attr('data-color');
      self.setValue(val, true);
    });

    /* 拖拽 SV / Hue / Alpha */
    this.$panel.on('mousedown' + ns + ' touchstart' + ns, '.jcp-sv', function (e) { self._startDrag('sv', e); });
    this.$panel.on('mousedown' + ns + ' touchstart' + ns, '.jcp-hue', function (e) { self._startDrag('hue', e); });
    this.$panel.on('mousedown' + ns + ' touchstart' + ns, '.jcp-alpha', function (e) { self._startDrag('alpha', e); });

    /* RGB 数值输入 */
    this.$panel.on('input' + ns + ' change' + ns, '.jcp-num', function () {
      var r = parseFloat(self.$panel.find('.jcp-num[data-ch="r"]').val());
      var g = parseFloat(self.$panel.find('.jcp-num[data-ch="g"]').val());
      var b = parseFloat(self.$panel.find('.jcp-num[data-ch="b"]').val());
      if (isNaN(r) || isNaN(g) || isNaN(b)) { return; }
      self._setRgb({ r: clamp(r, 0, 255), g: clamp(g, 0, 255), b: clamp(b, 0, 255) });
    });

    /* HEX 输入 */
    this.$panel.on('input' + ns + ' change' + ns, '.jcp-hex', function () {
      var raw = String($(this).val() || '').replace(/^\s+|\s+$/g, '');
      var body = raw.replace(/^#/, '');
      if (!/^([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(body)) { return; }
      var c = Util.parseColor(raw);
      if (c) { self._setParsed(c); }
    });
    this.$panel.on('keydown' + ns, '.jcp-hex', function (e) {
      if (e.which === 13) { e.preventDefault(); $(this).trigger('change'); }
    });

    /* 色块 */
    this.$panel.on('click' + ns, '.jcp-swatch', function () {
      self.setValue($(this).attr('data-color'), false);
      self._commit();
      if (self.opts.closeOnSelect) { self.hide(); }
    });

    /* 工具条 */
    this.$panel.on('click' + ns, '[data-act]', function () {
      var act = $(this).attr('data-act');
      self._action(act, this);
    });

    /* 面板内点击不触发外部关闭；阻止拖拽时选中文本 */
    this.$panel.on('mousedown' + ns, function (e) { e.stopPropagation(); });

    /* 外部点击 / Esc */
    $(document).on('mousedown' + ns + ' touchstart' + ns, function (e) {
      if (!self.visible || !self.opts.closeOnOutside || self.opts.inline) { return; }
      var t = e.target;
      if (!t) { return; }
      if (t === self.el || $.contains(self.el, t)) { return; }
      if (self.$panel[0] === t || $.contains(self.$panel[0], t)) { return; }
      self.hide();
    });
    $(document).on('keydown' + ns, function (e) {
      if (e.which === 27 && self.visible) { self.hide(); }
    });

    /* 视口变化时重新定位 */
    if (!this.opts.inline) {
      $(window).on('scroll' + ns + ' resize' + ns, function () {
        if (self.visible) { self._position(); }
      });
    }
  };

  Picker.prototype._action = function (act, btn) {
    var self = this;
    if (act === 'reset') {
      this._apply(this.initial.hsv, this.initial.alpha, false);
      this._commit();
    } else if (act === 'clear') {
      this._writing = true;
      if (this.$el.is(':input')) { this.$el.val(''); }
      else { this.$el.attr('data-color', ''); }
      this._writing = false;
      // 置为当前色，避免随后的 hide() -> _commit() 再补发一次 change
      this._lastCommitted = this.getValue().css;
      this.$el.trigger('jcp:clear', [this]);
      if (this.opts.triggerChange) { this.$el.trigger('change'); }
      this.hide();
    } else if (act === 'copy') {
      copyText(this.getValue().hex.toUpperCase(), function (ok) {
        if (!ok) { return; }
        $(btn).addClass('is-done');
        setTimeout(function () { $(btn).removeClass('is-done'); }, 900);
      });
    } else if (act === 'ok') {
      var c = this.getValue();
      this._commit();
      this.$el.trigger('jcp:select', [c, this]);
      if (typeof this.opts.onSelect === 'function') { this.opts.onSelect.call(this.el, c, this); }
      this.hide();
    } else if (act === 'eyedropper') {
      if (typeof window === 'undefined' || !window.EyeDropper) { return; }
      var ed = new window.EyeDropper();
      ed.open().then(function (result) {
        if (result && result.sRGBHex) {
          self.setValue(result.sRGBHex, false);
          self._commit();
        }
      }, function () { /* 用户取消，忽略 */ });
    }
  };

  /* ---------- 状态更新 ---------- */
  Picker.prototype._apply = function (hsv, alpha, silent) {
    this.hsv = {
      h: clamp(hsv.h, 0, 360),
      s: clamp(hsv.s, 0, 1),
      v: clamp(hsv.v, 0, 1)
    };
    this.alpha = clamp(alpha, 0, 1);
    this._render();
    if (!silent) { this._sync(); }
    return this;
  };

  Picker.prototype._setParsed = function (c, silent) {
    var hsv = copyHsv(c.hsv);
    // 灰阶 / 纯黑时保留原有色相与饱和度，避免 hue 光标跳回 0
    if (hsv.s === 0) { hsv.h = this.hsv.h; }
    if (hsv.v === 0) { hsv.h = this.hsv.h; hsv.s = this.hsv.s; }
    return this._apply(hsv, c.alpha, silent === true);
  };

  Picker.prototype._setRgb = function (rgb) {
    var hsv = Util.rgbToHsv(rgb.r, rgb.g, rgb.b);
    if (hsv.s === 0) { hsv.h = this.hsv.h; }
    if (hsv.v === 0) { hsv.h = this.hsv.h; hsv.s = this.hsv.s; }
    return this._apply(hsv, this.alpha, false);
  };

  Picker.prototype._render = function () {
    var h = this.hsv.h, s = this.hsv.s, v = this.hsv.v, a = this.alpha;
    var rgb = Util.hsvToRgb(h, s, v);
    var hex = Util.rgbToHex(rgb);
    var css = Util.toCss(rgb, a);
    var pureHex = Util.rgbToHex(Util.hsvToRgb(h, 1, 1));
    var active = typeof document !== 'undefined' ? document.activeElement : null;

    this.$sv.css('background-color', pureHex);
    this.$svCursor.css({ left: (s * 100) + '%', top: ((1 - v) * 100) + '%' });
    this.$hueCursor.css({ left: (h / 360 * 100) + '%', 'background-color': pureHex });
    this.$preview.css('background-color', css);

    if (this.$alpha.length) {
      var transparent = 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0)';
      var opaque = 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')';
      // 分两次赋值：老浏览器忽略不认识的标准语法，保留 -webkit- 版本，避免双层渐变叠加变暗
      this.$alphaBg.css('background-image', '-webkit-linear-gradient(left,' + transparent + ',' + opaque + ')');
      this.$alphaBg.css('background-image', 'linear-gradient(to right,' + transparent + ',' + opaque + ')');
      this.$alphaCursor.css({ left: (a * 100) + '%' });
    }

    /* 正在编辑的输入框不覆写，避免打断用户输入 */
    var channels = { r: rgb.r, g: rgb.g, b: rgb.b };
    this.$nums.each(function () {
      if (this !== active) { this.value = String(channels[$(this).attr('data-ch')]); }
    });
    if (this.$hex.length && this.$hex[0] !== active) {
      // rgbToHex() 已带 '#'，这里不要再补前缀
      this.$hex.val(hex.toUpperCase() + (this.opts.showAlpha && a < 1 ? toHex2(a * 255).toUpperCase() : ''));
    }

    /* 色块高亮 */
    var target = hex.toLowerCase();
    this.$swatches.find('.jcp-swatch').each(function () {
      var hit = String($(this).attr('data-color')).toLowerCase() === target;
      if (hit !== $(this).hasClass('is-active')) { $(this).toggleClass('is-active', hit); }
    });
    this.$panel.attr('data-color', hex);
  };

  Picker.prototype._writeTarget = function () {
    var c = this.getValue();
    var out = typeof this.opts.format === 'function' ? this.opts.format.call(this.el, c) : c.css;
    this._writing = true;
    if (this.$el.is(':input')) { this.$el.val(out); }
    else { this.$el.attr('data-color', out); }
    this._writing = false;
  };

  Picker.prototype._sync = function () {
    if (this.opts.live === false) { return; }
    this._writeTarget();
    var c = this.getValue();
    this.$el.trigger('input');
    this.$el.trigger('jcp:change', [c, this]);
    if (typeof this.opts.onChange === 'function') { this.opts.onChange.call(this.el, c, this); }
  };

  Picker.prototype._commit = function () {
    var css = this.getValue().css;
    var changed = css !== this._lastCommitted;
    if (changed && this.opts.live === false) {
      // 非实时模式：交互结束时一次性回写并补发回调
      this._writeTarget();
      var c = this.getValue();
      this.$el.trigger('jcp:change', [c, this]);
      if (typeof this.opts.onChange === 'function') { this.opts.onChange.call(this.el, c, this); }
    }
    if (changed && this.opts.triggerChange) { this.$el.trigger('change'); }
    if (changed) { this._lastCommitted = css; }
  };

  /* ---------- 拖拽 ---------- */
  Picker.prototype._startDrag = function (type, e) {
    var self = this;
    if (this.disabled) { return; }
    if (e.preventDefault) { e.preventDefault(); }
    var area = type === 'sv' ? this.$sv : (type === 'hue' ? this.$hue : this.$alpha);
    if (!area.length) { return; }
    this._drag = { type: type, rect: rectOf(area[0]) };
    this._moveDrag(eventPoint(e));

    $(document).on('mousemove' + this.dragNs + ' touchmove' + this.dragNs, function (ev) {
      if (ev.preventDefault) { ev.preventDefault(); }
      self._moveDrag(eventPoint(ev));
    });
    $(document).on('mouseup' + this.dragNs + ' touchend' + this.dragNs + ' touchcancel' + this.dragNs, function () {
      self._endDrag();
    });
  };

  Picker.prototype._moveDrag = function (p) {
    if (!this._drag) { return; }
    var r = this._drag.rect;
    var t = this._drag.type;
    var x = clamp((p.x - r.left) / r.width, 0, 1);
    var y = clamp((p.y - r.top) / r.height, 0, 1);
    if (t === 'sv') {
      this._apply({ h: this.hsv.h, s: x, v: 1 - y }, this.alpha, false);
    } else if (t === 'hue') {
      this._apply({ h: x * 360, s: this.hsv.s, v: this.hsv.v }, this.alpha, false);
    } else {
      this.alpha = x;
      this._render();
      this._sync();
    }
  };

  Picker.prototype._endDrag = function (silent) {
    $(document).off(this.dragNs);
    if (!this._drag) { return; }
    this._drag = null;
    if (!silent) { this._commit(); }
  };

  /* ---------- 定位 ---------- */
  Picker.prototype._position = function () {
    if (this.opts.inline) { return; }
    var $t = this.$el;
    var tOff = $t.offset() || { top: 0, left: 0 };
    var hOff = this.$host.offset() || { top: 0, left: 0 };
    var isBody = this.$host[0] && String(this.$host[0].nodeName).toLowerCase() === 'body';
    var hostTop = isBody ? 0 : hOff.top;
    var hostLeft = isBody ? 0 : hOff.left;
    var st = $(window).scrollTop() || 0;
    var sl = $(window).scrollLeft() || 0;
    var vh = $(window).height() || 768;
    var vw = $(window).width() || 1024;
    var ph = this.$panel.outerHeight() || 400;
    var pw = this.$panel.outerWidth() || 280;
    var th = $t.outerHeight() || 0;

    var vpTop = tOff.top - st;
    var vpLeft = tOff.left - sl;
    var below = vpTop + th + 6;
    var above = vpTop - ph - 6;
    var finalTop = (below + ph <= vh - 8 || above < 8) ? below : above;
    finalTop = clamp(finalTop, 8, Math.max(8, vh - ph - 8));
    var finalLeft = clamp(vpLeft, 8, Math.max(8, vw - pw - 8));

    this.$panel.css({
      top: (st + finalTop - hostTop) + 'px',
      left: (sl + finalLeft - hostLeft) + 'px'
    });
  };

  /* ---------- 对外方法 ---------- */
  Picker.prototype.getValue = function () {
    var rgb = Util.hsvToRgb(this.hsv.h, this.hsv.s, this.hsv.v);
    var hex = Util.rgbToHex(rgb);
    var a = clamp(Math.round(this.alpha * 100) / 100, 0, 1);
    var css = Util.toCss(rgb, a);
    return {
      hex: hex,
      hexa: hex + toHex2(this.alpha * 255),
      rgb: { r: rgb.r, g: rgb.g, b: rgb.b },
      r: rgb.r, g: rgb.g, b: rgb.b,
      hsv: copyHsv(this.hsv),
      h: Math.round(this.hsv.h), s: this.hsv.s, v: this.hsv.v,
      alpha: a, a: a,
      css: css,
      rgba: 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + a + ')'
    };
  };

  Picker.prototype.setValue = function (value, silent) {
    var c = Util.parseColor(value);
    if (!c) { this._render(); return this; }
    return this._setParsed(c, silent);
  };
  Picker.prototype.getColor = Picker.prototype.getValue;

  Picker.prototype.show = function () {
    if (this.disabled || this.visible || this.opts.inline) { return this; }
    this.visible = true;
    this.$panel.removeClass('jcp-hidden');
    this.$el.attr('aria-expanded', 'true');
    this._position();
    this.$el.trigger('jcp:show', [this]);
    if (typeof this.opts.onShow === 'function') { this.opts.onShow.call(this.el, this.getValue(), this); }
    return this;
  };

  Picker.prototype.hide = function () {
    if (!this.visible || this.opts.inline) { return this; }
    this.visible = false;
    this.$panel.addClass('jcp-hidden');
    this.$el.attr('aria-expanded', 'false');
    this._commit();
    this.$el.trigger('jcp:hide', [this]);
    if (typeof this.opts.onHide === 'function') { this.opts.onHide.call(this.el, this.getValue(), this); }
    return this;
  };

  Picker.prototype.toggle = function () {
    return this.visible ? this.hide() : this.show();
  };

  Picker.prototype.reset = function () {
    this._apply(this.initial.hsv, this.initial.alpha, false);
    this._commit();
    return this;
  };

  Picker.prototype.clear = function () {
    this._action('clear');
    return this;
  };

  Picker.prototype.enable = function () {
    this.disabled = false;
    this.$panel.removeClass('jcp-disabled');
    this.$el.removeAttr('aria-disabled');
    return this;
  };

  Picker.prototype.disable = function () {
    this.disabled = true;
    this.hide();
    this.$panel.addClass('jcp-disabled');
    this.$el.attr('aria-disabled', 'true');
    return this;
  };

  Picker.prototype.option = function (key, value) {
    if (key === undefined) { return $.extend({}, this.opts); }
    if (typeof key === 'object') {
      for (var k in key) {
        if (Object.prototype.hasOwnProperty.call(key, k)) { this.option(k, key[k]); }
      }
      return this;
    }
    if (value === undefined) { return this.opts[key]; }

    var visKeys = ['showPreview', 'showHue', 'showAlpha', 'showRgb', 'showHex',
                   'showSwatches', 'showTools', 'eyeDropper'];
    if (visKeys.indexOf(key) !== -1) {
      this.opts[key] = !!value;
      this._applyVisibility();
      this._render();
    } else if (key === 'swatches') {
      this.opts.swatches = (value || []).slice(0);
      this._buildSwatches();
      this._render();
    } else if (key === 'theme') {
      this.opts.theme = value === 'dark' ? 'dark' : 'light';
      this.$panel.removeClass('jcp-theme-light jcp-theme-dark').addClass('jcp-theme-' + this.opts.theme);
    } else if (key === 'zIndex') {
      this.opts.zIndex = value;
      this.$panel.css('z-index', value);
    } else if (key === 'color') {
      this.setValue(value, true);
    } else {
      this.opts[key] = value;
    }
    if (this.visible) { this._position(); }
    return this;
  };

  Picker.prototype.destroy = function () {
    // 销毁途中不补发业务事件，只做清理
    this._endDrag(true);
    $(document).off(this.ns);
    $(window).off(this.ns);
    this.$el.off(this.ns);
    this.$panel.off(this.ns);
    this.$panel.remove();
    this.$el.removeData(DATA_KEY);
    this.$el.removeAttr('aria-haspopup aria-expanded aria-disabled');
    this.$el.trigger('jcp:destroy', [this]);
    return this;
  };

  /* ============================================================
   * 五、注册到 jQuery
   * ============================================================ */
  var API = {
    version: VERSION,
    util: Util,
    defaults: DEFAULTS,
    instance: function (el) { return $(el).data(DATA_KEY); }
  };

  if (!$ || !$.fn || !$.fn.jquery) {
    if (typeof window !== 'undefined' && window.document && typeof console !== 'undefined' && console.warn) {
      console.warn('[jColorPicker] 需要先引入 jQuery (>= 1.7)');
    }
    return API;
  }
  var ver = String($.fn.jquery).split('.');
  var major = parseInt(ver[0], 10) || 0;
  var minor = parseInt(ver[1], 10) || 0;
  if (major < 1 || (major === 1 && minor < 7)) {
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[jColorPicker] 需要 jQuery >= 1.7，当前为 ' + $.fn.jquery);
    }
    return API;
  }

  $.fn.jColorPicker = function (first) {
    var args = Array.prototype.slice.call(arguments, 1);
    var result;

    if (typeof first === 'string') {
      var isGetter = (first === 'getValue' || first === 'getColor' ||
                      (first === 'option' && args.length < 2));
      this.each(function () {
        var inst = $(this).data(DATA_KEY);
        if (!inst) { return; }
        var fn = inst[first];
        if (typeof fn !== 'function') {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[jColorPicker] 未知方法：' + first);
          }
          return;
        }
        var r = fn.apply(inst, args);
        if (isGetter && result === undefined) { result = r; }
      });
      return result !== undefined ? result : this;
    }

    var opts = $.extend({}, $.fn.jColorPicker.defaults, (first && typeof first === 'object') ? first : {});
    return this.each(function () {
      var $t = $(this);
      var old = $t.data(DATA_KEY);
      if (old) { old.destroy(); }
      $t.data(DATA_KEY, new Picker(this, $.extend({}, opts)));
    });
  };
  $.fn.jColorPicker.defaults = DEFAULTS;
  $.fn.jColorPicker.Constructor = Picker;
  $.jColorPicker = API;

  return API;
}));
