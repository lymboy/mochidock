import { createRoot } from "react-dom/client";
import { App } from "./src/catalog/App";
import { demo } from "./store";
import "./style.css";
const title = "MochiDock 麻薯屋 · 个人服务导航与书签管理";
const description =
  "收藏开发工具、测试与生产环境、常用文档和笔记。支持工作空间、多级目录、书签迁移、标签、快捷搜索、方块、平铺和列表视图。";
document.title = title;
createRoot(document.getElementById("root")!).render(
  <>
    <meta name="description" content={description} />
    <meta name="application-name" content="MochiDock 麻薯屋" />
    <meta name="theme-color" content="#ffedf2" />
    {demo ? (
      <>
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <link rel="canonical" href={location.origin + location.pathname} />
      </>
    ) : (
      <meta name="robots" content="noindex,nofollow,noarchive" />
    )}
    <App />
  </>,
);
