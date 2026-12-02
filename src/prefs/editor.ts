import type Gio from "gi://Gio";
import {
    parse,
    validate,
    type LumenConfig,
    type WidgetInstanceConfig,
} from "../lib/config.js";
import {exportConfig, importConfig} from "../lib/config-editor.js";

type Mutation = (config: LumenConfig) => LumenConfig;

export class PreferencesEditor {
    private readonly pending: Mutation[] = [];
    private timer: number | null = null;

    constructor(private readonly settings: Gio.Settings) {}

    get config(): LumenConfig {
        return parse(this.settings.get_string("profiles-json"));
    }

    change(mutation: Mutation): void {
        this.pending.push(mutation);
        if (this.timer !== null) {
            clearTimeout(this.timer);
        }
        this.timer = setTimeout(() => this.flush(), 250);
    }

    updateWidget(
        profileId: string,
        id: string,
        mutate: (widget: WidgetInstanceConfig) => WidgetInstanceConfig,
    ): void {
        this.change((config) => {
            const profile = config.profiles[profileId];
            return profile
                ? {
                      ...config,
                      profiles: {
                          ...config.profiles,
                          [profileId]: {
                              ...profile,
                              widgets: profile.widgets.map((item) =>
                                  item.id === id ? mutate(item) : item,
                              ),
                          },
                      },
                  }
                : config;
        });
    }

    flush(): void {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        const mutations = this.pending.splice(0);
        if (mutations.length) {
            const current = this.config;
            const next = validate(
                mutations.reduce((config, mutate) => mutate(config), current),
            );
            if (JSON.stringify(next) !== JSON.stringify(current)) {
                this.settings.set_string("profiles-json", JSON.stringify(next));
            }
        }
    }

    export(): string {
        this.flush();
        return exportConfig(this.config);
    }

    import(json: string): boolean {
        const incoming = importConfig(json);
        if (!incoming) {
            return false;
        }
        this.flush();
        return this.settings.set_string(
            "profiles-json",
            JSON.stringify(incoming),
        );
    }
}
