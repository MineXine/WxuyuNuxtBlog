export interface ConsoleComment {
	id: string
	nick: string
	avatar: string
	text: string
	url: string
	created: number
}

export interface ConsoleTagCount {
	name: string
	count: number
}

export interface ConsoleCategory {
	name: string
	posts: number
	children?: ConsoleCategory[]
}
