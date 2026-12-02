import {
    CURRENT_SCHEMA_VERSION,
    migrate,
    validate,
    type LumenConfig,
} from "./config.js";

export interface ConfigEditorOptions {
    debounceMs?: number;
    onChange?: (config: LumenConfig) => void;
}

export class ConfigEditor {
    private config: LumenConfig;
    private timer: ReturnType<typeof setTimeout> | null = null;

    constructor(
        initial: unknown,
        private readonly options: ConfigEditorOptions = {},
    ) {
        this.config = validate(initial);
    }

    get value(): LumenConfig {
        return this.config;
    }

    patch(mutator: (config: LumenConfig) => LumenConfig): void {
        this.config = validate(mutator(this.config));
        this.schedule();
    }

    importJson(json: string): boolean {
        const imported = importConfig(json);
        if (!imported) {
            return false;
        }
        this.config = imported;
        this.schedule();
        return true;
    }

    exportJson(): string {
        return JSON.stringify(this.config, null, 2);
    }

    flush(): void {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        this.options.onChange?.(this.config);
    }

    destroy(): void {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
    }

    private schedule(): void {
        if (this.timer !== null) {
            clearTimeout(this.timer);
        }
        this.timer = setTimeout(() => {
            this.timer = null;
            this.options.onChange?.(this.config);
        }, this.options.debounceMs ?? 250);
    }
}

export const importConfig = (json: string): LumenConfig | null => {
    try {
        const raw: unknown = JSON.parse(json);
        if (!isRecord(raw) || !isRecord(raw.profiles)) {
            return null;
        }
        const version = raw.version ?? CURRENT_SCHEMA_VERSION;
        if (
            typeof version !== "number" ||
            !Number.isInteger(version) ||
            version < 1 ||
            version > CURRENT_SCHEMA_VERSION ||
            !Object.values(raw.profiles).every(
                (profile) =>
                    isRecord(profile) &&
                    (profile.widgets === undefined ||
                        Array.isArray(profile.widgets)),
            )
        ) {
            return null;
        }
        return migrate(raw, version);
    } catch {
        return null;
    }
};

export const exportConfig = (config: unknown): string =>
    JSON.stringify(validate(config), null, 2);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
