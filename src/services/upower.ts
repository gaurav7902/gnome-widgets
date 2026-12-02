import {normalizeBattery, type BatteryDevice} from "../lib/battery.js";

export interface PowerDeviceSnapshot {
    id: string;
    name: string;
    kind?: BatteryDevice["kind"];
    percentage?: number;
    state?: BatteryDevice["state"];
    timeSeconds?: number | null;
}

export interface PowerDeviceSource {
    connect(listener: (devices: PowerDeviceSnapshot[]) => void): {
        disconnect(): void;
    };
}

export interface BatterySnapshot {
    primary: BatteryDevice | null;
    peripherals: BatteryDevice[];
}

export class UPowerBatteryService {
    private readonly listeners = new Set<(snapshot: BatterySnapshot) => void>();
    private connection: {disconnect(): void} | null = null;
    private snapshot: BatterySnapshot | null = null;
    private destroyed = false;

    constructor(
        private readonly source: PowerDeviceSource,
        private readonly onError: (error: unknown) => void = (error) =>
            console.warn(`UPower update failed: ${String(error)}`),
    ) {}

    acquire(listener: (snapshot: BatterySnapshot) => void): {
        release(): void;
    } {
        if (this.destroyed) {
            throw new Error("UPowerBatteryService has been destroyed");
        }
        this.listeners.add(listener);
        if (!this.connection) {
            this.connection = this.source.connect((devices) =>
                this.emit(devices),
            );
        } else if (this.snapshot) {
            this.notify(listener, this.snapshot);
        }
        let released = false;
        return {
            release: () => {
                if (!released) {
                    released = true;
                    this.listeners.delete(listener);
                    if (this.listeners.size === 0) {
                        this.disconnect();
                    }
                }
            },
        };
    }

    destroy(): void {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.disconnect();
        this.listeners.clear();
    }

    private emit(devices: PowerDeviceSnapshot[]): void {
        if (this.destroyed) {
            return;
        }
        const normalized = devices
            .filter(
                (device) =>
                    typeof device.id === "string" &&
                    typeof device.name === "string",
            )
            .map((device) => ({
                id: device.id,
                name: device.name,
                kind: (device.kind === "laptop" || device.kind === "peripheral"
                    ? device.kind
                    : "unknown") as BatteryDevice["kind"],
                ...normalizeBattery(device),
            }));
        const primary =
            normalized.find((device) => device.kind === "laptop") ?? null;
        const peripherals = normalized
            .filter((device) => device !== primary)
            .slice(0, 8);
        this.snapshot = {primary, peripherals};
        for (const listener of this.listeners) {
            this.notify(listener, this.snapshot);
        }
    }

    private notify(
        listener: (snapshot: BatterySnapshot) => void,
        snapshot: BatterySnapshot,
    ): void {
        try {
            listener(snapshot);
        } catch (error) {
            this.onError(error);
        }
    }

    private disconnect(): void {
        this.connection?.disconnect();
        this.connection = null;
        this.snapshot = null;
    }
}

export function decodeDisplayBattery(
    properties: Record<string, unknown>,
): PowerDeviceSnapshot[] {
    // DisplayDevice can represent a UPS. Lumen shows the system battery here.
    if (
        properties.Type !== 2 ||
        properties.IsPresent !== true ||
        typeof properties.Percentage !== "number" ||
        !Number.isFinite(properties.Percentage)
    ) {
        return [];
    }
    const state =
        properties.State === 1
            ? "charging"
            : properties.State === 2
              ? "discharging"
              : properties.State === 4
                ? "full"
                : "unknown";
    const estimate =
        state === "charging"
            ? properties.TimeToFull
            : state === "discharging"
              ? properties.TimeToEmpty
              : null;
    const seconds = typeof estimate === "bigint" ? Number(estimate) : estimate;
    return [
        {
            id: "display-battery",
            name: "Battery",
            kind: "laptop",
            percentage: properties.Percentage,
            state,
            timeSeconds:
                typeof seconds === "number" &&
                Number.isSafeInteger(seconds) &&
                seconds > 0
                    ? seconds
                    : null,
        },
    ];
}
