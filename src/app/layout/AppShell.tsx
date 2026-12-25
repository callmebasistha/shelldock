import { StatusBar } from "./StatusBar";
import type { ReactNode } from "react";

type Props = {
  sidebar: ReactNode;
  main: ReactNode;
};

export function AppShell({ sidebar, main }: Props) {
  return (
    <div className="shell">
      <aside className="sidebar">{sidebar}</aside>
      <main className="main">{main}</main>
      <StatusBar />
    </div>
  );
}
