import Gio from "gi://Gio";
import {RateLimitedLogger} from "../core/log.js";
import {
    UPowerBatteryService,
    decodeDisplayBattery,
    type PowerDeviceSnapshot,
    type PowerDeviceSource,
} from "./upower.js";

export class GioPowerSource implements PowerDeviceSource {
    connect(listener: (devices: PowerDeviceSnapshot[]) => void): {
        disconnect(): void;
    } {
        const cancellable = new Gio.Cancellable();
        const logger = new RateLimitedLogger();
        let proxy: Gio.DBusProxy | null = null;
        let signals: number[] = [];
        const emit = () =>
            logger.guard("upower-read", () => {
                if (cancellable.is_cancelled() || !proxy) {
                    return;
                }
                const device = proxy;
                const fields = [
                    "Type",
                    "IsPresent",
                    "Percentage",
                    "State",
                    "TimeToEmpty",
                    "TimeToFull",
                ];
                const values = Object.fromEntries(
                    fields.map((key) => [
                        key,
                        device.get_cached_property(key)?.deep_unpack(),
                    ]),
                );
                listener(decodeDisplayBattery(values));
            });
        Gio.DBusProxy.new_for_bus(
            Gio.BusType.SYSTEM,
            Gio.DBusProxyFlags.DO_NOT_AUTO_START,
            null,
            "org.freedesktop.UPower",
            "/org/freedesktop/UPower/devices/DisplayDevice",
            "org.freedesktop.UPower.Device",
            cancellable,
            (_source, result) => {
                if (cancellable.is_cancelled()) {
                    return;
                }
                try {
                    proxy = Gio.DBusProxy.new_for_bus_finish(result);
                    signals = [
                        proxy.connect("g-properties-changed", emit),
                        proxy.connect("notify::g-name-owner", emit),
                    ];
                    emit();
                } catch (error) {
                    logger.warn("upower-proxy", String(error));
                    listener([]);
                }
            },
        );
        return {
            disconnect() {
                cancellable.cancel();
                for (const id of signals) {
                    proxy?.disconnect(id);
                }
                signals = [];
                proxy = null;
            },
        };
    }
}

export const createUPowerService = (): UPowerBatteryService =>
    new UPowerBatteryService(new GioPowerSource());
