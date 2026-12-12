import antfu from '@antfu/eslint-config'

export default antfu({
	// .github 下存放的是参考文档 / 废弃代码 / 预览示例，不参与 lint
	// （其中的中文名 .md 会命中 jsonc 规则导致 ESLint 10 直接崩溃）
	ignores: ['*.yaml', '.github/**'],
	stylistic: {
		indent: 'tab',
	},
	pnpm: true,
	// @keep-sorted
	rules: {
		'yaml/indent': ['error', 2],
	},
}, {
	// vue/* 规则必须限定在 .vue 文件内：作为全局规则时，
	// eslint-plugin-vue 10.8 在 md（含 MDC 组件语法）上会因缺少 document visitor 上下文而抛错
	files: ['**/*.vue'],
	// @keep-sorted
	rules: {
		'vue/block-lang': ['warn', {
			script: { lang: ['ts', 'tsx'] },
			style: { lang: ['scss'] },
		}],
		'vue/enforce-style-attribute': ['warn', {
			allow: ['scoped'],
		}],
		'vue/html-indent': ['error', 'tab', { baseIndent: 0 }],
	},
}, {
	files: ['**/*.json'],
	ignores: ['content/**'],
	rules: {
		// jsonc/indent 必须限定在 JSON 文件内：作为全局规则时，
		// eslint-plugin-jsonc 在 md / 非 JSON 文件上会抛错（ESLint 10）
		'jsonc/indent': ['error', 2],
		'style/eol-last': ['warn', 'never'],
	},
}, {
	files: ['content/**'],
	// @keep-sorted
	rules: {
		'antfu/consistent-list-newline': 'off',
		'eqeqeq': 'off',
		'no-irregular-whitespace': 'off',
		'no-sequences': 'off',
		'prefer-arrow-callback': 'off',
		'prefer-template': 'off',
		'style/indent': 'off',
		'style/no-mixed-spaces-and-tabs': 'off',
		'style/quotes': 'off',
		'style/semi': 'off',
		'unicorn/prefer-includes': 'off',
	},
})
