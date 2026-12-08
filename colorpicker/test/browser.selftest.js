/*!
 * jColorPicker 浏览器端集成自检（真实 jQuery + 真实 DOM）
 * 由 demo.html 引入；调用 window.jcpSelfTest() 返回：
 *   { passed: Number, failed: Number, lines: [['PASS'|'FAIL', 说明], ...] }
 *
 * 覆盖：样式注入 / 结构 / 初始化 / 双向同步 / 事件 / option / 多实例隔离 /
 *       inline / show-hide / destroy 后的 DOM 与事件残留。
 */
(function ($, win, doc) {
  'use strict';

  function unavailable() {
    return {
      passed: 0,
      failed: 1,
      lines: [['FAIL', 'jQuery 或 jquery.colorpicker.js 未正确加载']]
    };
  }

  win.jcpSelfTest = function () {
    if (!$ || !$.fn || !$.fn.jColorPicker) { return unavailable(); }

    var lines = [];
    var passed = 0;
    var failed = 0;
    var baseline = $('.jcp-panel').length;
    var $box = $('<div>').css({ position: 'fixed', left: '-9999px', top: '0', width: '200px' }).appendTo(doc.body);
    var $in = $('<input type="text">').val('#ff0000').appendTo($box);
    var $in2 = null;
    var $host = null;
    var changeCount = 0;
    var nsList = [];

    function ok(cond, msg) {
      if (cond) { passed++; lines.push(['PASS', msg]); }
      else { failed++; lines.push(['FAIL', msg]); }
    }
    function eq(actual, expected, msg) {
      ok(actual === expected, msg + ' [得到 ' + actual + '，期望 ' + expected + ']');
    }
    function nsClean(target) {
      var dataApi = $._data || $.data;
      var evs = dataApi(target, 'events') || {};
      var leaked = false;
      for (var type in evs) {
        if (!Object.prototype.hasOwnProperty.call(evs, type)) { continue; }
        var arr = evs[type] || [];
        for (var i = 0; i < arr.length; i++) {
          if (nsList.indexOf(arr[i].namespace) !== -1) { leaked = true; }
        }
      }
      return !leaked;
    }

    $in.on('jcp:change', function () { changeCount++; });

    try {
      /* 1. 加载与全局污染 */
      ok(!!($.jColorPicker && typeof $.jColorPicker.util.rgbToHex === 'function'), '暴露 $.jColorPicker 工具对象');
      ok(typeof win.jColorPicker === 'undefined', '未污染 window 全局变量');

      /* 2. 初始化与 DOM 结构（对齐截图版式） */
      $in.jColorPicker({ color: '#ff0000' });
      var inst = $in.data('jColorPicker');
      // CSS 是首次初始化时懒注入，必须在创建实例之后检查
      ok(doc.getElementById('jcp-styles') !== null, '首次初始化时自动注入 CSS');
      eq(doc.querySelectorAll('#jcp-styles').length, 1, '样式只注入一次');
      ok(!!inst, '实例写入 .data("jColorPicker")');
      eq($('.jcp-panel').length, baseline + 1, '面板挂载到 body');
      var $p = inst.$panel;
      eq($p.find('.jcp-sv').length, 1, 'SV 二维取色面板');
      eq($p.find('.jcp-sv-cursor').length, 1, 'SV 圆形光标');
      eq($p.find('.jcp-hue').length, 1, '水平色相条');
      eq($p.find('.jcp-preview').length, 1, '当前色圆形预览');
      eq($p.find('.jcp-num').length, 3, 'R / G / B 三格输入');
      eq($p.find('.jcp-hex').length, 1, 'HEX 输入框');
      eq($p.find('.jcp-swatch').length, 24, '默认 24 个可选色块');
      eq($p.find('[data-act]').length, 5, '吸管 / 重置 / 清空 / 复制 / 确定 共 5 个工具');

      /* 3. 初始值与 setValue */
      eq($in.jColorPicker('getValue').hex, '#ff0000', '初始色');
      eq($in.val(), '#ff0000', '初始化不覆盖 input 原有值');
      $in.jColorPicker('setValue', '#00a0ff');
      eq($in.jColorPicker('getValue').hex, '#00a0ff', 'setValue 更新内部状态');
      eq($in.val().toLowerCase(), '#00a0ff', 'setValue 实时回写 input');
      ok(changeCount > 0, 'jcp:change 事件已触发');

      var frozen = $in.val();
      $in.jColorPicker('setValue', '#123456', true);
      eq($in.val(), frozen, 'silent=true 不回写 input');
      eq($in.jColorPicker('getValue').hex, '#123456', 'silent=true 仍更新内部状态');
      $in.jColorPicker('setValue', '#00a0ff');

      /* 4. RGB / HEX 双向同步 */
      $p.find('.jcp-num[data-ch="r"]').val(51);
      $p.find('.jcp-num[data-ch="g"]').val(102);
      $p.find('.jcp-num[data-ch="b"]').val(153);
      $p.find('.jcp-num[data-ch="b"]').trigger('input');
      eq($in.jColorPicker('getValue').hex, '#336699', 'RGB 输入 -> 内部颜色');
      eq($p.find('.jcp-hex').val(), '#336699', 'RGB 输入 -> HEX 输入框同步');

      $p.find('.jcp-hex').val('#ff8800').trigger('input');
      eq($in.jColorPicker('getValue').hex, '#ff8800', 'HEX 输入 -> 内部颜色');
      eq($p.find('.jcp-num[data-ch="r"]').val(), '255', 'HEX 输入 -> R 同步');
      eq($p.find('.jcp-num[data-ch="g"]').val(), '136', 'HEX 输入 -> G 同步');

      /* 5. 色块 / 灰阶色相保持 */
      $p.find('.jcp-swatch').eq(5).trigger('click');
      eq($in.jColorPicker('getValue').hex, '#ffffff', '点击第 6 个色块（白色）');
      $p.find('.jcp-hex').val('#808080').trigger('input');
      eq($in.jColorPicker('getValue').hex, '#808080', '灰阶 HEX 解析');
      $p.find('.jcp-hex').val('#000000').trigger('input');
      eq($in.jColorPicker('getValue').hex, '#000000', '纯黑解析且色相不跳变');

      /* 6. show / hide / option */
      $in.jColorPicker('show');
      ok(inst.visible === true && !$p.hasClass('jcp-hidden'), 'show() 打开面板');
      $in.jColorPicker('hide');
      ok(inst.visible === false && $p.hasClass('jcp-hidden'), 'hide() 关闭面板');
      $in.jColorPicker('option', 'showAlpha', true);
      ok($p.find('.jcp-alpha').css('display') !== 'none', 'option 动态打开透明度条');
      $in.jColorPicker('option', 'showAlpha', false);
      ok($p.find('.jcp-alpha').css('display') === 'none', 'option 动态关闭透明度条');
      eq($in.jColorPicker('option', 'live'), true, 'option getter');
      eq($in.jColorPicker('getColor').hex, $in.jColorPicker('getValue').hex, 'getColor 别名');

      /* 7. 多实例隔离 */
      $in2 = $('<input type="text">').val('#000000').appendTo($box);
      $in2.jColorPicker({ color: '#000000' });
      eq($('.jcp-panel').length, baseline + 2, '两个实例各自独立面板');
      eq(doc.querySelectorAll('#jcp-styles').length, 1, '多实例下样式不重复注入');
      $in.jColorPicker('setValue', '#abcdef');
      eq($in2.jColorPicker('getValue').hex, '#000000', '实例间颜色状态互不影响');
      ok($in.data('jColorPicker').ns !== $in2.data('jColorPicker').ns, '实例事件命名空间独立');

      /* 8. inline 常驻模式 */
      $host = $('<div>').appendTo($box);
      $host.jColorPicker({ inline: true, color: '#009688' });
      eq($host.find('.jcp-panel.jcp-inline').length, 1, 'inline 面板内嵌到容器');
      eq($host.jColorPicker('getValue').hex, '#009688', 'inline 初始色');

      /* 9. destroy：DOM、缓存、document/window 事件残留 */
      nsList = [];
      var all = [$in.data('jColorPicker'), $in2.data('jColorPicker'), $host.data('jColorPicker')];
      for (var k = 0; k < all.length; k++) {
        nsList.push(all[k].ns.slice(1), all[k].dragNs.slice(1));
      }
      $in.jColorPicker('destroy');
      $in2.jColorPicker('destroy');
      $host.jColorPicker('destroy');
      eq($('.jcp-panel').length, baseline, 'destroy 后面板全部移除');
      ok(!$in.data('jColorPicker'), 'destroy 清除实例缓存');
      ok(!$in2.data('jColorPicker'), 'destroy 清除第二个实例缓存');
      ok(nsClean(doc), 'destroy 后 document 无残留实例事件');
      ok(nsClean(win), 'destroy 后 window 无残留实例事件');

      /* 10. 销毁后可原样重建 */
      $in.jColorPicker({ color: '#ffcc00' });
      eq($in.jColorPicker('getValue').hex, '#ffcc00', 'destroy 后重新初始化');
      $in.jColorPicker('destroy');
    } catch (err) {
      failed++;
      lines.push(['FAIL', '运行异常：' + (err && err.message ? err.message : String(err))]);
    } finally {
      try { $in.jColorPicker('destroy'); } catch (e1) { /* 已销毁 */ }
      if ($in2) { try { $in2.jColorPicker('destroy'); } catch (e2) { /* 已销毁 */ } }
      if ($host) { try { $host.jColorPicker('destroy'); } catch (e3) { /* 已销毁 */ } }
      $box.remove();
    }

    return { passed: passed, failed: failed, lines: lines };
  };
}(window.jQuery, window, document));
