import { Outlet } from "react-router";
import Sidebar from "./Sidebar";

export default function AppShell() {
  return (
    <div className="flex h-screen bg-gray-950">
      <Sidebar />
      <main className="flex-1 overflow-y-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}
