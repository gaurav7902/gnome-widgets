export interface SessionSettings {
    set_boolean(key: string, value: boolean): boolean | void;
}

export function resetSessionState(settings: SessionSettings): void {
    if (settings.set_boolean("edit-mode", false) === false) {
        throw new Error("Could not clear edit mode in GSettings");
    }
}
