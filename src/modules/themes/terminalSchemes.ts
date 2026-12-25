import type { ITheme } from "@xterm/xterm";
import type { ResolvedTheme } from "../../app/providers/ThemeProvider";

/* ANSI colours stay readable on both app themes. The background is warm,
   like the rest of ShellDock, not pure black. */
const dark: ITheme = {
  background: "#0b0f11",
  foreground: "#e8e1d5",
  cursor: "#e39c39",
  cursorAccent: "#0b0f11",
  selectionBackground: "rgba(227, 156, 57, 0.32)",
  black: "#1a1e22",
  red: "#e07a76",
  green: "#7fc9a1",
  yellow: "#e5b567",
  blue: "#82aacb",
  magenta: "#c79bc9",
  cyan: "#7fc4c4",
  white: "#d9d0c2",
  brightBlack: "#746d63",
  brightRed: "#f0938f",
  brightGreen: "#98dfb9",
  brightYellow: "#f2ca83",
  brightBlue: "#9dc2df",
  brightMagenta: "#dbb3dd",
  brightCyan: "#9bdcdc",
  brightWhite: "#f5efe4",
};

const light: ITheme = {
  background: "#fbf8f2",
  foreground: "#2a251f",
  cursor: "#9d5f14",
  cursorAccent: "#fbf8f2",
  selectionBackground: "rgba(157, 95, 20, 0.24)",
  black: "#2a251f",
  red: "#b53434",
  green: "#27734f",
  yellow: "#8a5a00",
  blue: "#2e5f84",
  magenta: "#7a447d",
  cyan: "#256b6b",
  white: "#e6ded1",
  brightBlack: "#8b8377",
  brightRed: "#cc4b4b",
  brightGreen: "#31865d",
  brightYellow: "#a06a05",
  brightBlue: "#3d7399",
  brightMagenta: "#8e568f",
  brightCyan: "#2f8080",
  brightWhite: "#fffdfa",
};

export function terminalTheme(theme: ResolvedTheme): ITheme {
  return theme === "dark" ? dark : light;
}
