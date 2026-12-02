const switcher = document.querySelector(".theme-switch");
const desktopImage = document.querySelector("#desktop-image");
const desktopLink = document.querySelector(".desktop-image");
const themes = [...switcher.querySelectorAll("[data-theme]")];

switcher.hidden = false;
for (const button of themes) {
    button.addEventListener("click", () => {
        const theme = button.dataset.theme;
        const source = `assets/desktop-${theme}.png`;
        desktopImage.src = source;
        desktopImage.alt = `GNOME desktop showing eight Lumen widgets on ${theme} cards, including Clock, Calendar, System, and Todo.`;
        desktopLink.href = source;
        desktopLink.setAttribute(
            "aria-label",
            `Open full-size ${theme} desktop screenshot`,
        );
        for (const option of themes) {
            option.setAttribute("aria-pressed", String(option === button));
        }
    });
}

const copyButton = document.querySelector(".copy-button");
const copyStatus = document.querySelector("#copy-status");

if (navigator.clipboard?.writeText) {
    copyButton.hidden = false;
    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(
                document.querySelector("#install-commands").textContent,
            );
            copyButton.textContent = "Copied";
            copyStatus.textContent = "Install commands copied.";
        } catch {
            copyButton.textContent = "Try again";
            copyStatus.textContent =
                "Clipboard unavailable. Select the commands to copy them.";
        }
    });
}
