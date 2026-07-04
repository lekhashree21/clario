import React from "react";
import Sidebar from "./Sidebar";
import { Toaster } from "sonner";

export default function Layout({ children }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <Sidebar />
      <main className="md:ml-64 pt-[72px] md:pt-0 p-5 md:p-12 min-h-screen">
        {children}
      </main>
      <Toaster position="top-right" richColors />
    </div>
  );
}
