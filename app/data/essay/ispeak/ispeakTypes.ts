/** 说说标签（上游返回的 ISO 时间字符串，不是 Date 对象） */
export interface TagType {
	bgColor: string
	createdAt?: string
	description: string
	name: string
	orderNo: number
	user: string
	_id: string
}

/** 说说挂载的 MDC 组件实例（结构化配置，非 ::: 语法） */
export interface MdcBlockType {
	id?: string
	comp: string
	props?: Record<string, unknown>
	slots?: Record<string, string>
}

export interface SpeakType {
	author: { nickName: string, avatar: string }
	content: string
	createdAt: string
	showComment: '1' | '0'
	tag: TagType
	title: string
	type: '0' | '1' | '2'
	updatedAt: string
	_id: string
	/** 组件配置，由后台管理端写入 */
	mdc?: { version?: number, blocks?: MdcBlockType[] } | null
}
