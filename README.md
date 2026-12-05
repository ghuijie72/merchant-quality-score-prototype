# 商家质量分原型

商家、平台和 BD 视角的交互式质量分演示原型。项目使用 Vite 管理静态页面、样式和脚本，ECharts 作为 npm 依赖。

## 本地运行

需要 Node.js 20 或更高版本。

```bash
npm install
npm run dev
```

生产构建与本地预览：

```bash
npm run build
npm run preview
```

## 目录结构

```text
index.html
src/
  data/demo-data.json       # 合成演示数据
  main.js                   # 启动入口与依赖加载
  scripts/app.js            # 商家端和 BD 端交互
  scripts/platform.js       # 平台诊断台交互
  styles.css                # 页面样式
```

## 演示数据

`src/data/demo-data.json` 只包含少量合成门店、人员和指标，用于演示页面交互，不代表真实业务记录。原型中涉及的名称、标识和指标不应被用作真实经营决策依据。请勿将生产数据、客户信息或凭据提交到此仓库。

## 技术说明

商家/BD 和平台交互脚本仍以经典浏览器脚本运行，以兼容页面中已有的全局事件和内联交互；入口负责按顺序加载它们。页面、样式、数据、图表依赖和构建流程已分离，后续可在不改动原型源文件的前提下继续模块化。
