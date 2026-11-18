// 1. Discriminated Union types
export type BoolAnswerOptions = {
	type: "bool";
	options: readonly [string, string];
};

export type MultiAnswerOptions = {
	type: "multi";
	options: string[];
};

export type RadioAnswerOptions = {
	type: "radio";
	options: string[];
};

export type AnswerOptions =
	| BoolAnswerOptions
	| MultiAnswerOptions
	| RadioAnswerOptions;

export const AnswerOptions = {
	bool: (
		options: readonly [string, string] = ["true", "false"],
	): BoolAnswerOptions => ({
		type: "bool",
		options,
	}),
	multi: (options: string[]): MultiAnswerOptions => ({
		type: "multi",
		options,
	}),
	examples: (options: string[]): RadioAnswerOptions => ({
		type: "radio",
		options,
	}),
};

export default AnswerOptions;
