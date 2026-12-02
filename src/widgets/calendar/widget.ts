import Clutter from "gi://Clutter";
import Pango from "gi://Pango";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {WidgetContext} from "../../core/registry.js";
import type {WidgetInstanceConfig} from "../../lib/config.js";
import {
    normalizeCalendarConfig,
    renderCalendarView,
} from "../../lib/calendar-view.js";
import St from "../../ui/st.js";
import {createWidgetFrame} from "../../ui/widget-frame.js";
import {manifest} from "./manifest.js";

export class CalendarWidget {
    private readonly frame;
    private readonly days: InstanceType<typeof St.Label>[] = [];
    private readonly weekdayLabels: InstanceType<typeof St.Label>[] = [];
    private readonly weeks: InstanceType<typeof St.Label>[] = [];
    private readonly month = new St.Label({
        style_class: "lm-calendar-title",
        x_expand: true,
    });
    private readonly unsubscribe: () => void;
    private config: WidgetInstanceConfig;
    private monthOffset: number;

    constructor(context: WidgetContext) {
        this.config = context.config;
        this.monthOffset = normalizeCalendarConfig(
            this.config.config,
        ).monthOffset;
        this.frame = createWidgetFrame({
            theme: context.theme,
            style: this.config.style,
            title: _(manifest.label),
            icon: manifest.icon,
            className: "lm-calendar",
        });
        this.month.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        const nav = new St.BoxLayout({style_class: "lm-calendar-nav"});
        nav.add_child(
            this.button("‹", _("Previous month"), () => this.changeMonth(-1)),
        );
        nav.add_child(this.month);
        nav.add_child(
            this.button(_("Today"), _("Go to the current month"), () =>
                this.changeMonth(-this.monthOffset),
            ),
        );
        nav.add_child(
            this.button("›", _("Next month"), () => this.changeMonth(1)),
        );
        this.frame.body.add_child(nav);

        const layout = new Clutter.GridLayout({
            column_homogeneous: true,
            row_homogeneous: true,
        });
        const grid = new St.Widget({
            layout_manager: layout,
            style_class: "lm-calendar-grid",
            y_expand: true,
        });
        for (let row = 0; row <= 6; row++) {
            const week = this.cell("lm-calendar-week-number");
            this.weeks.push(week);
            layout.attach(week, 0, row, 1, 1);
            for (let column = 0; column < 7; column++) {
                const cell = this.cell(
                    row === 0 ? "lm-calendar-weekday" : "lm-calendar-day",
                );
                (row === 0 ? this.weekdayLabels : this.days).push(cell);
                layout.attach(cell, column + 1, row, 1, 1);
            }
        }
        this.frame.body.add_child(grid);
        this.unsubscribe = context.theme.subscribe(() => this.render());
        this.render();
    }

    get actor() {
        return this.frame.root;
    }

    update(config: WidgetInstanceConfig): void {
        const offset = normalizeCalendarConfig(config.config).monthOffset;
        if (
            offset !== normalizeCalendarConfig(this.config.config).monthOffset
        ) {
            this.monthOffset = offset;
        }
        this.config = config;
        this.frame.updateStyle(config.style);
        this.render();
    }

    destroy(): void {
        this.unsubscribe();
        this.frame.destroy();
    }

    private cell(styleClass: string): InstanceType<typeof St.Label> {
        return new St.Label({
            style_class: styleClass,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
    }

    private button(
        label: string,
        name: string,
        action: () => void,
    ): InstanceType<typeof St.Button> {
        const button = new St.Button({
            label,
            accessible_name: name,
            reactive: true,
            can_focus: true,
            style_class: "button lm-calendar-button",
        });
        button.connect("clicked", action);
        return button;
    }

    private changeMonth(delta: number): void {
        this.monthOffset = Math.max(
            -120,
            Math.min(120, this.monthOffset + delta),
        );
        this.render();
    }

    private render(): void {
        const settings = normalizeCalendarConfig(this.config.config);
        const view = renderCalendarView(new Date(), {
            ...settings,
            monthOffset: this.monthOffset,
        });
        const {accent, accentText, textDim} = this.frame.theme.palette;
        this.month.set_text(view.title);
        const weekdays = new Intl.DateTimeFormat(undefined, {weekday: "short"});
        for (const [column, label] of this.weekdayLabels.entries()) {
            label.set_text(
                weekdays.format(
                    new Date(
                        2024,
                        0,
                        7 + ((column + settings.weekStartsOn) % 7),
                    ),
                ),
            );
            label.set_style(`color: ${textDim};`);
        }
        for (const [row, label] of this.weeks.entries()) {
            label.visible = settings.showWeekNumbers;
            label.set_text(
                row === 0 ? "#" : String(view.weekNumbers[row - 1] ?? ""),
            );
            label.set_style(`color: ${textDim};`);
        }
        for (const [index, day] of view.days.entries()) {
            const label = this.days[index];
            label.set_text(String(day.day));
            label.set_style(
                day.today
                    ? `border-radius: 6px; background-color: ${accent}; color: ${accentText}; padding: 0 3px;`
                    : day.inMonth
                      ? ""
                      : `color: ${textDim};`,
            );
        }
    }
}

export const create = (context: WidgetContext): CalendarWidget =>
    new CalendarWidget(context);
