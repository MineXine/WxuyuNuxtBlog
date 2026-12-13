const PageConfig = {
	hotGetConfig: {
		Api: 'https://hot-api.liiiu.cn',
		/** 卡片布局：'grid' 竖向卡片 / 'row' 横向单列 */
		layout: 'row' as 'grid' | 'row',
		/**
		 * 「首条单栏大卡 + 其余两栏卡片」布局总开关
		 *
		 * - true 时忽略上面的 layout，强制使用 featured 布局
		 * - 组件 props.featured 传布尔值可单独覆盖此全局开关
		 * - 页面级设置（pages/hot.vue 的 pageFeaturedLayout）优先于此处
		 */
		featuredLayout: true,
		timeout: 200,
		RefreshInterval: 5 * 60 * 1000,
	},
}

export default PageConfig
