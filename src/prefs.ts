import {ExtensionPreferences} from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import {buildPreferences} from "./prefs/window.js";
import type {PreferencesWindow} from "./prefs/toolkit.js";

export default class LumenPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window: PreferencesWindow): void {
        buildPreferences(window, this.getSettings());
    }
}
