---
title: Chuckle Themes For Nuxt
description: 基于Hexo原有主题为基础的Nuxt改进版本，具有更好的优化与加载、极短的构建时间带来更快的部署
date: 2026-12-25 23:05:00
updated: 2026-10-31 09:40:00
image: /wiki/cover-site-mod.svg
categories: [博客主题]
tags: [Nuxt, 主题, 文档]
type: wiki
---
Chuckle 是基于原有的Hexo Butterfly与轻笑Chuckle博客风格的基础上所构建的Nuxt主题，拥有丰富的MDC组件和更加友好的配置表。得益于其强大的模块化特性，同时基于整个框架上进行大量优化  
  
## 主题特性
::card-list
- **响应式设计和夜间模式**：支持移动端和桌面端，同时适配系统颜色偏好，确保在不同设备上都能提供良好的阅读体验。
- **订阅源**：支持 Atom 订阅源，能显示文章封面（由于 Nuxt Content 特性，订阅源中只有摘要）。
- **SEO 优化**：使用 Nuxt SEO 插件，优化搜索引擎的收录和排名。
- **评论系统**：集成多个评论系统，方便用户留言和互动。
::

### 框架优化
::card-list
- IPX图片集优化：基于原有的基础上对图片显示进行优化，支持多个组件的图片缩放功能，减少移动端和桌面端的加载时间
- 首屏性能优化：对LCP 图片优先级、PayLoad、布局测量等极度消耗性能的项目进行优化
::