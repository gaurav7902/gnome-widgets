interface EditModeState {
    enabled: boolean;
    locked: boolean;
    widgets: readonly {id: string; locked?: boolean}[];
}

export class EditModeSync {
    private applied: string | null = null;

    apply({enabled, locked, widgets}: EditModeState, sync: () => void): void {
        const widgetState = widgets
            .map(({id, locked: widgetLocked}) =>
                JSON.stringify([id, widgetLocked === true]),
            )
            .sort();
        const state = JSON.stringify([enabled, locked, widgetState]);
        if (state === this.applied) {
            return;
        }
        sync();
        this.applied = state;
    }
}
