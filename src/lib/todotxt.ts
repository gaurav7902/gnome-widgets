export interface TodoItem {
    completed: boolean;
    priority: string | null;
    text: string;
    raw: string;
    projects: string[];
    contexts: string[];
    due: string | null;
}

export const parseTodo = (contents: string): TodoItem[] =>
    contents
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0)
        .map((raw) => {
            let text = raw;
            const completed = /^x\s+/i.test(text);
            if (completed) text = text.replace(/^x\s+/i, "");
            const priority = /^\([A-Z]\)\s+/.exec(text)?.[0]?.trim() ?? null;
            if (priority) text = text.slice(priority.length).trimStart();
            const projects = [...text.matchAll(/(?:^|\s)\+([^\s+@]+)/g)].map(
                (match) => match[1],
            );
            const contexts = [...text.matchAll(/(?:^|\s)@([^\s+@]+)/g)].map(
                (match) => match[1],
            );
            const due = /\bdue:(\d{4}-\d{2}-\d{2})\b/.exec(text)?.[1] ?? null;
            return {completed, priority, text, raw, projects, contexts, due};
        });

export const serializeTodo = (items: readonly TodoItem[]): string =>
    `${items.map((item) => item.raw).join("\n")}\n`;

export function appendTodoLine(contents: string, input: string): string {
    const line = input
        .trim()
        .replace(/[\r\n]+/g, " ")
        .slice(0, 4096);
    if (!line) {
        return contents;
    }
    const ending = contents.includes("\r\n") ? "\r\n" : "\n";
    const separator =
        contents.length === 0 || contents.endsWith("\n") ? "" : ending;
    return contents + separator + line + ending;
}

export function toggleTodoLine(
    contents: string,
    index: number,
    expected: string,
): string {
    const lines = contents.split(/(\r\n|\n)/);
    if (
        !Number.isInteger(index) ||
        index < 0 ||
        lines[index * 2] !== expected ||
        !expected.trim()
    ) {
        throw new Error("Task changed on disk");
    }
    lines[index * 2] = /^x\s+/i.test(expected)
        ? expected.replace(/^x\s+/i, "")
        : `x ${expected}`;
    return lines.join("");
}
