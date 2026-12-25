/* App themes. Each theme points at a CSS block in styles/tokens.css. */
export type AppThemeId = "dark" | "light";

export type AppTheme = {
  id: AppThemeId;
  name: string;
};

export const appThemes: AppTheme[] = [
  { id: "dark", name: "ShellDock Dark" },
  { id: "light", name: "ShellDock Light" },
];
