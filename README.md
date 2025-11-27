# Grid Area Highlighter

**Grid Area Highlighter** is a Visual Studio Code extension that visualizes CSS Grid Areas directly in your editor. It parses `grid-template-areas` definitions and applies unique, distinct highlights to each area, making it easier to understand your grid layout at a glance.

## Features

- **Automatic Highlighting**: Automatically detects and highlights `grid-template-areas` in CSS, SCSS, Less, and other stylesheet files.
- **Distinct Colors**: Assigns a unique color to each named grid area to easily distinguish them.
- **Gap Visualization**: Visualizes gaps (using `.` or `...`) to show spacing within your grid.
- **Customizable Appearance**: Adjust opacity and choose between background fill or outline modes.

## Configuration

You can customize the extension's behavior through VS Code settings:

*   `gridHighlighter.backgroundOpacity`: Controls the opacity of the background highlight color. Default is `0.2`.
*   `gridHighlighter.textOpacity`: Controls the opacity of the text color within highlighted areas. Default is `1`.
*   `gridHighlighter.highlightMode`: Choose how areas are highlighted.
    *   `background` (default): Fills the area with a semi-transparent background color.
    *   `outline`: Shows only a colored outline around the area, keeping the text clear.

## Installation

To install the extension from a `.vsix` file:

1.  Open Visual Studio Code.
2.  Go to the **Extensions** view (click the square icon in the sidebar or press `Cmd+Shift+X` / `Ctrl+Shift+X`).
3.  Click the "..." (Views and More Actions) menu at the top right of the Extensions view.
4.  Select **Install from VSIX...**.
5.  Navigate to and select the `grid-area-highlighter-x.x.x.vsix` file.
6.  Reload VS Code if prompted.

## Usage

1.  Open any file containing CSS Grid definitions (e.g., `.css`, `.scss`, `.less`, `.js`, `.ts`).
3.  Locate a `grid-template-areas` property.
4.  The extension will automatically highlight the area names.

## Example

```css
.container {
  display: grid;
  grid-template-areas:
    "header header header"
    "sidebar main main"
    "footer footer footer";
}
```

In the example above, `header`, `sidebar`, `main`, and `footer` will each receive a unique highlight color.

## License

MIT
