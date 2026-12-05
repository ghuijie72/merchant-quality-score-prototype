import * as echarts from 'echarts/core';
import { BarChart, LineChart, RadarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, RadarComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import demo from './data/demo-data.json';
import demoItemCopy from './data/demo-item-copy.json';
import appScriptUrl from './scripts/app.js?url';
import platformScriptUrl from './scripts/platform.js?url';
import './styles.css';

echarts.use([BarChart, LineChart, RadarChart, GridComponent, LegendComponent, RadarComponent, TooltipComponent, CanvasRenderer]);
window.echarts = echarts;
window.__DEFAULT__ = demo.default;
window.__BD__ = demo.bd;
window.__SHOPS__ = demo.shops;
window.__PLAT__ = demo.plat;
window.__BDDIAG__ = demo.bddiag;
window.__DEMO_ITEM_COPY__ = demoItemCopy;

function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`无法加载原型脚本：${src}`));
    document.body.append(script);
  });
}

function showStartupError(error) {
  const notice = document.createElement('div');
  notice.setAttribute('role', 'alert');
  notice.style.cssText =
    'position:fixed;inset:16px 16px auto;padding:16px;background:#fee2e2;color:#991b1b;border:1px solid #fecaca;border-radius:8px;z-index:1000;font:14px/1.5 sans-serif';
  notice.textContent = `原型启动失败：${error.message}`;
  document.body.prepend(notice);
  console.error(error);
}

async function startPrototype() {
  try {
    await loadClassicScript(appScriptUrl);
    await loadClassicScript(platformScriptUrl);
  } catch (error) {
    showStartupError(error);
  }
}

void startPrototype();
