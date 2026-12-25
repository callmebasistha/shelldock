import { Moon, Sun } from "lucide-react";
import { useTheme } from "../providers/ThemeProvider";
import { IconButton } from "../ui/IconButton";

export function StatusBar() {
  const { theme, toggle } = useTheme();

  return (
    <footer className="statusbar">
      <span>ShellDock 0.1.0</span>
      <span className="spacer" />
      <IconButton
        icon={theme === "dark" ? Sun : Moon}
        label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        onClick={toggle}
      />
    </footer>
  );
}
